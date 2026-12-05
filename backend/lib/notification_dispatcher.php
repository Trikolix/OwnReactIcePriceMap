<?php
require_once __DIR__ . '/email_notification.php';
require_once __DIR__ . '/user_notification_settings.php';

function ensurePushInfrastructureSchema(PDO $pdo): void
{
    if (isset($GLOBALS['__push_infrastructure_schema_initialized']) || $pdo->inTransaction()) {
        return;
    }
    $GLOBALS['__push_infrastructure_schema_initialized'] = true;

    ensureUserNotificationSettingsSchema($pdo);
    ensureNotificationTypeSchema($pdo);

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS web_push_subscriptions (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            endpoint TEXT NOT NULL,
            endpoint_hash CHAR(64) NOT NULL,
            p256dh VARCHAR(255) NOT NULL,
            auth VARCHAR(255) NOT NULL,
            subscription_token VARCHAR(64) NOT NULL,
            user_agent VARCHAR(255) NULL DEFAULT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            last_success_at DATETIME NULL DEFAULT NULL,
            last_failure_at DATETIME NULL DEFAULT NULL,
            invalidated_at DATETIME NULL DEFAULT NULL,
            UNIQUE KEY uniq_web_push_endpoint_hash (endpoint_hash),
            UNIQUE KEY uniq_web_push_subscription_token (subscription_token),
            KEY idx_web_push_user (user_id, invalidated_at),
            CONSTRAINT fk_web_push_subscriptions_user FOREIGN KEY (user_id) REFERENCES nutzer(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS mobile_push_devices (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            platform VARCHAR(32) NOT NULL,
            provider VARCHAR(32) NOT NULL,
            device_token VARCHAR(255) NOT NULL,
            token_hash CHAR(64) NOT NULL,
            app_version VARCHAR(64) NULL DEFAULT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            last_success_at DATETIME NULL DEFAULT NULL,
            last_failure_at DATETIME NULL DEFAULT NULL,
            invalidated_at DATETIME NULL DEFAULT NULL,
            UNIQUE KEY uniq_mobile_push_token_hash (token_hash),
            KEY idx_mobile_push_user (user_id, invalidated_at),
            CONSTRAINT fk_mobile_push_devices_user FOREIGN KEY (user_id) REFERENCES nutzer(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS push_notification_deliveries (
            id INT AUTO_INCREMENT PRIMARY KEY,
            notification_id INT NOT NULL,
            user_id INT NOT NULL,
            channel VARCHAR(16) NOT NULL,
            target_id INT NULL DEFAULT NULL,
            subscription_token VARCHAR(64) NULL DEFAULT NULL,
            payload_json LONGTEXT NOT NULL,
            status VARCHAR(16) NOT NULL DEFAULT 'pending',
            provider_status_code INT NULL DEFAULT NULL,
            provider_response TEXT NULL DEFAULT NULL,
            signal_sent_at DATETIME NULL DEFAULT NULL,
            pulled_at DATETIME NULL DEFAULT NULL,
            shown_at DATETIME NULL DEFAULT NULL,
            clicked_at DATETIME NULL DEFAULT NULL,
            failure_at DATETIME NULL DEFAULT NULL,
            attempt_count INT NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            delivered_at DATETIME NULL DEFAULT NULL,
            last_error TEXT NULL DEFAULT NULL,
            KEY idx_push_deliveries_pending (channel, subscription_token, status, created_at),
            KEY idx_push_deliveries_notification (notification_id),
            CONSTRAINT fk_push_deliveries_notification FOREIGN KEY (notification_id) REFERENCES benachrichtigungen(id) ON DELETE CASCADE,
            CONSTRAINT fk_push_deliveries_user FOREIGN KEY (user_id) REFERENCES nutzer(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
    ");

    ensurePushDeliveryAuditColumns($pdo);

    $initialized = true;
}

function ensurePushDeliveryAuditColumns(PDO $pdo): void
{
    $columns = [
        'provider_status_code' => 'INT NULL DEFAULT NULL AFTER status',
        'provider_response' => 'TEXT NULL DEFAULT NULL AFTER provider_status_code',
        'signal_sent_at' => 'DATETIME NULL DEFAULT NULL AFTER provider_response',
        'pulled_at' => 'DATETIME NULL DEFAULT NULL AFTER signal_sent_at',
        'shown_at' => 'DATETIME NULL DEFAULT NULL AFTER pulled_at',
        'clicked_at' => 'DATETIME NULL DEFAULT NULL AFTER shown_at',
        'failure_at' => 'DATETIME NULL DEFAULT NULL AFTER clicked_at',
        'attempt_count' => 'INT NOT NULL DEFAULT 0 AFTER failure_at',
    ];

    foreach ($columns as $columnName => $columnDefinition) {
        $stmt = $pdo->query("SHOW COLUMNS FROM push_notification_deliveries LIKE '$columnName'");
        if (!($stmt && $stmt->fetch(PDO::FETCH_ASSOC))) {
            $pdo->exec("ALTER TABLE push_notification_deliveries ADD COLUMN $columnName $columnDefinition");
        }
    }
}

function ensureNotificationTypeSchema(PDO $pdo): void
{
    try {
        $stmt = $pdo->query("SHOW COLUMNS FROM benachrichtigungen LIKE 'typ'");
        $column = $stmt ? $stmt->fetch(PDO::FETCH_ASSOC) : false;
        $type = (string)($column['Type'] ?? '');
        if ($type && strpos($type, "'ice_date'") === false) {
            $pdo->exec("
                ALTER TABLE benachrichtigungen
                MODIFY COLUMN typ ENUM(
                    'kommentar',
                    'new_user',
                    'systemmeldung',
                    'kommentar_bewertung',
                    'checkin_mention',
                    'kommentar_route',
                    'kommentar_new_user',
                    'team_challenge',
                    'ice_date',
                    'engagement',
                    'photo_challenge',
                    'kommentar_award',
                    'mention',
                    'like'
                ) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL
            ");
        }
    } catch (Throwable $e) {
        error_log("Failed to ensure benachrichtigungen.typ supports like: " . $e->getMessage());
    }
}

function pushBase64UrlEncode(string $input): string
{
    return rtrim(strtr(base64_encode($input), '+/', '-_'), '=');
}

function pushJsonEncode($value): string
{
    return json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}

function pushNormalizeJsonData($value): array
{
    if (is_array($value)) {
        return $value;
    }

    if (is_string($value) && $value !== '') {
        $decoded = json_decode($value, true);
        if (is_array($decoded)) {
            return $decoded;
        }
    }

    return [];
}

function pushEnv(string $key, ?string $default = null): ?string
{
    $value = getenv($key);
    if ($value === false || $value === null || $value === '') {
        return $default;
    }

    return str_replace('
', "
", $value);
}

function pushHttpRequest(string $url, string $method = 'POST', array $headers = [], ?string $body = null): array
{
    $headerLines = [];
    foreach ($headers as $name => $value) {
        $headerLines[] = $name . ': ' . $value;
    }

    $context = stream_context_create([
        'http' => [
            'method' => $method,
            'header' => implode("
", $headerLines),
            'content' => $body ?? '',
            'ignore_errors' => true,
            'timeout' => 15,
        ],
    ]);

    $responseBody = @file_get_contents($url, false, $context);
    $rawHeaders = $http_response_header ?? [];
    $statusCode = 0;
    foreach ($rawHeaders as $line) {
        if (preg_match('~^HTTP/\S+\s+(\d{3})~', $line, $matches)) {
            $statusCode = (int)$matches[1];
            break;
        }
    }

    return [
        'status' => $statusCode,
        'body' => $responseBody === false ? '' : $responseBody,
        'headers' => $rawHeaders,
    ];
}

function notificationTypeToSettingField(string $type): string
{
    switch ($type) {
        case 'checkin_mention':
            return 'notify_checkin_mention';
        case 'team_challenge':
            return 'notify_team_challenge';
        case 'ice_date':
            return 'notify_ice_date';
        case 'systemmeldung':
        case 'engagement':
            return 'notify_news';
        case 'photo_challenge':
            return 'notify_photo_challenge';
        case 'mention':
            return 'notify_mention';
        case 'like':
            return 'notify_like';
        case 'kommentar':
        case 'kommentar_bewertung':
        case 'kommentar_route':
        case 'kommentar_new_user':
        case 'kommentar_award':
        case 'new_user':
        default:
            return 'notify_comment';
    }
}

function fetchUserNotificationSettings(PDO $pdo, int $userId): array
{
    ensureUserNotificationSettingsSchema($pdo);

    $stmt = $pdo->prepare("
        SELECT
            notify_checkin_mention,
            notify_comment,
            notify_comment_participated,
            notify_news,
            notify_team_challenge,
            notify_ice_date,
            notify_checkin_mention_push,
            notify_comment_push,
            notify_comment_participated_push,
            notify_news_push,
            notify_team_challenge_push,
            notify_ice_date_push,
            notify_photo_challenge,
            notify_photo_challenge_push,
            notify_mention,
            notify_mention_push,
            notify_like,
            notify_like_push,
            push_enabled_web,
            push_enabled_android,
            show_onboarding_checklist
        FROM user_notification_settings
        WHERE user_id = :user_id
        ORDER BY id ASC
        LIMIT 1
    ");
    $stmt->execute(['user_id' => $userId]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);

    if ($row) {
        return array_map('intval', $row);
    }

    return [
        'notify_checkin_mention' => 1,
        'notify_comment' => 1,
        'notify_comment_participated' => 1,
        'notify_news' => 0,
        'notify_team_challenge' => 1,
        'notify_ice_date' => 1,
        'notify_checkin_mention_push' => 1,
        'notify_comment_push' => 1,
        'notify_comment_participated_push' => 1,
        'notify_news_push' => 0,
        'notify_team_challenge_push' => 1,
        'notify_ice_date_push' => 1,
        'notify_photo_challenge' => 1,
        'notify_photo_challenge_push' => 1,
        'notify_mention' => 1,
        'notify_mention_push' => 1,
        'notify_like' => 0,
        'notify_like_push' => 1,
        'push_enabled_web' => 0,
        'push_enabled_android' => 0,
        'show_onboarding_checklist' => 1,
    ];
}

function saveUserNotificationSettings(PDO $pdo, int $userId, array $changes): array
{
    ensureUserNotificationSettingsSchema($pdo);
    $ownsTransaction = !$pdo->inTransaction();
    if ($ownsTransaction) $pdo->beginTransaction();
    try {
        // The existing schema has a non-unique user_id index. Serialize writes
        // on the user row instead of relying on INSERT ... ON DUPLICATE KEY.
        $lock = $pdo->prepare('SELECT id FROM nutzer WHERE id = ? FOR UPDATE');
        $lock->execute([$userId]);
        if (!$lock->fetchColumn()) throw new InvalidArgumentException('Nutzer wurde nicht gefunden.');
        $settings = fetchUserNotificationSettings($pdo, $userId);
        $changes = array_intersect_key($changes, $settings);
        foreach ($changes as $key => $value) $changes[$key] = (int)((int)$value === 1);
        $existing = $pdo->prepare('SELECT id FROM user_notification_settings WHERE user_id = ? LIMIT 1');
        $existing->execute([$userId]);
        if ($existing->fetchColumn()) {
            if ($changes) {
                $assignments = array_map(static fn($key) => "$key = ?", array_keys($changes));
                // Update submitted fields in every existing row, including
                // duplicates left by older writes, without changing other preferences.
                $pdo->prepare('UPDATE user_notification_settings SET ' . implode(', ', $assignments)
                    . ', updated_at = NOW() WHERE user_id = ?')->execute([...array_values($changes), $userId]);
            }
        } else {
            $settings = array_replace($settings, $changes);
            $pdo->prepare('INSERT INTO user_notification_settings (user_id, ' . implode(', ', array_keys($settings))
                . ') VALUES (' . implode(', ', array_fill(0, count($settings) + 1, '?')) . ')')
                ->execute([$userId, ...array_values($settings)]);
        }
        $saved = fetchUserNotificationSettings($pdo, $userId);
        if ($ownsTransaction) $pdo->commit();
        return $saved;
    } catch (Throwable $error) {
        if ($ownsTransaction && $pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }
}

function isNotificationAllowedForUser(PDO $pdo, int $userId, string $notificationType, string $channel = 'push'): bool
{
    $settings = fetchUserNotificationSettings($pdo, $userId);
    $field = notificationTypeToSettingField($notificationType);
    if ($channel === 'push') {
        $field .= '_push';
    }
    return (int)($settings[$field] ?? 1) === 1;
}

function createNotification(PDO $pdo, int $recipientId, string $type, int $referenceId, string $text, array $extraData = [], array $context = []): array
{
    ensurePushInfrastructureSchema($pdo);

    $stmt = $pdo->prepare("
        INSERT INTO benachrichtigungen (empfaenger_id, typ, referenz_id, text, ist_gelesen, zusatzdaten)
        VALUES (:recipient_id, :type, :reference_id, :text, 0, :extra_data)
    ");
    $stmt->execute([
        'recipient_id' => $recipientId,
        'type' => $type,
        'reference_id' => $referenceId,
        'text' => $text,
        'extra_data' => pushJsonEncode($extraData),
    ]);

    $notificationId = (int)$pdo->lastInsertId();
    $notification = fetchNotificationById($pdo, $notificationId);
    if (!$notification) {
        throw new RuntimeException('Benachrichtigung konnte nicht geladen werden.');
    }

    dispatchNotification($pdo, $notification, $context);

    return $notification;
}

function fetchNotificationById(PDO $pdo, int $notificationId): ?array
{
    $stmt = $pdo->prepare("
        SELECT id, empfaenger_id, typ, referenz_id, text, ist_gelesen, erstellt_am, zusatzdaten
        FROM benachrichtigungen
        WHERE id = :id
        LIMIT 1
    ");
    $stmt->execute(['id' => $notificationId]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$row) {
        return null;
    }

    $row['id'] = (int)$row['id'];
    $row['empfaenger_id'] = (int)$row['empfaenger_id'];
    $row['referenz_id'] = (int)$row['referenz_id'];
    $row['ist_gelesen'] = (int)$row['ist_gelesen'];

    return $row;
}

function buildNotificationDeeplink(array $notification): ?string
{
    $data = pushNormalizeJsonData($notification['zusatzdaten'] ?? null);
    $recipientId = (int)($notification['empfaenger_id'] ?? 0);

    switch ($notification['typ']) {
        case 'kommentar':
            $commentId = (int)($data['kommentar_id'] ?? $notification['referenz_id']);
            if (!empty($data['checkin_id']) && !empty($data['eisdiele_id'])) {
                return '/map/activeShop/' . (int)$data['eisdiele_id'] . '?tab=checkins&focusCheckin=' . (int)$data['checkin_id'] . ($commentId > 0 ? '&focusComment=' . $commentId : '');
            }
            return !empty($data['checkin_id'])
                ? '/dashboard/target?type=checkin&id=' . (int)$data['checkin_id'] . ($commentId > 0 ? '&focusComment=' . $commentId : '')
                : null;
        case 'kommentar_bewertung':
            if (!empty($data['bewertung_id']) && !empty($data['eisdiele_id'])) {
                $commentId = (int)($data['kommentar_id'] ?? $notification['referenz_id']);
                return '/map/activeShop/' . (int)$data['eisdiele_id'] . '?tab=reviews&focusReview=' . (int)$data['bewertung_id'] . ($commentId > 0 ? '&focusComment=' . $commentId : '');
            }
            return null;
        case 'kommentar_route':
            if (!empty($data['route_id']) && !empty($data['route_autor_id'])) {
                $commentId = (int)($data['kommentar_id'] ?? $notification['referenz_id']);
                return '/user/' . (int)$data['route_autor_id'] . '?tab=routes&focusRoute=' . (int)$data['route_id'] . ($commentId > 0 ? '&focusComment=' . $commentId : '');
            }
            return null;
        case 'kommentar_new_user':
            $targetUserId = (int)($data['user_registration_id'] ?? $notification['referenz_id']);
            $commentId = (int)($data['kommentar_id'] ?? $notification['referenz_id']);
            return $targetUserId > 0
                ? '/dashboard/target?type=new_user&id=' . $targetUserId . ($commentId > 0 ? '&focusComment=' . $commentId : '')
                : '/dashboard';
        case 'kommentar_award':
            $awardId = (int)($data['user_award_id'] ?? 0);
            $commentId = (int)($data['kommentar_id'] ?? $notification['referenz_id']);
            return $awardId > 0
                ? '/dashboard/target?type=award&id=' . $awardId . ($commentId > 0 ? '&focusComment=' . $commentId : '')
                : '/dashboard';
        case 'like':
            $entityType = $data['entity_type'] ?? '';
            $entityId = (int)($data['entity_id'] ?? 0);
            if ($entityType === 'checkin') {
                $checkinId = (int)($data['checkin_id'] ?? $entityId);
                $shopId = (int)($data['eisdiele_id'] ?? 0);
                return $shopId > 0 && $checkinId > 0
                    ? '/map/activeShop/' . $shopId . '?tab=checkins&focusCheckin=' . $checkinId
                    : ($checkinId > 0 ? '/dashboard/target?type=checkin&id=' . $checkinId : null);
            } elseif ($entityType === 'bewertung') {
                $reviewId = (int)($data['bewertung_id'] ?? $entityId);
                $shopId = (int)($data['eisdiele_id'] ?? 0);
                return $shopId > 0 && $reviewId > 0
                    ? '/map/activeShop/' . $shopId . '?tab=reviews&focusReview=' . $reviewId
                    : null;
            } elseif ($entityType === 'route') {
                $routeId = (int)($data['route_id'] ?? $entityId);
                $routeOwnerId = (int)($data['route_autor_id'] ?? 0);
                return $routeOwnerId > 0 && $routeId > 0
                    ? '/user/' . $routeOwnerId . '?tab=routes&focusRoute=' . $routeId
                    : null;
            } elseif ($entityType === 'kommentar') {
                $commentId = (int)($data['kommentar_id'] ?? $entityId);
                if (!empty($data['checkin_id']) && !empty($data['eisdiele_id'])) {
                    return '/map/activeShop/' . (int)$data['eisdiele_id'] . '?tab=checkins&focusCheckin=' . (int)$data['checkin_id'] . ($commentId > 0 ? '&focusComment=' . $commentId : '');
                }
                if (!empty($data['checkin_id'])) {
                    return '/dashboard/target?type=checkin&id=' . (int)$data['checkin_id'] . ($commentId > 0 ? '&focusComment=' . $commentId : '');
                }
                if (!empty($data['bewertung_id']) && !empty($data['eisdiele_id'])) {
                    return '/map/activeShop/' . (int)$data['eisdiele_id'] . '?tab=reviews&focusReview=' . (int)$data['bewertung_id'] . ($commentId > 0 ? '&focusComment=' . $commentId : '');
                }
                if (!empty($data['route_id']) && !empty($data['route_autor_id'])) {
                    return '/user/' . (int)$data['route_autor_id'] . '?tab=routes&focusRoute=' . (int)$data['route_id'] . ($commentId > 0 ? '&focusComment=' . $commentId : '');
                }
                if (!empty($data['user_registration_id'])) {
                    return '/dashboard/target?type=new_user&id=' . (int)$data['user_registration_id'] . ($commentId > 0 ? '&focusComment=' . $commentId : '');
                }
                if (!empty($data['user_award_id'])) {
                    return '/dashboard/target?type=award&id=' . (int)$data['user_award_id'] . ($commentId > 0 ? '&focusComment=' . $commentId : '');
                }
                return null;
            } elseif ($entityType === 'user_registration') {
                $targetUserId = (int)($data['user_registration_id'] ?? $entityId);
                return $targetUserId > 0 ? '/dashboard/target?type=new_user&id=' . $targetUserId : null;
            } elseif ($entityType === 'user_award') {
                $awardId = (int)($data['user_award_id'] ?? $entityId);
                return $awardId > 0 ? '/dashboard/target?type=award&id=' . $awardId : null;
            }
            return null;
        case 'new_user':
            return '/user/' . (int)$notification['referenz_id'];
        case 'team_challenge':
            $challengeId = (int)($data['team_challenge_id'] ?? $notification['referenz_id']);
            return $challengeId > 0 ? '/challenge?tab=team&teamChallengeId=' . $challengeId : '/challenge?tab=team';
        case 'ice_date':
            $dateId = (int)($data['ice_date_id'] ?? $notification['referenz_id']);
            return $dateId > 0 ? '/ice-date?id=' . $dateId : '/ice-date';
        case 'systemmeldung':
            return $recipientId > 0
                ? '/user/' . $recipientId . '?systemmeldungId=' . (int)$notification['referenz_id'] . '&notificationId=' . (int)$notification['id']
                : null;
        case 'engagement':
            return !empty($data['deeplink']) ? (string)$data['deeplink'] : '/challenge';
        case 'photo_challenge':
            return !empty($data['deeplink']) ? (string)$data['deeplink'] : '/photo-challenge/' . (int)$notification['referenz_id'];
        case 'mention':
            if (isset($data['reference_type'])) {
                if ($data['reference_type'] === 'checkin_kommentar') {
                    return !empty($data['eisdiele_id'])
                        ? '/map/activeShop/' . (int)$data['eisdiele_id'] . '?tab=checkins&focusCheckin=' . (int)$notification['referenz_id'] . '&focusComment=' . (int)$data['kommentar_id']
                        : '/dashboard/target?type=checkin&id=' . (int)$notification['referenz_id'] . '&focusComment=' . (int)$data['kommentar_id'];
                } elseif ($data['reference_type'] === 'bewertung_kommentar') {
                    return '/map/activeShop/' . (int)$data['eisdiele_id'] . '?tab=reviews&focusReview=' . (int)$notification['referenz_id'] . '&focusComment=' . (int)$data['kommentar_id'];
                } elseif ($data['reference_type'] === 'route_kommentar') {
                    return '/user/' . (int)$data['route_autor_id'] . '?tab=routes&focusRoute=' . (int)$notification['referenz_id'] . '&focusComment=' . (int)$data['kommentar_id'];
                } elseif ($data['reference_type'] === 'user_registration_kommentar') {
                    return '/dashboard/target?type=new_user&id=' . (int)$notification['referenz_id'] . '&focusComment=' . (int)$data['kommentar_id'];
                } elseif ($data['reference_type'] === 'user_award_kommentar') {
                    return '/dashboard/target?type=award&id=' . (int)$notification['referenz_id'] . '&focusComment=' . (int)$data['kommentar_id'];
                } elseif ($data['reference_type'] === 'checkin') {
                    return !empty($data['eisdiele_id'])
                        ? '/map/activeShop/' . (int)$data['eisdiele_id'] . '?tab=checkins&focusCheckin=' . (int)$notification['referenz_id']
                        : '/dashboard/target?type=checkin&id=' . (int)$notification['referenz_id'];
                } elseif ($data['reference_type'] === 'route') {
                    return '/user/' . (int)$data['source_user_id'] . '?tab=routes&focusRoute=' . (int)$notification['referenz_id'];
                }
            }
            return $recipientId > 0
                ? '/user/' . $recipientId . '?mentionNotificationId=' . (int)$notification['id']
                : null;
        case 'checkin_mention':
            $checkinId = (int)($data['checkin_id'] ?? $notification['referenz_id']);
            if (empty($data['shop_id']) && empty($data['eisdiele_id'])) {
                return $checkinId > 0 ? '/dashboard/target?type=checkin&id=' . $checkinId : null;
            }
            return $recipientId > 0
                ? '/user/' . $recipientId . '?mentionNotificationId=' . (int)$notification['id']
                : null;
        default:
            return null;
    }
}

function resolveNotificationIconUrl(?PDO $pdo, array $notification): string
{
    $defaultIcon = 'https://ice-app.de/favicon.ico';

    if (!$pdo || ($notification['typ'] ?? '') === 'systemmeldung') {
        return $defaultIcon;
    }

    $actorUserId = null;
    $data = pushNormalizeJsonData($notification['zusatzdaten'] ?? null);

    // 1. Direkte User-ID aus Zusatzdaten
    if (!empty($data['actor_user_id'])) {
        $actorUserId = (int)$data['actor_user_id'];
    } elseif (!empty($data['by_user'])) {
        $actorUserId = (int)$data['by_user'];
    } elseif (!empty($data['source_user_id'])) {
        $actorUserId = (int)$data['source_user_id'];
    } elseif (!empty($data['liker_id'])) {
        $actorUserId = (int)$data['liker_id'];
    } elseif (!empty($data['byUserId'])) {
        $actorUserId = (int)$data['byUserId'];
    } elseif (!empty($data['sender_user_id'])) {
        $actorUserId = (int)$data['sender_user_id'];
    }

    // 2. Ableiten anhand von Notification-Typ und Referenz-ID
    if (!$actorUserId) {
        $type = (string)($notification['typ'] ?? '');
        $refId = (int)($notification['referenz_id'] ?? 0);

        if ($type === 'like') {
            $entityType = (string)($data['entity_type'] ?? '');
            if ($entityType !== '' && $refId > 0) {
                try {
                    $stmt = $pdo->prepare("SELECT user_id FROM likes WHERE entity_type = ? AND entity_id = ? ORDER BY created_at DESC LIMIT 1");
                    $stmt->execute([$entityType, $refId]);
                    $actorUserId = (int)$stmt->fetchColumn() ?: null;
                } catch (Exception $e) {}
            }
        } elseif (strpos($type, 'kommentar') === 0) {
            $kommentarId = (int)($data['kommentar_id'] ?? $refId);
            if ($kommentarId > 0) {
                try {
                    $stmt = $pdo->prepare("SELECT nutzer_id FROM kommentare WHERE id = ?");
                    $stmt->execute([$kommentarId]);
                    $actorUserId = (int)$stmt->fetchColumn() ?: null;
                } catch (Exception $e) {}
            }
        } elseif ($type === 'checkin_mention') {
            $checkinId = (int)($data['checkin_id'] ?? $refId);
            if ($checkinId > 0) {
                try {
                    $stmt = $pdo->prepare("SELECT nutzer_id FROM checkins WHERE id = ?");
                    $stmt->execute([$checkinId]);
                    $actorUserId = (int)$stmt->fetchColumn() ?: null;
                } catch (Exception $e) {}
            }
        } elseif ($type === 'mention') {
            if (!empty($data['source_user_id'])) {
                $actorUserId = (int)$data['source_user_id'];
            }
        } elseif ($type === 'ice_date') {
            $dateId = (int)($data['ice_date_id'] ?? $refId);
            if ($dateId > 0) {
                try {
                    $stmt = $pdo->prepare("SELECT creator_user_id FROM ice_dates WHERE id = ?");
                    $stmt->execute([$dateId]);
                    $actorUserId = (int)$stmt->fetchColumn() ?: null;
                } catch (Exception $e) {}
            }
        }
    }

    // 3. Wenn User-ID ermittelt wurde, Profilbild aus user_profile_images laden
    if ($actorUserId && $actorUserId > 0) {
        try {
            require_once __DIR__ . '/user_profile.php';
            $avatarPath = getUserAvatarPath($pdo, $actorUserId);
            if ($avatarPath && trim($avatarPath) !== '') {
                $cleanPath = ltrim(trim($avatarPath), '/');
                if (preg_match('/^https?:\/\//i', $cleanPath)) {
                    return $cleanPath;
                }
                return rtrim(pushEnv('ICEAPP_ASSET_BASE_URL', 'https://ice-app.de/'), '/') . '/' . $cleanPath;
            }
        } catch (Exception $e) {}
    }

    return $defaultIcon;
}

function buildPushPayload(array $notification, ?PDO $pdo = null): array
{
    $data = pushNormalizeJsonData($notification['zusatzdaten'] ?? null);
    if (($notification['typ'] ?? '') === 'systemmeldung') $data = [];
    $deeplink = buildNotificationDeeplink($notification);

    return [
        'notification_id' => (int)$notification['id'],
        'type' => (string)$notification['typ'],
        'title' => 'Ice App',
        'body' => (string)$notification['text'],
        'icon' => resolveNotificationIconUrl($pdo, $notification),
        'badge' => 'https://ice-app.de/favicon.ico',
        'deeplink' => $deeplink,
        'reference_id' => (int)$notification['referenz_id'],
        'tag' => 'notification-' . (int)$notification['id'],
        'meta' => $data,
    ];
}

function dispatchNotification(PDO $pdo, array $notificationRecord, array $context = []): void
{
    ensurePushInfrastructureSchema($pdo);

    $recipientId = (int)$notificationRecord['empfaenger_id'];
    if ($recipientId <= 0) {
        return;
    }

    if (!empty($context['email']) && is_array($context['email'])) {
        $email = $context['email'];
        sendNotificationEmailIfAllowed(
            $pdo,
            $recipientId,
            (string)($email['type'] ?? 'comment'),
            (string)($email['senderName'] ?? 'Ice App'),
            (array)($email['extra'] ?? [])
        );
    }

    if (!isNotificationAllowedForUser($pdo, $recipientId, (string)$notificationRecord['typ'], 'push')) {
        return;
    }

    $settings = fetchUserNotificationSettings($pdo, $recipientId);
    $payload = buildPushPayload($notificationRecord, $pdo);

    if ((int)$settings['push_enabled_web'] === 1) {
        queueAndSendWebPush($pdo, $recipientId, $notificationRecord, $payload);
    }

    if ((int)$settings['push_enabled_android'] === 1) {
        sendAndroidPush($pdo, $recipientId, $notificationRecord, $payload);
    }
}

function queueAndSendWebPush(PDO $pdo, int $userId, array $notificationRecord, array $payload): void
{
    $subscriptions = fetchActiveWebPushSubscriptions($pdo, $userId);
    foreach ($subscriptions as $subscription) {
        $deliveryId = queueWebPushDelivery($pdo, $notificationRecord, $subscription, $payload);
        sendWebPushSignal($pdo, $subscription, $deliveryId);
    }
}

function fetchActiveWebPushSubscriptions(PDO $pdo, int $userId): array
{
    $stmt = $pdo->prepare("
        SELECT id, endpoint, p256dh, auth, subscription_token, user_agent
        FROM web_push_subscriptions
        WHERE user_id = :user_id
          AND invalidated_at IS NULL
    ");
    $stmt->execute(['user_id' => $userId]);
    return $stmt->fetchAll(PDO::FETCH_ASSOC) ?: [];
}

function queueWebPushDelivery(PDO $pdo, array $notificationRecord, array $subscription, array $payload): int
{
    $stmt = $pdo->prepare("
        INSERT INTO push_notification_deliveries (
            notification_id,
            user_id,
            channel,
            target_id,
            subscription_token,
            payload_json,
            status
        ) VALUES (
            :notification_id,
            :user_id,
            'web',
            :target_id,
            :subscription_token,
            :payload_json,
            'pending'
        )
    ");
    $stmt->execute([
        'notification_id' => (int)$notificationRecord['id'],
        'user_id' => (int)$notificationRecord['empfaenger_id'],
        'target_id' => (int)$subscription['id'],
        'subscription_token' => (string)$subscription['subscription_token'],
        'payload_json' => pushJsonEncode($payload),
    ]);

    $deliveryId = (int)$pdo->lastInsertId();
    updatePushDeliveryPayload($pdo, $deliveryId, $payload, 'web');

    return $deliveryId;
}

function queueAndroidPushDelivery(PDO $pdo, array $notificationRecord, array $device, array $payload): int
{
    $stmt = $pdo->prepare("
        INSERT INTO push_notification_deliveries (
            notification_id,
            user_id,
            channel,
            target_id,
            payload_json,
            status
        ) VALUES (
            :notification_id,
            :user_id,
            'android',
            :target_id,
            :payload_json,
            'pending'
        )
    ");
    $stmt->execute([
        'notification_id' => (int)$notificationRecord['id'],
        'user_id' => (int)$notificationRecord['empfaenger_id'],
        'target_id' => (int)$device['id'],
        'payload_json' => pushJsonEncode($payload),
    ]);

    $deliveryId = (int)$pdo->lastInsertId();
    updatePushDeliveryPayload($pdo, $deliveryId, $payload, 'android');

    return $deliveryId;
}

function updatePushDeliveryPayload(PDO $pdo, int $deliveryId, array $payload, string $channel): array
{
    $payload['delivery_id'] = $deliveryId;
    $payload['channel'] = $channel;

    $stmt = $pdo->prepare("
        UPDATE push_notification_deliveries
        SET payload_json = :payload_json
        WHERE id = :id
    ");
    $stmt->execute([
        'payload_json' => pushJsonEncode($payload),
        'id' => $deliveryId,
    ]);

    return $payload;
}

function fetchPendingWebPushPayloads(PDO $pdo, string $subscriptionToken, int $limit = 20): array
{
    ensurePushInfrastructureSchema($pdo);

    $stmt = $pdo->prepare("
        SELECT d.id, d.payload_json
        FROM push_notification_deliveries d
        JOIN benachrichtigungen b ON b.id=d.notification_id
        JOIN web_push_subscriptions ws ON ws.subscription_token=d.subscription_token AND ws.user_id=d.user_id AND ws.invalidated_at IS NULL
        LEFT JOIN systemmeldungen m ON b.typ='systemmeldung' AND m.id=b.referenz_id
        LEFT JOIN user_notification_settings s ON s.id=(SELECT MIN(settings.id) FROM user_notification_settings settings WHERE settings.user_id=d.user_id)
        WHERE d.channel = 'web'
          AND d.subscription_token = :subscription_token
          AND d.status = 'pending'
          AND s.push_enabled_web = 1
          AND d.shown_at IS NULL
          AND d.created_at >= DATE_SUB(NOW(), INTERVAL 14 DAY)
          AND (d.pulled_at IS NULL OR d.pulled_at < DATE_SUB(NOW(), INTERVAL 2 MINUTE))
          AND (b.typ <> 'systemmeldung' OR (m.state='published' AND s.notify_news_push=1 AND s.push_enabled_web=1))
        ORDER BY d.created_at ASC,d.id ASC
        LIMIT " . max(1, min(50, $limit))
    );
    $stmt->execute(['subscription_token' => $subscriptionToken]);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC) ?: [];

    if (!$rows) {
        return [];
    }

    $ids = array_map(static fn(array $row): int => (int)$row['id'], $rows);
    $pdo->prepare("
        UPDATE push_notification_deliveries
        SET pulled_at = NOW()
        WHERE id IN (" . implode(',', $ids) . ")
    ")->execute();

    $payloads = [];
    foreach ($rows as $row) {
        $decoded = json_decode((string)$row['payload_json'], true);
        if (is_array($decoded)) {
            $payloads[] = $decoded;
        }
    }

    return $payloads;
}

function generateWebPushSubscriptionToken(): string
{
    return bin2hex(random_bytes(16));
}

function upsertWebPushSubscription(PDO $pdo, int $userId, array $subscription, ?string $userAgent = null, bool $activate = false): array
{
    ensurePushInfrastructureSchema($pdo);

    $endpoint = trim((string)($subscription['endpoint'] ?? ''));
    $keys = (array)($subscription['keys'] ?? []);
    $p256dh = trim((string)($keys['p256dh'] ?? ''));
    $auth = trim((string)($keys['auth'] ?? ''));

    if ($endpoint === '' || $p256dh === '' || $auth === '') {
        throw new InvalidArgumentException('Ungültige Web-Push-Subscription.');
    }

    $endpointHash = hash('sha256', $endpoint);
    $stmt = $pdo->prepare("
        SELECT id, user_id, subscription_token, invalidated_at
        FROM web_push_subscriptions
        WHERE endpoint_hash = :endpoint_hash
        LIMIT 1
    ");
    $stmt->execute(['endpoint_hash' => $endpointHash]);
    $existing = $stmt->fetch(PDO::FETCH_ASSOC);

    if ($existing) {
        if (!$activate && ($existing['invalidated_at'] !== null || (int)$existing['user_id'] !== $userId)) {
            throw new DomainException('Dieses Gerät muss erneut ausdrücklich aktiviert werden.');
        }
        $subscriptionToken = (int)$existing['user_id'] === $userId
            ? (string)$existing['subscription_token'] : generateWebPushSubscriptionToken();
        $update = $pdo->prepare("
            UPDATE web_push_subscriptions
            SET user_id = :user_id,
                endpoint = :endpoint,
                p256dh = :p256dh,
                auth = :auth,
                subscription_token = :subscription_token,
                user_agent = :user_agent,
                invalidated_at = NULL,
                updated_at = NOW()
            WHERE id = :id
        ");
        $update->execute([
            'user_id' => $userId,
            'endpoint' => $endpoint,
            'p256dh' => $p256dh,
            'auth' => $auth,
            'subscription_token' => $subscriptionToken,
            'user_agent' => $userAgent,
            'id' => (int)$existing['id'],
        ]);
    } else {
        $subscriptionToken = generateWebPushSubscriptionToken();
        $insert = $pdo->prepare("
            INSERT INTO web_push_subscriptions (
                user_id,
                endpoint,
                endpoint_hash,
                p256dh,
                auth,
                subscription_token,
                user_agent
            ) VALUES (
                :user_id,
                :endpoint,
                :endpoint_hash,
                :p256dh,
                :auth,
                :subscription_token,
                :user_agent
            )
        ");
        $insert->execute([
            'user_id' => $userId,
            'endpoint' => $endpoint,
            'endpoint_hash' => $endpointHash,
            'p256dh' => $p256dh,
            'auth' => $auth,
            'subscription_token' => $subscriptionToken,
            'user_agent' => $userAgent,
        ]);
    }

    return [
        'subscription_token' => $subscriptionToken,
        'endpoint' => $endpoint,
    ];
}

function renewWebPushSubscription(PDO $pdo, array $previous, array $subscription, ?string $userAgent): array
{
    $endpoint = trim((string)($subscription['endpoint'] ?? ''));
    $p256dh = trim((string)($subscription['keys']['p256dh'] ?? ''));
    $auth = trim((string)($subscription['keys']['auth'] ?? ''));
    if ($endpoint === '' || $p256dh === '' || $auth === '') {
        throw new InvalidArgumentException('Ungültige Web-Push-Subscription.');
    }
    // Preserve the device ID and delivery token so revocation and queued messages
    // keep referring to this device when its browser endpoint changes.
    $pdo->prepare('UPDATE web_push_subscriptions SET endpoint = ?, endpoint_hash = ?, p256dh = ?, auth = ?,
        user_agent = ?, updated_at = NOW() WHERE id = ? AND user_id = ? AND invalidated_at IS NULL')
        ->execute([$endpoint, hash('sha256', $endpoint), $p256dh, $auth, $userAgent, $previous['id'], $previous['user_id']]);
    return ['endpoint' => $endpoint, 'subscription_token' => $previous['subscription_token']];
}

function invalidateWebPushSubscription(PDO $pdo, int $userId, ?string $endpoint = null, bool $allDevices = false): void
{
    ensurePushInfrastructureSchema($pdo);

    if ($endpoint && !$allDevices) {
        $stmt = $pdo->prepare("
            UPDATE web_push_subscriptions
            SET invalidated_at = NOW(), updated_at = NOW()
            WHERE user_id = :user_id
              AND endpoint_hash = :endpoint_hash
              AND invalidated_at IS NULL
        ");
        $stmt->execute([
            'user_id' => $userId,
            'endpoint_hash' => hash('sha256', $endpoint),
        ]);
        return;
    }

    if (!$allDevices) return;

    $stmt = $pdo->prepare("
        UPDATE web_push_subscriptions
        SET invalidated_at = NOW(), updated_at = NOW()
        WHERE user_id = :user_id
          AND invalidated_at IS NULL
    ");
    $stmt->execute(['user_id' => $userId]);
}

function fetchUserWebPushDevices(PDO $pdo, int $userId, ?string $endpoint = null): array
{
    ensurePushInfrastructureSchema($pdo);
    $stmt = $pdo->prepare("SELECT id, endpoint_hash, user_agent, created_at, updated_at, last_success_at, last_failure_at
        FROM web_push_subscriptions WHERE user_id = ? AND invalidated_at IS NULL ORDER BY updated_at DESC");
    $stmt->execute([$userId]);
    $hash = $endpoint ? hash('sha256', $endpoint) : null;
    return array_map(static function (array $device) use ($hash): array {
        $device['id'] = (int)$device['id'];
        $device['is_current'] = $hash !== null && hash_equals($device['endpoint_hash'], $hash);
        unset($device['endpoint_hash']);
        return $device;
    }, $stmt->fetchAll(PDO::FETCH_ASSOC));
}

function upsertMobilePushDevice(PDO $pdo, int $userId, string $platform, string $provider, string $deviceToken, ?string $appVersion = null): void
{
    ensurePushInfrastructureSchema($pdo);

    $deviceToken = trim($deviceToken);
    if ($deviceToken === '') {
        throw new InvalidArgumentException('Ungültiges Device-Token.');
    }

    $tokenHash = hash('sha256', $deviceToken);
    $stmt = $pdo->prepare("
        SELECT id
        FROM mobile_push_devices
        WHERE token_hash = :token_hash
        LIMIT 1
    ");
    $stmt->execute(['token_hash' => $tokenHash]);
    $existing = $stmt->fetch(PDO::FETCH_ASSOC);

    if ($existing) {
        $update = $pdo->prepare("
            UPDATE mobile_push_devices
            SET user_id = :user_id,
                platform = :platform,
                provider = :provider,
                device_token = :device_token,
                app_version = :app_version,
                invalidated_at = NULL,
                updated_at = NOW()
            WHERE id = :id
        ");
        $update->execute([
            'user_id' => $userId,
            'platform' => $platform,
            'provider' => $provider,
            'device_token' => $deviceToken,
            'app_version' => $appVersion,
            'id' => (int)$existing['id'],
        ]);
        return;
    }

    $insert = $pdo->prepare("
        INSERT INTO mobile_push_devices (
            user_id,
            platform,
            provider,
            device_token,
            token_hash,
            app_version
        ) VALUES (
            :user_id,
            :platform,
            :provider,
            :device_token,
            :token_hash,
            :app_version
        )
    ");
    $insert->execute([
        'user_id' => $userId,
        'platform' => $platform,
        'provider' => $provider,
        'device_token' => $deviceToken,
        'token_hash' => $tokenHash,
        'app_version' => $appVersion,
    ]);
}

function invalidateMobilePushDevice(PDO $pdo, int $userId, ?string $deviceToken = null): void
{
    ensurePushInfrastructureSchema($pdo);

    if ($deviceToken) {
        $stmt = $pdo->prepare("
            UPDATE mobile_push_devices
            SET invalidated_at = NOW(), updated_at = NOW()
            WHERE user_id = :user_id
              AND token_hash = :token_hash
              AND invalidated_at IS NULL
        ");
        $stmt->execute([
            'user_id' => $userId,
            'token_hash' => hash('sha256', $deviceToken),
        ]);
        return;
    }

    $stmt = $pdo->prepare("
        UPDATE mobile_push_devices
        SET invalidated_at = NOW(), updated_at = NOW()
        WHERE user_id = :user_id
          AND invalidated_at IS NULL
    ");
    $stmt->execute(['user_id' => $userId]);
}

function sendWebPushSignal(PDO $pdo, array $subscription, int $deliveryId): array
{
    $publicKey = pushEnv('ICEAPP_WEB_PUSH_VAPID_PUBLIC_KEY');
    $privateKeyPem = pushEnv('ICEAPP_WEB_PUSH_VAPID_PRIVATE_KEY_PEM');
    $subject = pushEnv('ICEAPP_WEB_PUSH_VAPID_SUBJECT', 'mailto:noreply@ice-app.de');

    if (!$publicKey || !$privateKeyPem) {
        markPushDeliveryFailed($pdo, $deliveryId, 'Web push skipped: missing VAPID public or private key.');
        return ['status' => -1, 'body' => 'Missing VAPID keys', 'headers' => []];
    }

    $audience = buildWebPushAudience((string)$subscription['endpoint']);
    if (!$audience) {
        markPushDeliveryFailed($pdo, $deliveryId, 'Web push skipped: invalid endpoint audience.');
        return ['status' => -1, 'body' => 'Invalid endpoint', 'headers' => []];
    }

    $jwt = buildVapidJwt($audience, $subject, $publicKey, $privateKeyPem);
    if (!$jwt) {
        markPushDeliveryFailed($pdo, $deliveryId, 'Web push skipped: VAPID JWT could not be built.');
        return ['status' => -1, 'body' => 'Invalid VAPID keys', 'headers' => []];
    }

    $response = pushHttpRequest(
        (string)$subscription['endpoint'],
        'POST',
        [
            'Authorization' => 'vapid t=' . $jwt . ', k=' . $publicKey,
            'TTL' => '60',
            'Urgency' => 'high',
            'Content-Length' => '0',
        ],
        ''
    );

    $status = (int)$response['status'];
    updatePushDeliveryProviderResult($pdo, $deliveryId, $status, (string)$response['body']);
    if ($status >= 200 && $status < 300) {
        $stmt = $pdo->prepare("UPDATE web_push_subscriptions SET last_success_at = NOW() WHERE id = :id");
        $stmt->execute(['id' => (int)$subscription['id']]);
        return $response;
    }

    $invalidate = in_array($status, [404, 410], true);
    $stmt = $pdo->prepare("
        UPDATE web_push_subscriptions
        SET last_failure_at = NOW(),
            invalidated_at = CASE WHEN :invalidate = 1 THEN NOW() ELSE invalidated_at END
        WHERE id = :id
    ");
    $stmt->execute([
        'invalidate' => $invalidate ? 1 : 0,
        'id' => (int)$subscription['id'],
    ]);

    markPushDeliveryFailed($pdo, $deliveryId, 'Web push provider returned HTTP ' . $status . '.', $status, (string)$response['body']);
    return $response;
}

function updatePushDeliveryProviderResult(PDO $pdo, int $deliveryId, int $statusCode, string $responseBody = ''): void
{
    $success = $statusCode >= 200 && $statusCode < 300;
    $stmt = $pdo->prepare("
        UPDATE push_notification_deliveries
        SET provider_status_code = :status_code,
            provider_response = :provider_response,
            signal_sent_at = NOW(),
            attempt_count = attempt_count + 1,
            last_error = CASE WHEN :success = 1 THEN NULL ELSE last_error END
        WHERE id = :id
    ");
    $stmt->execute([
        'status_code' => $statusCode > 0 ? $statusCode : null,
        'provider_response' => substr($responseBody, 0, 1000),
        'success' => $success ? 1 : 0,
        'id' => $deliveryId,
    ]);
}

function markPushDeliveryFailed(PDO $pdo, int $deliveryId, string $message, ?int $statusCode = null, ?string $responseBody = null): void
{
    $stmt = $pdo->prepare("
        UPDATE push_notification_deliveries
        SET status = 'failed',
            provider_status_code = COALESCE(:status_code, provider_status_code),
            provider_response = COALESCE(:provider_response, provider_response),
            failure_at = NOW(),
            last_error = :last_error
        WHERE id = :id
    ");
    $stmt->execute([
        'status_code' => $statusCode,
        'provider_response' => $responseBody !== null ? substr($responseBody, 0, 1000) : null,
        'last_error' => $message,
        'id' => $deliveryId,
    ]);
}

function recordPushDeliveryEvent(PDO $pdo, int $deliveryId, string $event, ?string $subscriptionToken = null, ?int $userId = null): bool
{
    ensurePushInfrastructureSchema($pdo);

    if (!in_array($event, ['shown', 'clicked'], true)) {
        return false;
    }

    $stmt = $pdo->prepare("
        SELECT id, user_id, channel, subscription_token
        FROM push_notification_deliveries
        WHERE id = :id
        LIMIT 1
    ");
    $stmt->execute(['id' => $deliveryId]);
    $delivery = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$delivery) {
        return false;
    }

    if ((string)$delivery['channel'] === 'web') {
        if (!$subscriptionToken || !hash_equals((string)$delivery['subscription_token'], $subscriptionToken)) {
            return false;
        }
    } else {
        if ($userId === null || (int)$delivery['user_id'] !== $userId) {
            return false;
        }
    }

    if ($event === 'shown') {
        $update = $pdo->prepare("
            UPDATE push_notification_deliveries
            SET shown_at = COALESCE(shown_at, NOW()),
                delivered_at = COALESCE(delivered_at, NOW()),
                status = CASE WHEN status = 'failed' THEN status ELSE 'delivered' END
            WHERE id = :id
        ");
    } else {
        $update = $pdo->prepare("
            UPDATE push_notification_deliveries
            SET clicked_at = COALESCE(clicked_at, NOW()),
                shown_at = COALESCE(shown_at, NOW()),
                delivered_at = COALESCE(delivered_at, NOW()),
                status = CASE WHEN status = 'failed' THEN status ELSE 'delivered' END
            WHERE id = :id
        ");
    }
    $update->execute(['id' => $deliveryId]);

    return true;
}

function buildWebPushAudience(string $endpoint): ?string
{
    $parts = parse_url($endpoint);
    if (empty($parts['scheme']) || empty($parts['host'])) {
        return null;
    }

    $audience = $parts['scheme'] . '://' . $parts['host'];
    if (!empty($parts['port'])) {
        $audience .= ':' . (int)$parts['port'];
    }

    return $audience;
}

function buildVapidJwt(string $audience, string $subject, string $publicKey, string $privateKeyPem): ?string
{
    $header = ['typ' => 'JWT', 'alg' => 'ES256'];
    $claims = [
        'aud' => $audience,
        'exp' => time() + 12 * 60 * 60,
        'sub' => $subject,
    ];

    $segments = [
        pushBase64UrlEncode(pushJsonEncode($header)),
        pushBase64UrlEncode(pushJsonEncode($claims)),
    ];
    $signingInput = implode('.', $segments);

    $privateKey = openssl_pkey_get_private($privateKeyPem);
    if (!$privateKey) {
        return null;
    }

    $signatureDer = '';
    $success = openssl_sign($signingInput, $signatureDer, $privateKey, OPENSSL_ALGO_SHA256);
    // openssl_free_key($privateKey); // Deprecated in PHP 8.0+
    if (!$success) {
        return null;
    }

    $joseSignature = ecdsaDerToJose($signatureDer, 64);
    if ($joseSignature === null) {
        return null;
    }

    $segments[] = pushBase64UrlEncode($joseSignature);

    return implode('.', $segments);
}

function ecdsaDerToJose(string $der, int $partLength): ?string
{
    $offset = 0;
    if (ord($der[$offset++]) !== 0x30) {
        return null;
    }

    $sequenceLength = ord($der[$offset++]);
    if ($sequenceLength & 0x80) {
        $numOctets = $sequenceLength & 0x7f;
        $sequenceLength = 0;
        for ($i = 0; $i < $numOctets; $i++) {
            $sequenceLength = ($sequenceLength << 8) | ord($der[$offset++]);
        }
    }

    if (ord($der[$offset++]) !== 0x02) {
        return null;
    }
    $rLength = ord($der[$offset++]);
    $r = substr($der, $offset, $rLength);
    $offset += $rLength;

    if (ord($der[$offset++]) !== 0x02) {
        return null;
    }
    $sLength = ord($der[$offset++]);
    $s = substr($der, $offset, $sLength);

    $r = ltrim($r, "\x00");
    $s = ltrim($s, "\x00");
    $r = str_pad($r, $partLength / 2, "\x00", STR_PAD_LEFT);
    $s = str_pad($s, $partLength / 2, "\x00", STR_PAD_LEFT);

    return $r . $s;
}

function pushFcmInvalidatesToken(array $responseBody): bool
{
    foreach (($responseBody['error']['details'] ?? []) as $detail) {
        if (($detail['@type'] ?? '') === 'type.googleapis.com/google.firebase.fcm.v1.FcmError'
            && ($detail['errorCode'] ?? '') === 'UNREGISTERED') return true;
    }
    return ($responseBody['error']['status'] ?? '') === 'UNREGISTERED';
}

function sendAndroidPushDelivery(PDO $pdo, array $device, array $payload, int $deliveryId): array
{
    $projectId = pushEnv('ICEAPP_FCM_PROJECT_ID');
    $email = pushEnv('ICEAPP_FCM_SERVICE_ACCOUNT_EMAIL');
    $key = pushEnv('ICEAPP_FCM_PRIVATE_KEY_PEM');
    $token = ($projectId && $email && $key) ? fetchGoogleAccessToken($email, $key) : null;
    if (!$token) {
        markPushDeliveryFailed($pdo, $deliveryId, 'FCM configuration or OAuth unavailable.');
        return ['status' => ($projectId && $email && $key) ? 503 : -1, 'body' => 'FCM configuration or OAuth unavailable', 'headers' => []];
    }
    $body = ['message' => ['token' => (string)$device['device_token'],
        'notification' => ['title' => (string)($payload['title'] ?? 'Ice App'), 'body' => (string)($payload['body'] ?? '')],
        'data' => flattenPushPayloadForFcm($payload),
        'android' => ['priority' => 'HIGH', 'notification' => ['channel_id' => 'ice_app_notifications', 'click_action' => 'FCM_PLUGIN_ACTIVITY']]]];
    if (!empty($payload['icon']) && ($payload['type'] ?? '') !== 'systemmeldung') {
        $body['message']['notification']['image'] = $payload['icon'];
    }
    $encoded = pushJsonEncode($body);
    if (strlen($encoded) > 4096) {
        markPushDeliveryFailed($pdo, $deliveryId, 'FCM payload exceeds 4096 bytes.');
        return ['status' => -1, 'body' => 'FCM payload too large', 'headers' => []];
    }
    $response = pushHttpRequest('https://fcm.googleapis.com/v1/projects/' . rawurlencode($projectId) . '/messages:send',
        'POST', ['Authorization' => 'Bearer ' . $token, 'Content-Type' => 'application/json; charset=utf-8'], $encoded);
    $status = (int)$response['status'];
    updatePushDeliveryProviderResult($pdo, $deliveryId, $status, (string)$response['body']);
    if ($status >= 200 && $status < 300) {
        $pdo->prepare('UPDATE mobile_push_devices SET last_success_at=NOW(),last_failure_at=NULL WHERE id=?')->execute([(int)$device['id']]);
        $pdo->prepare("UPDATE push_notification_deliveries SET status='delivered',delivered_at=NOW() WHERE id=?")->execute([$deliveryId]);
    } else {
        $decoded = json_decode((string)$response['body'], true) ?: [];
        $pdo->prepare('UPDATE mobile_push_devices SET last_failure_at=NOW(),invalidated_at=CASE WHEN ?=1 THEN NOW() ELSE invalidated_at END WHERE id=?')
            ->execute([(int)pushFcmInvalidatesToken($decoded), (int)$device['id']]);
        markPushDeliveryFailed($pdo, $deliveryId, (string)($decoded['error']['message'] ?? 'FCM transport failed'), $status, (string)$response['body']);
    }
    return $response;
}

function sendAndroidPush(PDO $pdo, int $userId, array $notificationRecord, array $payload): void
{
    $stmt = $pdo->prepare("SELECT id,device_token FROM mobile_push_devices WHERE user_id=? AND platform='android' AND provider='fcm' AND invalidated_at IS NULL");
    $stmt->execute([$userId]);
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $device) {
        $deliveryId = queueAndroidPushDelivery($pdo, $notificationRecord, $device, $payload);
        $deliveryPayload = updatePushDeliveryPayload($pdo, $deliveryId, $payload, 'android');
        sendAndroidPushDelivery($pdo, $device, $deliveryPayload, $deliveryId);
    }
}

function flattenPushPayloadForFcm(array $payload): array
{
    $result = [];
    foreach ($payload as $key => $value) {
        if (is_array($value)) {
            $result[$key] = pushJsonEncode($value);
        } elseif ($value === null) {
            $result[$key] = '';
        } else {
            $result[$key] = (string)$value;
        }
    }

    return $result;
}

function fetchGoogleAccessToken(string $clientEmail, string $privateKeyPem): ?string
{
    $now = time();
    $header = ['alg' => 'RS256', 'typ' => 'JWT'];
    $claims = [
        'iss' => $clientEmail,
        'scope' => 'https://www.googleapis.com/auth/firebase.messaging',
        'aud' => 'https://oauth2.googleapis.com/token',
        'iat' => $now,
        'exp' => $now + 3600,
    ];

    $segments = [
        pushBase64UrlEncode(pushJsonEncode($header)),
        pushBase64UrlEncode(pushJsonEncode($claims)),
    ];
    $signingInput = implode('.', $segments);

    $privateKey = openssl_pkey_get_private($privateKeyPem);
    if (!$privateKey) {
        return null;
    }

    $signature = '';
    $success = openssl_sign($signingInput, $signature, $privateKey, OPENSSL_ALGO_SHA256);
    // openssl_free_key($privateKey); // Deprecated in PHP 8.0+
    if (!$success) {
        return null;
    }

    $jwt = $signingInput . '.' . pushBase64UrlEncode($signature);
    $response = pushHttpRequest(
        'https://oauth2.googleapis.com/token',
        'POST',
        [
            'Content-Type' => 'application/x-www-form-urlencoded',
        ],
        http_build_query([
            'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            'assertion' => $jwt,
        ])
    );

    if ((int)$response['status'] < 200 || (int)$response['status'] >= 300) {
        return null;
    }

    $decoded = json_decode((string)$response['body'], true);
    return is_array($decoded) ? ($decoded['access_token'] ?? null) : null;
}
