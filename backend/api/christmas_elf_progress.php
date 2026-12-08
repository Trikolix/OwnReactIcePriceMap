<?php
require_once __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/../lib/christmas_campaign.php';

header('Content-Type: application/json; charset=utf-8');
date_default_timezone_set('Europe/Berlin');

$requestMethod = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if (!in_array($requestMethod, ['GET', 'POST'], true)) {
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
$auth = authenticateRequest($pdo);

$response = [
    'campaign_id' => $config['id'],
    'phase' => $phase,
    'requires_login' => !$auth,
    'rules' => [
        'elf_min_zoom' => (int)($config['elf_min_zoom'] ?? 9),
        'workshop_min_zoom' => (int)($config['workshop_min_zoom'] ?? 6),
    ],
    'workshop' => [
        'unlocked' => false,
        'found' => false,
        'requires_story_stage' => (int)($config['workshop_unlock_requirements']['story_stage'] ?? 1),
        'requires_hints' => (int)($config['workshop_unlock_requirements']['total_hints'] ?? 3),
    ],
];

if (!$auth) {
    echo json_encode($response, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$userId = (int)$auth['user_id'];
$context = $requestMethod === 'POST' ? getEasterMapContextFromRequest() : null;
$normalized = normalizeChristmasProgressRow($pdo, $userId, $config, false, $context);

echo json_encode(array_merge($response, [
    'progress' => $normalized['progress'],
    'rules' => $normalized['rules'],
    'workshop' => $normalized['progress']['workshop'] ?? $response['workshop'],
]), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
