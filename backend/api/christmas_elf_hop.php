<?php
require_once __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/../lib/christmas_campaign.php';

header('Content-Type: application/json; charset=utf-8');
date_default_timezone_set('Europe/Berlin');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

$config = getSeasonalCampaignConfig('christmas_2026');
if (!$config) {
    http_response_code(500);
    echo json_encode(['error' => 'Kampagnenkonfiguration fehlt.']);
    exit;
}

$phase = getSeasonalCampaignPhase($config);
if ($phase !== 'active') {
    http_response_code(409);
    echo json_encode([
        'success' => false,
        'phase' => $phase,
        'message' => 'Die Weihnachts-Wichteljagd ist aktuell nicht aktiv.',
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$auth = requireAuth($pdo);
$userId = (int)$auth['user_id'];
$payload = readSeasonalJsonBody();
$context = getEasterMapContextFromPayload($payload);
$normalized = normalizeChristmasProgressRow($pdo, $userId, $config, false, $context);
$row = $normalized['row'];
$history = $normalized['path'];
$progress = $normalized['progress'];

if (!empty($progress['finale_completed'])) {
    echo json_encode([
        'success' => true,
        'phase' => $phase,
        'message' => 'Du hast bereits alle 6 Etappen und das Weihnachts-Eisrezept 2026 abgeschlossen!',
        'progress' => $progress,
        'rules' => $normalized['rules'],
        'achievements' => [],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if (empty($progress['current_target'])) {
    echo json_encode([
        'success' => false,
        'phase' => $phase,
        'message' => 'Der Weihnachtswichtel zeigt sich gerade nicht in deiner Nähe. Zoome näher heran und streife etwas durch die Karte.',
        'progress' => $progress,
        'rules' => $normalized['rules'],
        'achievements' => [],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$quizId = trim((string)($payload['quiz_id'] ?? ''));
$answerIndex = isset($payload['answer_index']) && is_numeric($payload['answer_index'])
    ? (int)$payload['answer_index']
    : null;

if ($answerIndex === null || $answerIndex < 0 || $answerIndex > 3) {
    http_response_code(422);
    echo json_encode([
        'success' => false,
        'phase' => $phase,
        'message' => 'Bitte beantworte zuerst die Quizfrage des Weihnachtswichtels.',
        'progress' => $progress,
        'rules' => $normalized['rules'],
        'achievements' => [],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$askedQuizIds = array_values(array_filter(array_map('strval', decodeJsonArray($row['asked_quiz_ids_json'] ?? null))));
$hopCountBefore = (int)($row['hop_count'] ?? 0);
$evaluatedQuiz = evaluateChristmasQuizAnswer($quizId, $answerIndex, $userId, $askedQuizIds, $hopCountBefore);
$isCorrect = !empty($evaluatedQuiz['is_correct']);

$currentTarget = $progress['current_target'];
$origin = [
    'lat' => (float)$currentTarget['lat'],
    'lng' => (float)$currentTarget['lng'],
];
$fallbackShops = loadFallbackCandidatePool($pdo, $origin, 42);
$selection = chooseNextChristmasElfLocation(
    $currentTarget,
    $context['visible_shops'] ?? [],
    $context['nearby_shops'] ?? [],
    $fallbackShops,
    $history
);

if (!$selection || empty($selection['target'])) {
    echo json_encode([
        'success' => false,
        'phase' => $phase,
        'message' => 'Heute war der Wichtel besonders flink. Versuch es nach einem kleinen Kartenschwenk noch einmal.',
        'progress' => $progress,
        'rules' => $normalized['rules'],
        'achievements' => [],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$nextTarget = $selection['target'];
$direction = $selection['direction'];
$nextHopCount = $hopCountBefore + 1;
$updatedHistory = appendEasterHistory($history, $nextTarget);

$askedQuizIds[] = (string)$evaluatedQuiz['quiz']['id'];
$askedQuizIds = array_values(array_unique($askedQuizIds));
if (count($askedQuizIds) > 50) {
    $askedQuizIds = array_slice($askedQuizIds, -50);
}

$stmt = $pdo->prepare(
    "UPDATE christmas_elf_progress
     SET current_location_json = :current_location_json,
         path_json = :path_json,
         current_index = :current_index,
         hop_count = :hop_count,
         asked_quiz_ids_json = :asked_quiz_ids_json
     WHERE user_id = :user_id"
);
$stmt->execute([
    'current_location_json' => encodeJsonValue($nextTarget),
    'path_json' => encodeJsonValue($updatedHistory),
    'current_index' => $nextHopCount,
    'hop_count' => $nextHopCount,
    'asked_quiz_ids_json' => encodeJsonValue($askedQuizIds),
    'user_id' => $userId,
]);

if ($isCorrect) {
    $stmtReward = $pdo->prepare(
        "UPDATE christmas_elf_progress
         SET workshop_hint_claims = workshop_hint_claims + 1,
             quiz_correct_count = quiz_correct_count + 1
         WHERE user_id = :user_id"
    );
    $stmtReward->execute(['user_id' => $userId]);

    $updatedFoundHints = ((int)($progress['total_hints_found'] ?? 0)) + 1;
    $encounterType = 'workshop';
    $hint = buildChristmasWorkshopHint($updatedFoundHints, $userId . '|xmas-quiz-win|' . $nextHopCount);
    saveChristmasLastHint($pdo, $userId, $hint);
    $storyUpdate = recordChristmasQuizSuccessForStory($pdo, $row, $progress['photo_challenge'] ?? [], $config);
    $directionNote = sprintf('Weitergezogen ist der Wichtel übrigens %s.', $direction['phrase']);
    $message = $hint['text'];
} else {
    $encounterType = 'direction';
    $hint = buildChristmasDirectionHint($direction, $userId . '|xmas-quiz-miss|' . $nextHopCount);
    if (empty($row['last_hint_json'])) {
        saveChristmasLastHint($pdo, $userId, $hint);
    }
    $storyUpdate = ['changed' => false, 'note' => null];
    $directionNote = $hint['text'];
    $message = $hint['text'];
}

$normalized = normalizeChristmasProgressRow($pdo, $userId, $config, false, $context);

echo json_encode([
    'success' => true,
    'phase' => $phase,
    'encounter_type' => $encounterType,
    'direction' => $direction,
    'message' => $message,
    'hint' => $hint,
    'story_note' => $storyUpdate['note'] ?? null,
    'quiz_result' => [
        'quiz_id' => (string)$evaluatedQuiz['quiz']['id'],
        'is_correct' => $isCorrect,
        'selected_index' => $answerIndex,
        'correct_index' => $evaluatedQuiz['correct_index'],
        'correct_option' => $evaluatedQuiz['correct_option'],
        'fun_fact' => $evaluatedQuiz['fun_fact'],
        'reward_hint' => $isCorrect ? $hint : null,
        'direction_text' => $directionNote,
        'story_note' => $storyUpdate['note'] ?? null,
    ],
    'progress' => $normalized['progress'],
    'rules' => $normalized['rules'],
    'achievements' => [],
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
