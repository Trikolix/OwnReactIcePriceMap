<?php

function getBerlinTimezone(): DateTimeZone
{
    static $tz = null;
    if ($tz instanceof DateTimeZone) {
        return $tz;
    }
    $tz = new DateTimeZone('Europe/Berlin');
    return $tz;
}

function isWithinFriendlyPushWindow(
    DateTimeImmutable $now,
    int $startHour = 15,
    int $endHour = 19,
    int $endMinute = 30
): bool {
    $local = $now->setTimezone(getBerlinTimezone());
    $minutes = ((int)$local->format('G') * 60) + (int)$local->format('i');
    $startMinutes = $startHour * 60;
    $endMinutes = ($endHour * 60) + $endMinute;

    return $minutes >= $startMinutes && $minutes <= $endMinutes;
}

function isChristmasPromoWindow(DateTimeImmutable $now): bool
{
    $local = $now->setTimezone(getBerlinTimezone());
    $start = new DateTimeImmutable('2026-12-01 00:00:00', getBerlinTimezone());
    $end = new DateTimeImmutable('2027-01-06 23:59:59', getBerlinTimezone());

    return $local >= $start && $local <= $end;
}

function determinePhotoChallengeRoundKey(
    array $challenge,
    array $activeGroups,
    array $openKoMatches
): ?string {
    $status = (string)($challenge['status'] ?? '');

    if ($status === 'group_running') {
        $groupIds = [];
        foreach ($activeGroups as $group) {
            $gid = (int)(is_array($group) ? ($group['id'] ?? $group['group_id'] ?? 0) : $group);
            if ($gid > 0) {
                $groupIds[] = $gid;
            }
        }
        $groupIds = array_values(array_unique($groupIds));
        sort($groupIds);
        if (empty($groupIds)) {
            return null;
        }
        return 'group_wave_' . implode('_', $groupIds);
    }

    if ($status === 'ko_running') {
        $mainRounds = [];
        $allRounds = [];
        foreach ($openKoMatches as $match) {
            $round = (int)(is_array($match) ? ($match['round'] ?? 0) : $match);
            if ($round <= 0) {
                continue;
            }
            $allRounds[] = $round;
            $bracket = is_array($match) ? (string)($match['bracket_type'] ?? 'main') : 'main';
            if ($bracket === 'main' || $bracket === '') {
                $mainRounds[] = $round;
            }
        }
        $rounds = !empty($mainRounds) ? $mainRounds : $allRounds;
        if (empty($rounds)) {
            return null;
        }
        return 'ko_round_' . max($rounds);
    }

    return null;
}

function buildPhotoChallengePushMessage(
    string $title,
    string $status,
    int $remainingVotes,
    DateTimeImmutable $now
): string {
    $votesWord = $remainingVotes === 1 ? 'Stimme' : 'Stimmen';

    if (isChristmasPromoWindow($now)) {
        if ($status === 'ko_running') {
            return "Neue K.-o.-Runde bei '{$title}'! Du hast noch {$remainingVotes} offene {$votesWord} – hol dir fürs Abstimmen einen Bonus-Tipp vom Weihnachtswichtel.";
        }
        return "Neue Duelle in der Foto-Challenge '{$title}'! Stimme ab ({$remainingVotes} offen) und sichere dir einen neuen Wichtel-Tipp nach Lappland.";
    }

    return "Neue Runde in der Foto-Challenge '{$title}'! Du hast noch {$remainingVotes} offene {$votesWord}.";
}

function shouldSendRecurringPushToUser(array $state, int $cooldownHours = 120): bool
{
    if (empty($state['opt_in'])) {
        return false;
    }
    if (!empty($state['already_sent'])) {
        return false;
    }
    if (array_key_exists('remaining_votes', $state) && (int)$state['remaining_votes'] <= 0) {
        return false;
    }

    $hoursSinceLastPush = $state['hours_since_last_push'] ?? null;
    if ($hoursSinceLastPush !== null && (float)$hoursSinceLastPush < $cooldownHours) {
        return false;
    }

    return true;
}

function hasRecentCampaignOrChallengePush(PDO $pdo, int $userId, int $cooldownHours = 120): bool
{
    $hours = max(1, $cooldownHours);
    $stmt = $pdo->prepare("
        SELECT 1
        FROM benachrichtigungen
        WHERE empfaenger_id = :user_id
          AND typ IN ('photo_challenge', 'engagement', 'systemmeldung')
          AND erstellt_am >= DATE_SUB(NOW(), INTERVAL {$hours} HOUR)
        LIMIT 1
    ");
    $stmt->execute(['user_id' => $userId]);
    return (bool)$stmt->fetchColumn();
}

function hasPhotoChallengeRoundNotification(PDO $pdo, int $userId, int $challengeId, string $roundKey): bool
{
    $stmt = $pdo->prepare("
        SELECT zusatzdaten
        FROM benachrichtigungen
        WHERE empfaenger_id = :user_id
          AND typ = 'photo_challenge'
          AND referenz_id = :challenge_id
    ");
    $stmt->execute([
        'user_id' => $userId,
        'challenge_id' => $challengeId,
    ]);

    foreach ($stmt->fetchAll(PDO::FETCH_COLUMN) as $rawJson) {
        $data = json_decode((string)$rawJson, true);
        if (is_array($data) && ($data['round_key'] ?? null) === $roundKey) {
            return true;
        }
    }

    return false;
}

function resolveChristmasCampaignMilestone(string $today): ?string
{
    if ($today >= '2026-12-09' && $today <= '2026-12-11') {
        return 'story_launch';
    }
    if ($today >= '2026-12-16' && $today <= '2026-12-20') {
        return 'mid_advent';
    }
    if ($today >= '2026-12-22' && $today <= '2026-12-23') {
        return 'story_finale';
    }
    if ($today === '2026-12-24') {
        return 'present';
    }

    return null;
}

function hasChristmasMilestoneNotification(PDO $pdo, int $userId, string $milestone): bool
{
    $stmt = $pdo->prepare("
        SELECT zusatzdaten
        FROM benachrichtigungen
        WHERE empfaenger_id = :user_id
          AND typ = 'engagement'
    ");
    $stmt->execute(['user_id' => $userId]);

    foreach ($stmt->fetchAll(PDO::FETCH_COLUMN) as $rawJson) {
        $data = json_decode((string)$rawJson, true);
        if (
            is_array($data)
            && ($data['campaign'] ?? null) === 'christmas_2026'
            && ($data['milestone'] ?? null) === $milestone
        ) {
            return true;
        }
    }

    return false;
}
