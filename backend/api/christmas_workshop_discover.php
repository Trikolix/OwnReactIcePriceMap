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
        'message' => 'Die Weihnachts-Eiswerkstatt kann nur während der Weihnachtsaktion entdeckt werden.',
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$auth = requireAuth($pdo);
$userId = (int)$auth['user_id'];
$normalized = normalizeChristmasProgressRow($pdo, $userId, $config, false);
$alreadyCompleted = !empty($normalized['progress']['completed']);
$workshopUnlocked = !empty($normalized['progress']['workshop']['unlocked']);

if (!$alreadyCompleted && !$workshopUnlocked) {
    http_response_code(403);
    echo json_encode([
        'success' => false,
        'phase' => $phase,
        'message' => 'Die Eis-Werkstatt ist noch im Schneesturm verborgen. Schließe zuerst Etappe 1 ab und sammle mindestens 3 Hinweise!',
        'progress' => $normalized['progress'],
        'rules' => $normalized['rules'],
        'achievements' => [],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if (!$alreadyCompleted) {
    $stmt = $pdo->prepare(
        "UPDATE christmas_elf_progress
         SET completed_at = COALESCE(completed_at, NOW())
         WHERE user_id = :user_id"
    );
    $stmt->execute(['user_id' => $userId]);
}

$achievements = grantSeasonalActionAward($pdo, 'christmas_2026', 'hideout_found', $userId);
$normalized = normalizeChristmasProgressRow($pdo, $userId, $config, false);

$message = $alreadyCompleted
    ? 'Die Weihnachts-Eiswerkstatt am Polarkreis hast du bereits entdeckt.'
    : 'Du hast die geheime Weihnachts-Eiswerkstatt in Lappland gefunden!';

if (!$alreadyCompleted && !empty($achievements)) {
    $message .= ' Dein Secret Award wurde freigeschaltet.';
}

echo json_encode([
    'success' => true,
    'phase' => $phase,
    'message' => $message,
    'progress' => $normalized['progress'],
    'rules' => $normalized['rules'],
    'achievements' => $achievements,
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
