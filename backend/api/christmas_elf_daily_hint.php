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
        'message' => 'Tageshinweise sind nur während der Weihnachtsaktion verfügbar.',
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$auth = requireAuth($pdo);
$userId = (int)$auth['user_id'];
$normalized = normalizeChristmasProgressRow($pdo, $userId, $config, false);
$row = $normalized['row'];
$today = (new DateTimeImmutable('now', new DateTimeZone('Europe/Berlin')))->format('Y-m-d');
$currentTotalHints = (int)($normalized['progress']['total_hints_found'] ?? 0);

if (($row['last_hint_claimed_on'] ?? null) === $today) {
    $hint = getChristmasDailyHintForUser($userId, $today, (int)($row['hop_count'] ?? 0), $currentTotalHints);
    echo json_encode([
        'success' => true,
        'phase' => $phase,
        'message' => 'Der heutige Wichtel-Hinweis wurde bereits abgeholt.',
        'hint' => $hint,
        'progress' => $normalized['progress'],
        'rules' => $normalized['rules'],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$updatedTotalHints = $currentTotalHints + 1;
$hint = getChristmasDailyHintForUser($userId, $today, (int)($row['hop_count'] ?? 0), $updatedTotalHints);

$stmt = $pdo->prepare(
    "UPDATE christmas_elf_progress
     SET daily_hint_claims = daily_hint_claims + 1,
         last_hint_claimed_on = :today,
         last_hint_json = :last_hint_json
     WHERE user_id = :user_id"
);
$stmt->execute([
    'today' => $today,
    'last_hint_json' => encodeJsonValue($hint),
    'user_id' => $userId,
]);

$normalized = normalizeChristmasProgressRow($pdo, $userId, $config, false);

echo json_encode([
    'success' => true,
    'phase' => $phase,
    'message' => $hint['text'] ?? 'Der Weihnachtswichtel hat eine kleine Notiz dagelassen.',
    'hint' => $hint,
    'progress' => $normalized['progress'],
    'rules' => $normalized['rules'],
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
