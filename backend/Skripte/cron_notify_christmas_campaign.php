<?php
/**
 * cron_notify_christmas_campaign.php
 *
 * Sends gentle push/in-app impulses for the Christmas 2026 campaign:
 *   - story_launch (2026-12-09 .. 2026-12-11, 15:00-19:30)
 *   - mid_advent   (2026-12-16 .. 2026-12-20, 15:00-19:30)
 *   - story_finale (2026-12-22 .. 2026-12-23, 15:00-19:30)
 *   - present      (2026-12-24, 10:00-18:30)
 *
 * CLI flags:
 *   --milestone=auto|story_launch|mid_advent|story_finale|present|kickoff
 *   --dry-run
 *   --force-window
 */

if (PHP_SAPI !== 'cli') {
    die("This script can only be run from the command line.");
}

require_once __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/../lib/notification_dispatcher.php';
require_once __DIR__ . '/../lib/user_notification_settings.php';
require_once __DIR__ . '/../lib/christmas_campaign.php';
require_once __DIR__ . '/../lib/christmas_push_notifications.php';

ensureUserNotificationSettingsSchema($pdo);
ensureChristmasCampaignTables($pdo);
ensureTableColumn($pdo, 'nutzer', 'last_engagement_notification_at', 'TIMESTAMP NULL DEFAULT NULL');

$options = getopt('', ['milestone::', 'dry-run', 'force-window']);
$requestedMilestone = (string)($options['milestone'] ?? 'auto');
$dryRun = array_key_exists('dry-run', $options);
$forceWindow = array_key_exists('force-window', $options);
$now = new DateTimeImmutable('now', getBerlinTimezone());
$today = $now->format('Y-m-d');

$milestone = $requestedMilestone;
if ($milestone === 'auto') {
    $resolved = resolveChristmasCampaignMilestone($today);
    if ($resolved === null) {
        echo "Heute ({$today}) ist kein Weihnachts-Push-Meilenstein aktiv.\n";
        exit(0);
    }
    $milestone = $resolved;
}

$validMilestones = ['story_launch', 'kickoff', 'mid_advent', 'story_finale', 'present'];
if (!in_array($milestone, $validMilestones, true)) {
    echo "Ungültiger Meilenstein: {$milestone}\n";
    exit(1);
}

$windowOk = $milestone === 'present'
    ? isWithinFriendlyPushWindow($now, 10, 18, 30)
    : isWithinFriendlyPushWindow($now, 15, 19, 30);

if (!$forceWindow && !$windowOk) {
    echo "Außerhalb des Sendezeitfensters für Meilenstein '{$milestone}'. Beende ohne Versand.\n";
    exit(0);
}

try {
    $stmtUsers = $pdo->query("
        SELECT n.id,
               n.last_active_at,
               cep.hop_count,
               cep.completed_at,
               cep.story_stage,
               cep.finale_completed_at
        FROM nutzer n
        JOIN user_notification_settings s ON n.id = s.user_id
        LEFT JOIN christmas_elf_progress cep ON cep.user_id = n.id
        WHERE s.notify_news_push = 1
          AND (
              s.push_enabled_web = 1
              OR s.push_enabled_android = 1
              OR n.last_active_at >= DATE_SUB(NOW(), INTERVAL 60 DAY)
          )
    ");
    $candidates = $stmtUsers ? $stmtUsers->fetchAll(PDO::FETCH_ASSOC) : [];

    if (empty($candidates)) {
        echo "Keine passenden Nutzer für Weihnachts-Push '{$milestone}' gefunden.\n";
        exit(0);
    }

    $stmtUpdateEngagement = $pdo->prepare("UPDATE nutzer SET last_engagement_notification_at = NOW() WHERE id = :id");
    $stmtHasPresent = $pdo->prepare("SELECT 1 FROM user_awards WHERE user_id = :user_id AND award_id = 53 AND level IN (5, 6) LIMIT 1");

    $sent = 0;

    foreach ($candidates as $candidate) {
        $userId = (int)$candidate['id'];
        $completed = !empty($candidate['completed_at']);
        $storyStage = (int)($candidate['story_stage'] ?? 0);
        $finaleCompleted = !empty($candidate['finale_completed_at']) || $storyStage >= 6;
        $hopCount = (int)($candidate['hop_count'] ?? 0);

        $milestoneKey = $milestone === 'present' ? 'present_2026' : $milestone;
        if (hasChristmasMilestoneNotification($pdo, $userId, $milestoneKey)) {
            continue;
        }

        if ($milestone === 'story_launch') {
            if ($finaleCompleted || hasRecentCampaignOrChallengePush($pdo, $userId, 48)) {
                continue;
            }
            $text = "Alarm am Polarkreis! Die Weihnachts-Eismaschine ist eingefroren – ein neues 6-Etappen-Rätsel wartet! Der Wichtel schaut jetzt auch am Bildschirmrand vorbei.";
        } elseif ($milestone === 'kickoff') {
            if ($completed || hasRecentCampaignOrChallengePush($pdo, $userId, 72)) {
                continue;
            }
            $text = "Ho, ho, Eis! Die Weihnachts-Wichteljagd nach Lappland ist gestartet – sammle Hinweise auf der Karte und tausche Foto-Challenge-Stimmen gegen Bonus-Tipps.";
        } elseif ($milestone === 'mid_advent') {
            if ($finaleCompleted) {
                continue;
            }
            $recentlyActive = !empty($candidate['last_active_at'])
                && strtotime((string)$candidate['last_active_at']) >= strtotime('-21 days');
            if ($hopCount < 1 && $storyStage < 1 && !$recentlyActive) {
                continue;
            }
            if (hasRecentCampaignOrChallengePush($pdo, $userId, 120)) {
                continue;
            }
            $text = "Neue Etappen im Weihnachts-Eisrätsel sind offen! Hol dir die fehlenden Geheimzutaten – alle bisherigen Rätsel kannst du direkt nahtlos aufholen.";
        } elseif ($milestone === 'story_finale') {
            if ($finaleCompleted || hasRecentCampaignOrChallengePush($pdo, $userId, 72)) {
                continue;
            }
            $text = "Finale am Polarkreis! Alle 6 Rätsel-Etappen sind jetzt offen – starte die Weihnachts-Eismaschine in Lappland und sichere dir den Sonder-Award!";
        } else {
            $stmtHasPresent->execute(['user_id' => $userId]);
            if ($stmtHasPresent->fetchColumn()) {
                continue;
            }
            if (hasRecentCampaignOrChallengePush($pdo, $userId, 72)) {
                continue;
            }
            $text = "Frohe Weihnachten! Dein Weihnachtsgeschenk-Award wartet in der Ice-App – und mit einem echten Feiertags-Eis schaltest du das Sonder-Upgrade frei.";
        }

        if ($dryRun) {
            echo "[DRY-RUN] Christmas ({$milestoneKey}) -> User #{$userId}: {$text}\n";
            $sent++;
            continue;
        }

        createNotification(
            $pdo,
            $userId,
            'engagement',
            202612,
            $text,
            [
                'campaign' => 'christmas_2026',
                'milestone' => $milestoneKey,
                'deeplink' => '/aktionen?campaign=christmas_2026',
            ],
            []
        );
        $stmtUpdateEngagement->execute(['id' => $userId]);
        $sent++;
    }

    echo ($dryRun ? "[DRY-RUN] " : "") . "Weihnachtsaktion Push-Benachrichtigungen ({$milestone}) gesendet: {$sent}\n";
} catch (Throwable $e) {
    echo "Fehler beim Ausführen des Weihnachts-Cronjobs: " . $e->getMessage() . "\n";
    exit(1);
}
