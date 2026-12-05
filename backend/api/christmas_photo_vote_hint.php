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
        'message' => 'Bonus-Hinweise aus der Foto-Challenge sind nur während der Weihnachtsaktion verfügbar.',
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$auth = requireAuth($pdo);
$userId = (int)$auth['user_id'];
$normalized = normalizeChristmasProgressRow($pdo, $userId, $config, false);
$photoStatus = $normalized['progress']['photo_challenge'] ?? [];
$availableBonusHints = (int)($photoStatus['available_bonus_hints'] ?? 0);

if ($availableBonusHints <= 0) {
    http_response_code(409);
    $votesNeeded = (int)($photoStatus['votes_until_next_hint'] ?? ($config['photo_votes_per_bonus_hint'] ?? 5));
    echo json_encode([
        'success' => false,
        'phase' => $phase,
        'message' => $votesNeeded > 0
            ? "Stimme noch {$votesNeeded}× in der Foto-Challenge ab, um den nächsten Wichtel-Bonus-Tipp freizuschalten."
            : 'Aktuell sind alle Foto-Challenge-Bonus-Tipps bereits eingelöst.',
        'progress' => $normalized['progress'],
        'rules' => $normalized['rules'],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$nextClaimNumber = ((int)($normalized['row']['photo_vote_hint_claims'] ?? 0)) + 1;
$boostedHintScore = ((int)($normalized['progress']['total_hints_found'] ?? 0)) + 3;
$hint = buildChristmasWorkshopHint($boostedHintScore, $userId . '|xmas-photo-bonus|' . $nextClaimNumber);

$stmt = $pdo->prepare(
    "UPDATE christmas_elf_progress
     SET photo_vote_hint_claims = photo_vote_hint_claims + 1,
         last_hint_json = :last_hint_json
     WHERE user_id = :user_id"
);
$stmt->execute([
    'last_hint_json' => encodeJsonValue($hint),
    'user_id' => $userId,
]);

$normalized = normalizeChristmasProgressRow($pdo, $userId, $config, false);

echo json_encode([
    'success' => true,
    'phase' => $phase,
    'message' => $hint['text'] ?? 'Danke für deine Foto-Challenge-Stimmen! Der Wichtel flüstert dir einen Werkstatthinweis zu.',
    'hint' => $hint,
    'progress' => $normalized['progress'],
    'rules' => $normalized['rules'],
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
