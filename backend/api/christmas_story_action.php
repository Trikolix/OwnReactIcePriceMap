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
        'message' => 'Die Weihnachtsaktion ist aktuell nicht aktiv.',
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$auth = requireAuth($pdo);
$userId = (int)$auth['user_id'];
$payload = readSeasonalJsonBody();
$action = trim((string)($payload['action'] ?? ''));
$context = getEasterMapContextFromPayload($payload);

if ($action === 'relocate_elf') {
    $forcedContext = array_merge($context, [
        'relocate_if_far' => true,
        'force_relocate' => true,
    ]);
    $normalized = normalizeChristmasProgressRow($pdo, $userId, $config, false, $forcedContext);

    echo json_encode([
        'success' => true,
        'phase' => $phase,
        'message' => !empty($normalized['progress']['current_target'])
            ? 'Der Weihnachtswichtel winkt jetzt aus einer Eisdiele in deiner Nähe!'
            : 'Zoome noch etwas auf die Karte mit Eisdielen, damit sich der Wichtel niederlassen kann.',
        'progress' => $normalized['progress'],
        'rules' => $normalized['rules'],
        'achievements' => [],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$normalized = normalizeChristmasProgressRow($pdo, $userId, $config, false);
$row = $normalized['row'];
$progress = $normalized['progress'];
$storyState = decodeChristmasStoryState($row['story_state_json'] ?? null);
$storyStage = (int)($row['story_stage'] ?? 0);

if ($action === 'answer_quiz') {
    $quizId = trim((string)($payload['quiz_id'] ?? ''));
    $answerIndex = isset($payload['answer_index']) && is_numeric($payload['answer_index'])
        ? (int)$payload['answer_index']
        : null;

    if ($answerIndex === null || $answerIndex < 0 || $answerIndex > 3) {
        http_response_code(422);
        echo json_encode([
            'success' => false,
            'phase' => $phase,
            'message' => 'Bitte wähle eine Antwortmöglichkeit aus.',
            'progress' => $progress,
            'rules' => $normalized['rules'],
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $askedQuizIds = array_values(array_filter(array_map('strval', decodeJsonArray($row['asked_quiz_ids_json'] ?? null))));
    $quizOffset = (int)($row['hop_count'] ?? 0) + (int)($row['quiz_correct_count'] ?? 0);
    $evaluatedQuiz = evaluateChristmasQuizAnswer($quizId, $answerIndex, $userId, $askedQuizIds, $quizOffset);
    $isCorrect = !empty($evaluatedQuiz['is_correct']);

    $askedQuizIds[] = (string)$evaluatedQuiz['quiz']['id'];
    $askedQuizIds = array_values(array_unique($askedQuizIds));
    if (count($askedQuizIds) > 50) {
        $askedQuizIds = array_slice($askedQuizIds, -50);
    }

    $stmtAsked = $pdo->prepare(
        "UPDATE christmas_elf_progress
         SET asked_quiz_ids_json = :asked_quiz_ids_json
         WHERE user_id = :user_id"
    );
    $stmtAsked->execute([
        'asked_quiz_ids_json' => encodeJsonValue($askedQuizIds),
        'user_id' => $userId,
    ]);

    $hint = null;
    $storyUpdate = ['changed' => false, 'note' => null];
    if ($isCorrect) {
        $stmtReward = $pdo->prepare(
            "UPDATE christmas_elf_progress
             SET workshop_hint_claims = workshop_hint_claims + 1,
                 quiz_correct_count = quiz_correct_count + 1
             WHERE user_id = :user_id"
        );
        $stmtReward->execute(['user_id' => $userId]);

        $updatedFoundHints = ((int)($progress['total_hints_found'] ?? 0)) + 1;
        $hint = buildChristmasWorkshopHint($updatedFoundHints, $userId . '|xmas-edge-quiz|' . $updatedFoundHints);
        saveChristmasLastHint($pdo, $userId, $hint);
        $storyUpdate = recordChristmasQuizSuccessForStory($pdo, $row, $progress['photo_challenge'] ?? [], $config);
        $message = $storyUpdate['note'] ?: $hint['text'];
    } else {
        $message = sprintf('Knapp daneben! Richtige Antwort: „%s“.', $evaluatedQuiz['correct_option']);
    }

    $fresh = normalizeChristmasProgressRow($pdo, $userId, $config, false);

    echo json_encode([
        'success' => true,
        'phase' => $phase,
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
            'reward_hint' => $hint,
            'story_note' => $storyUpdate['note'] ?? null,
        ],
        'progress' => $fresh['progress'],
        'rules' => $fresh['rules'],
        'achievements' => [],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'submit_riddle') {
    $stageNumber = isset($payload['stage_number']) && is_numeric($payload['stage_number'])
        ? (int)$payload['stage_number']
        : ($storyStage + 1);
    $stageDef = getChristmasStoryStageByNumber($stageNumber);

    if (!$stageDef) {
        http_response_code(422);
        echo json_encode([
            'success' => false,
            'phase' => $phase,
            'message' => 'Unbekannte Rätsel-Etappe.',
            'progress' => $progress,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if (!isChristmasStageDateReached($stageDef)) {
        http_response_code(409);
        echo json_encode([
            'success' => false,
            'phase' => $phase,
            'message' => 'Diese Etappe öffnet erst am vorgesehenen Adventstag.',
            'progress' => $progress,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if ($stageNumber !== $storyStage + 1) {
        http_response_code(409);
        echo json_encode([
            'success' => false,
            'phase' => $phase,
            'message' => 'Bitte schließe zuerst die vorherige Etappe ab.',
            'progress' => $progress,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if ($stageNumber === 2) {
        $answer = (string)($payload['answer'] ?? '');
        if (!evaluateChristmasStage2Codeword($answer)) {
            $attempts = (int)($storyState['wrong_attempts']['stage_2'] ?? 0) + 1;
            $storyState['wrong_attempts']['stage_2'] = $attempts;
            persistChristmasStoryState($pdo, $userId, $storyStage, $storyState, false);
            $fresh = normalizeChristmasProgressRow($pdo, $userId, $config, false);
            $helpHint = $attempts >= 2 && !empty($stageDef['help_hint_strong'])
                ? $stageDef['help_hint'] . ' ' . $stageDef['help_hint_strong']
                : $stageDef['help_hint'];

            echo json_encode([
                'success' => false,
                'phase' => $phase,
                'message' => 'Noch nicht ganz das richtige Gewürz – schau dir den Wichtel-Tipp darunter an!',
                'help_hint' => $helpHint,
                'progress' => $fresh['progress'],
                'rules' => $fresh['rules'],
            ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            exit;
        }

        $ingredientId = (string)$stageDef['ingredient']['id'];
        $storyState['collected_ingredients'] = array_values(array_unique(array_merge($storyState['collected_ingredients'], [$ingredientId])));
        persistChristmasStoryState($pdo, $userId, 2, $storyState, false);
        $fresh = normalizeChristmasProgressRow($pdo, $userId, $config, false);

        echo json_encode([
            'success' => true,
            'phase' => $phase,
            'is_correct' => true,
            'message' => 'Richtig gerätselt! Du hast „Sternanis-Zimt“ eingesammelt.',
            'progress' => $fresh['progress'],
            'rules' => $fresh['rules'],
            'achievements' => [],
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if ($stageNumber === 4) {
        $choiceIndex = isset($payload['choice_index']) && is_numeric($payload['choice_index'])
            ? (int)$payload['choice_index']
            : -1;
        if (!evaluateChristmasStage4Logic($choiceIndex)) {
            $storyState['wrong_attempts']['stage_4'] = (int)($storyState['wrong_attempts']['stage_4'] ?? 0) + 1;
            persistChristmasStoryState($pdo, $userId, $storyStage, $storyState, false);
            $fresh = normalizeChristmasProgressRow($pdo, $userId, $config, false);

            echo json_encode([
                'success' => false,
                'phase' => $phase,
                'message' => getChristmasStage4FeedbackForWrongChoice($choiceIndex),
                'progress' => $fresh['progress'],
                'rules' => $fresh['rules'],
            ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            exit;
        }

        $ingredientId = (string)$stageDef['ingredient']['id'];
        $storyState['collected_ingredients'] = array_values(array_unique(array_merge($storyState['collected_ingredients'], [$ingredientId])));
        persistChristmasStoryState($pdo, $userId, 4, $storyState, false);
        $fresh = normalizeChristmasProgressRow($pdo, $userId, $config, false);

        echo json_encode([
            'success' => true,
            'phase' => $phase,
            'is_correct' => true,
            'message' => 'Genau kombiniert! Wichtel Nisse rückt das „Nordlicht-Karamell“ heraus.',
            'progress' => $fresh['progress'],
            'rules' => $fresh['rules'],
            'achievements' => [],
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if ($stageNumber === 5) {
        $choiceIndex = isset($payload['choice_index']) && is_numeric($payload['choice_index'])
            ? (int)$payload['choice_index']
            : -1;
        if (!evaluateChristmasStage5Choice($choiceIndex)) {
            $storyState['wrong_attempts']['stage_5'] = (int)($storyState['wrong_attempts']['stage_5'] ?? 0) + 1;
            persistChristmasStoryState($pdo, $userId, $storyStage, $storyState, false);
            $fresh = normalizeChristmasProgressRow($pdo, $userId, $config, false);

            echo json_encode([
                'success' => false,
                'phase' => $phase,
                'message' => 'Fast! Gesucht ist der nördlichste Bundesstaat der USA – berühmt für Gletscher und Polarlichter.',
                'progress' => $fresh['progress'],
                'rules' => $fresh['rules'],
            ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            exit;
        }

        $storyState['stage5_riddle_solved'] = true;
        persistChristmasStoryState($pdo, $userId, $storyStage, $storyState, false);
        $fresh = normalizeChristmasProgressRow($pdo, $userId, $config, false);

        echo json_encode([
            'success' => true,
            'phase' => $phase,
            'is_correct' => true,
            'message' => 'Korrekt! Die dritte weltweite Zutaten-Station in Alaska ist jetzt auf deiner Weltkarte sichtbar.',
            'progress' => $fresh['progress'],
            'rules' => $fresh['rules'],
            'achievements' => [],
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    http_response_code(422);
    echo json_encode([
        'success' => false,
        'phase' => $phase,
        'message' => 'Diese Etappe wird über die Karten-Station oder das Finale abgeschlossen.',
        'progress' => $progress,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'discover_station') {
    $stationId = trim((string)($payload['station_id'] ?? ''));
    $activeStation = $progress['active_secret_station'] ?? null;

    if (!$activeStation || $stationId === '' || $stationId !== (string)$activeStation['id']) {
        http_response_code(403);
        echo json_encode([
            'success' => false,
            'phase' => $phase,
            'message' => 'Diese geheime Karten-Station ist für dich noch nicht freigeschaltet.',
            'progress' => $progress,
            'rules' => $normalized['rules'],
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $targetStageNum = (int)$activeStation['stage_number'];
    $stageDef = getChristmasStoryStageByNumber($targetStageNum);
    $ingredientId = (string)($stageDef['ingredient']['id'] ?? '');
    $ingredientName = (string)($stageDef['ingredient']['name'] ?? 'Geheime Zutat');

    $storyState['discovered_stations'] = array_values(array_unique(array_merge($storyState['discovered_stations'], [$stationId])));
    if ($ingredientId !== '') {
        $storyState['collected_ingredients'] = array_values(array_unique(array_merge($storyState['collected_ingredients'], [$ingredientId])));
    }

    $nextStageNumber = max($storyStage, $targetStageNum);
    persistChristmasStoryState($pdo, $userId, $nextStageNumber, $storyState, false);
    $fresh = normalizeChristmasProgressRow($pdo, $userId, $config, false);

    echo json_encode([
        'success' => true,
        'phase' => $phase,
        'discovered_station' => $activeStation,
        'message' => sprintf(
            '%s entdeckt! Du hast „%s“ für das Weihnachts-Eisrezept eingesammelt.',
            (string)$activeStation['name'],
            $ingredientName
        ),
        'progress' => $fresh['progress'],
        'rules' => $fresh['rules'],
        'achievements' => [],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($action === 'unlock_finale') {
    $stage6 = getChristmasStoryStageByNumber(6);
    if (!$stage6 || !isChristmasStageDateReached($stage6)) {
        http_response_code(409);
        echo json_encode([
            'success' => false,
            'phase' => $phase,
            'message' => 'Das große Finale in Lappland öffnet ab dem 22.12.!',
            'progress' => $progress,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if ($storyStage < 5) {
        http_response_code(409);
        echo json_encode([
            'success' => false,
            'phase' => $phase,
            'message' => 'Sammle zuerst alle 5 geheimen Zutaten aus den Etappen 1 bis 5.',
            'progress' => $progress,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if (empty($progress['completed'])) {
        http_response_code(409);
        echo json_encode([
            'success' => false,
            'phase' => $phase,
            'message' => 'Entdecke zuerst die geheime Eis-Werkstatt in Lappland auf der Karte.',
            'progress' => $progress,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $recipeOrder = is_array($payload['recipe_order'] ?? null) ? $payload['recipe_order'] : [];
    if (!evaluateChristmasStage6RecipeOrder($recipeOrder)) {
        $storyState['wrong_attempts']['stage_6'] = (int)($storyState['wrong_attempts']['stage_6'] ?? 0) + 1;
        $correctPositions = countChristmasStage6CorrectPositions($recipeOrder);
        persistChristmasStoryState($pdo, $userId, $storyStage, $storyState, false);
        $fresh = normalizeChristmasProgressRow($pdo, $userId, $config, false);

        echo json_encode([
            'success' => false,
            'phase' => $phase,
            'correct_positions' => $correctPositions,
            'message' => sprintf(
                'Fast! %d von 5 Zutaten sitzen schon genau an der richtigen Stelle im Kessel. Vergleiche noch einmal die 5 Zeilen des Wichtel-Reims!',
                $correctPositions
            ),
            'progress' => $fresh['progress'],
            'rules' => $fresh['rules'],
            'achievements' => [],
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    persistChristmasStoryState($pdo, $userId, 6, $storyState, true);
    $achievements = grantSeasonalActionAward($pdo, 'christmas_2026', 'finale_completed', $userId);
    $fresh = normalizeChristmasProgressRow($pdo, $userId, $config, false);

    echo json_encode([
        'success' => true,
        'phase' => $phase,
        'is_correct' => true,
        'message' => 'Juhu! Die Weihnachts-Eismaschine am Polarkreis brummt wieder – du hast das Weihnachts-Eis 2026 gerettet!',
        'progress' => $fresh['progress'],
        'rules' => $fresh['rules'],
        'achievements' => $achievements,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

http_response_code(400);
echo json_encode([
    'success' => false,
    'message' => 'Unbekannte Aktion.',
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
