<?php
/**
 * cron_notify_photo_challenge.php
 *
 * Smart round-based push notifications for active photo challenges.
 * Only notifies users with remaining open votes in the active group wave or KO round,
 * enforces a 120h (5 day) cooldown across campaign/challenge pushes, and sends push + in-app only.
 *
 * CLI flags:
 *   --dry-run       Print eligible recipients without creating notifications
 *   --force-window  Ignore the 15:00-19:30 Europe/Berlin friendly send window
 */

if (PHP_SAPI !== 'cli') {
    die("This script can only be run from the command line.");
}

require_once __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/../lib/notification_dispatcher.php';
require_once __DIR__ . '/../lib/user_notification_settings.php';
require_once __DIR__ . '/../lib/christmas_push_notifications.php';

ensureUserNotificationSettingsSchema($pdo);

$options = getopt('', ['dry-run', 'force-window']);
$dryRun = array_key_exists('dry-run', $options);
$forceWindow = array_key_exists('force-window', $options);
$now = new DateTimeImmutable('now', getBerlinTimezone());

if (!$forceWindow && !isWithinFriendlyPushWindow($now, 15, 19, 30)) {
    echo "Außerhalb des Sendezeitfensters (15:00–19:30 Uhr Europe/Berlin). Beende ohne Versand.\n";
    exit(0);
}

try {
    $stmtChallenges = $pdo->query("
        SELECT id, title, status
        FROM photo_challenges
        WHERE status IN ('group_running', 'ko_running')
        ORDER BY id DESC
    ");
    $activeChallenges = $stmtChallenges ? $stmtChallenges->fetchAll(PDO::FETCH_ASSOC) : [];

    if (empty($activeChallenges)) {
        echo "Keine aktiven Foto-Challenges in Gruppen- oder K.-o.-Phase gefunden.\n";
        exit(0);
    }

    $stmtUsers = $pdo->query("
        SELECT n.id
        FROM nutzer n
        LEFT JOIN user_notification_settings s ON n.id = s.user_id
        WHERE (s.notify_photo_challenge_push = 1 OR s.id IS NULL)
          AND (
              s.push_enabled_web = 1
              OR s.push_enabled_android = 1
              OR n.last_active_at >= DATE_SUB(NOW(), INTERVAL 60 DAY)
          )
    ");
    $users = $stmtUsers ? array_map('intval', $stmtUsers->fetchAll(PDO::FETCH_COLUMN)) : [];

    if (empty($users)) {
        echo "Keine passenden Nutzer für Foto-Challenge-Benachrichtigungen gefunden.\n";
        exit(0);
    }

    $notificationsSent = 0;

    foreach ($activeChallenges as $challenge) {
        $challengeId = (int)$challenge['id'];
        $title = (string)$challenge['title'];
        $status = (string)$challenge['status'];

        $activeGroups = [];
        $openKoMatches = [];
        $openMatchIds = [];

        if ($status === 'group_running') {
            $stmtGroups = $pdo->prepare("
                SELECT DISTINCT g.id
                FROM photo_challenge_groups g
                JOIN photo_challenge_matches m ON m.group_id = g.id
                WHERE g.challenge_id = :challenge_id
                  AND m.phase = 'group'
                  AND m.status = 'open'
                  AND (g.start_at IS NULL OR g.start_at <= NOW())
                  AND (g.end_at IS NULL OR g.end_at >= NOW())
            ");
            $stmtGroups->execute(['challenge_id' => $challengeId]);
            $activeGroups = $stmtGroups->fetchAll(PDO::FETCH_ASSOC) ?: [];

            $stmtMatches = $pdo->prepare("
                SELECT m.id
                FROM photo_challenge_matches m
                LEFT JOIN photo_challenge_groups g ON g.id = m.group_id
                WHERE m.challenge_id = :challenge_id
                  AND m.phase = 'group'
                  AND m.status = 'open'
                  AND (g.start_at IS NULL OR g.start_at <= NOW())
                  AND (g.end_at IS NULL OR g.end_at >= NOW())
            ");
            $stmtMatches->execute(['challenge_id' => $challengeId]);
            $openMatchIds = array_map('intval', $stmtMatches->fetchAll(PDO::FETCH_COLUMN));
        } elseif ($status === 'ko_running') {
            $stmtKo = $pdo->prepare("
                SELECT id, round, bracket_type
                FROM photo_challenge_matches
                WHERE challenge_id = :challenge_id
                  AND phase = 'ko'
                  AND status = 'open'
            ");
            $stmtKo->execute(['challenge_id' => $challengeId]);
            $openKoMatches = $stmtKo->fetchAll(PDO::FETCH_ASSOC) ?: [];
            $openMatchIds = array_map(static fn(array $m): int => (int)$m['id'], $openKoMatches);
        }

        $roundKey = determinePhotoChallengeRoundKey($challenge, $activeGroups, $openKoMatches);
        $openTotal = count($openMatchIds);
        if (!$roundKey || $openTotal === 0) {
            continue;
        }

        $placeholders = implode(',', array_fill(0, $openTotal, '?'));
        $stmtVotesByUser = $pdo->prepare("
            SELECT nutzer_id, COUNT(DISTINCT match_id) AS cast_count
            FROM photo_challenge_votes
            WHERE match_id IN ({$placeholders})
            GROUP BY nutzer_id
        ");
        $stmtVotesByUser->execute($openMatchIds);
        $castByUser = [];
        foreach ($stmtVotesByUser->fetchAll(PDO::FETCH_ASSOC) as $voteRow) {
            $castByUser[(int)$voteRow['nutzer_id']] = (int)$voteRow['cast_count'];
        }

        foreach ($users as $userId) {
            $castCount = $castByUser[$userId] ?? 0;
            $remainingVotes = max(0, $openTotal - $castCount);

            if ($remainingVotes <= 0) {
                continue;
            }
            if (hasPhotoChallengeRoundNotification($pdo, $userId, $challengeId, $roundKey)) {
                continue;
            }
            if (hasRecentCampaignOrChallengePush($pdo, $userId, 120)) {
                continue;
            }

            $text = buildPhotoChallengePushMessage($title, $status, $remainingVotes, $now);

            if ($dryRun) {
                echo "[DRY-RUN] Challenge #{$challengeId} ({$roundKey}) -> User #{$userId} ({$remainingVotes} offen): {$text}\n";
                $notificationsSent++;
                continue;
            }

            createNotification(
                $pdo,
                $userId,
                'photo_challenge',
                $challengeId,
                $text,
                [
                    'round_key' => $roundKey,
                    'remaining_votes' => $remainingVotes,
                    'deeplink' => '/photo-challenge/' . $challengeId,
                ],
                []
            );
            $notificationsSent++;
        }
    }

    echo ($dryRun ? "[DRY-RUN] " : "") . "Foto-Challenge Push-Benachrichtigungen gesendet: $notificationsSent\n";
} catch (Throwable $e) {
    echo "Fehler beim Ausführen des Cronjobs: " . $e->getMessage() . "\n";
    exit(1);
}
