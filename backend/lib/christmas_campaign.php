<?php

require_once __DIR__ . '/seasonal_campaigns.php';
require_once __DIR__ . '/christmas_quiz.php';
require_once __DIR__ . '/christmas_story.php';

function ensureChristmasCampaignTables(PDO $pdo): void
{
    if (isset($GLOBALS['__christmas_campaign_schema_initialized'])) {
        return;
    }
    $GLOBALS['__christmas_campaign_schema_initialized'] = true;

    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS christmas_elf_progress (
            user_id INT NOT NULL PRIMARY KEY,
            path_json LONGTEXT DEFAULT NULL,
            current_location_json LONGTEXT DEFAULT NULL,
            current_index INT NOT NULL DEFAULT 0,
            hop_count INT NOT NULL DEFAULT 0,
            workshop_hint_claims INT NOT NULL DEFAULT 0,
            daily_hint_claims INT NOT NULL DEFAULT 0,
            photo_vote_hint_claims INT NOT NULL DEFAULT 0,
            quiz_correct_count INT NOT NULL DEFAULT 0,
            asked_quiz_ids_json LONGTEXT DEFAULT NULL,
            last_hint_claimed_on DATE DEFAULT NULL,
            last_hint_json LONGTEXT DEFAULT NULL,
            collected_hints_json LONGTEXT DEFAULT NULL,
            completed_at DATETIME DEFAULT NULL,
            story_stage INT NOT NULL DEFAULT 0,
            story_state_json LONGTEXT DEFAULT NULL,
            finale_completed_at DATETIME DEFAULT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            CONSTRAINT fk_christmas_elf_progress_user FOREIGN KEY (user_id) REFERENCES nutzer(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );

    ensureTableColumn($pdo, 'christmas_elf_progress', 'current_location_json', 'LONGTEXT DEFAULT NULL');
    ensureTableColumn($pdo, 'christmas_elf_progress', 'hop_count', 'INT NOT NULL DEFAULT 0');
    ensureTableColumn($pdo, 'christmas_elf_progress', 'workshop_hint_claims', 'INT NOT NULL DEFAULT 0');
    ensureTableColumn($pdo, 'christmas_elf_progress', 'daily_hint_claims', 'INT NOT NULL DEFAULT 0');
    ensureTableColumn($pdo, 'christmas_elf_progress', 'photo_vote_hint_claims', 'INT NOT NULL DEFAULT 0');
    ensureTableColumn($pdo, 'christmas_elf_progress', 'quiz_correct_count', 'INT NOT NULL DEFAULT 0');
    ensureTableColumn($pdo, 'christmas_elf_progress', 'asked_quiz_ids_json', 'LONGTEXT DEFAULT NULL');
    ensureTableColumn($pdo, 'christmas_elf_progress', 'last_hint_claimed_on', 'DATE DEFAULT NULL');
    ensureTableColumn($pdo, 'christmas_elf_progress', 'last_hint_json', 'LONGTEXT DEFAULT NULL');
    ensureTableColumn($pdo, 'christmas_elf_progress', 'collected_hints_json', 'LONGTEXT DEFAULT NULL');
    ensureTableColumn($pdo, 'christmas_elf_progress', 'completed_at', 'DATETIME DEFAULT NULL');
    ensureTableColumn($pdo, 'christmas_elf_progress', 'story_stage', 'INT NOT NULL DEFAULT 0');
    ensureTableColumn($pdo, 'christmas_elf_progress', 'story_state_json', 'LONGTEXT DEFAULT NULL');
    ensureTableColumn($pdo, 'christmas_elf_progress', 'finale_completed_at', 'DATETIME DEFAULT NULL');
}

function getChristmasProgressRow(PDO $pdo, int $userId): ?array
{
    $stmt = $pdo->prepare("SELECT * FROM christmas_elf_progress WHERE user_id = :user_id LIMIT 1");
    $stmt->execute(['user_id' => $userId]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);

    return $row ?: null;
}

function createChristmasProgressRow(PDO $pdo, int $userId): array
{
    $stmt = $pdo->prepare(
        "INSERT INTO christmas_elf_progress (user_id, current_index, hop_count)
         VALUES (:user_id, 0, 0)
         ON DUPLICATE KEY UPDATE user_id = VALUES(user_id)"
    );
    $stmt->execute(['user_id' => $userId]);

    return getChristmasProgressRow($pdo, $userId) ?? [
        'user_id' => $userId,
        'path_json' => null,
        'current_location_json' => null,
        'current_index' => 0,
        'hop_count' => 0,
        'workshop_hint_claims' => 0,
        'daily_hint_claims' => 0,
        'photo_vote_hint_claims' => 0,
        'quiz_correct_count' => 0,
        'asked_quiz_ids_json' => null,
        'last_hint_claimed_on' => null,
        'last_hint_json' => null,
        'collected_hints_json' => null,
        'completed_at' => null,
        'story_stage' => 0,
        'story_state_json' => null,
        'finale_completed_at' => null,
    ];
}

function chooseChristmasDirectionKey(): string
{
    $weightedDirections = [
        'north', 'north', 'north',
        'northeast', 'northeast', 'northeast',
        'east', 'east',
        'west', 'west',
        'northwest',
        'south',
        'southeast',
        'southwest',
    ];

    return $weightedDirections[array_rand($weightedDirections)];
}

function chooseNextChristmasElfLocation(
    array $currentTarget,
    array $visibleShops,
    array $nearbyShops,
    array $fallbackShops,
    array $history
): ?array {
    $recentIds = [];
    foreach (array_slice($history, -4) as $entry) {
        if (isset($entry['shop_id'])) {
            $recentIds[] = (int)$entry['shop_id'];
        }
    }
    $recentIds[] = (int)$currentTarget['shop_id'];
    $directionKey = chooseChristmasDirectionKey();

    $directionalNearby = filterDirectionalCandidates($nearbyShops, $currentTarget, $directionKey, $recentIds);
    $directionalVisible = filterDirectionalCandidates($visibleShops, $currentTarget, $directionKey, $recentIds);
    $directionalFallback = filterDirectionalCandidates($fallbackShops, $currentTarget, $directionKey, $recentIds);
    $nearbyPool = filterPoolWithoutIds($nearbyShops, $recentIds);
    $visiblePool = filterPoolWithoutIds($visibleShops, $recentIds);
    $fallbackPool = filterPoolWithoutIds($fallbackShops, $recentIds);

    $candidatePools = [
        filterDistantCandidates($directionalFallback, $currentTarget, 18),
        filterDistantCandidates($directionalNearby, $currentTarget, 10),
        filterDistantCandidates($directionalVisible, $currentTarget, 8),
        $directionalFallback,
        $directionalNearby,
        $directionalVisible,
        filterDistantCandidates($fallbackPool, $currentTarget, 24),
        filterDistantCandidates($nearbyPool, $currentTarget, 12),
        $fallbackPool,
        $nearbyPool,
        $visiblePool,
    ];

    $nextTarget = null;
    foreach ($candidatePools as $pool) {
        if ($pool) {
            $nextTarget = randomPoolEntry($pool);
            break;
        }
    }

    if (!$nextTarget) {
        return null;
    }

    return [
        'target' => $nextTarget,
        'direction' => describeDirectionFromTo($currentTarget, $nextTarget),
    ];
}

function getChristmasCollectedHintCountFromRow(array $row): int
{
    return max(0, (int)($row['workshop_hint_claims'] ?? 0))
        + max(0, (int)($row['daily_hint_claims'] ?? 0))
        + max(0, (int)($row['photo_vote_hint_claims'] ?? 0));
}

function buildChristmasDirectionHint(array $direction, ?string $seedKey = null): array
{
    $pool = [
        'Klingeling! Der Weihnachtswichtel hat seine Zipfelmütze gepackt und flitzt weiter %s.',
        'Knapp verpasst! Zwischen Zimtduft und Schneegestöber huscht die Spur %s davon.',
        'Ein leises Glöckchen, ein freches Kichern – der Wichtel ist weiter %s gezogen.',
        'Zu langsam für die Wichtelstiefel! Die verschneite Eisspur führt jetzt %s.',
        'Du warst ganz nah dran. Der nächste Schlitten-Sprung geht %s.',
    ];

    $template = pickHintFromPool($pool, $seedKey ? $seedKey . '|xmas-direction-text' : null);

    return [
        'tone' => 'direction',
        'text' => sprintf($template, $direction['phrase']),
        'strength' => 'direction',
    ];
}

function getChristmasWorkshopHintPools(): array
{
    return [
        'soft' => [
            'Dieses Jahr steht die Eis-Werkstatt nicht auf Spitzbergen – sie ist zurück aufs tief verschneite Festland gezogen.',
            'Wichtel munkeln, dass vor der neuen Eis-Werkstatt Rentiere parken und Polarlichter über Tannenwäldern tanzen.',
            'Die Werkstatt liegt weit im Norden, wo tausende zugefrorene Seen unter dickem Schnee schlummern.',
            'Für perfekte Winterkugeln sucht der Weihnachtsmann trockene Kälte, Holzsaunen und viel nordische Ruhe.',
            'Wenn du auf der Karte im ewigen Eis von 2025 schaust, bist du etwas zu weit nordwestlich – Kurs Südost aufs Festland.',
        ],
        'medium' => [
            'Über die Ostsee weit nach Nordosten: Die neue Eis-Werkstatt liegt in Finnland, dem Land der tausend Seen.',
            'Die geheime Eis-Produktion wurde weit nördlich des Bottnischen Meerbusens aufgebaut.',
            'Suche nicht in Norwegen oder auf Inseln – die Wichtel backen Waffeln im hohen Norden Finnlands.',
            'Ein Rentier-Express bringt frische Sahne genau bis an die Grenze des Polarkreises in Nordeuropa.',
        ],
        'strong' => [
            'Die Werkstatt steht in Finnisch-Lappland, genau dort, wo der Polarkreis verläuft.',
            'Folge dem Fluss Kemijoki bis zur Hauptstadt Lapplands – dort wartet die Eis-Werkstatt.',
            'Wenn du in Lappland rund um den Polarkreis suchst, bist du der geheimen Weihnachtswerkstatt ganz nah.',
        ],
        'very_strong' => [
            'Das Ziel ist Rovaniemi (Napapiiri) am Polarkreis in Finnisch-Lappland.',
            'Zoome auf Rovaniemi in Nordfinnland bei etwa 66,5 Grad nördlicher Breite und 25,8 Grad östlicher Länge.',
            'Direkt am Polarkreis bei Rovaniemi steht die Weihnachts-Eiswerkstatt 2026.',
        ],
    ];
}

function buildChristmasWorkshopHint(int $totalHints = 0, ?string $seedKey = null): array
{
    $strength = chooseHintStrength($totalHints, $seedKey ? $seedKey . '|xmas-workshop-strength' : null);
    $pools = getChristmasWorkshopHintPools();
    $text = pickHintFromPool($pools[$strength] ?? $pools['soft'], $seedKey ? $seedKey . '|xmas-workshop-text' : null);

    return [
        'tone' => $strength,
        'text' => $text,
        'strength' => $strength,
    ];
}

function getChristmasDailyHintForUser(int $userId, string $today, int $hopCount = 0, int $totalHints = 0): array
{
    $seedKey = $userId . '|' . $today . '|' . $hopCount . '|' . $totalHints;

    if ($totalHints >= 2) {
        return buildChristmasWorkshopHint($totalHints, 'xmas-daily|' . $seedKey);
    }

    $pool = [
        'Letztes Jahr war Spitzbergen das Ziel – 2026 ist die Werkstatt ins nordeuropäische Rentierland weitergezogen.',
        'Jede Stimme in der laufenden Foto-Challenge bringt dir zusätzliche Wichtel-Hinweise zur Werkstatt ein.',
        'Zoome an Eisdielen heran, bis der Wichtel zwischen den Markern hervorlugt – er verrät dir die nächste Spur.',
        'Denke an Polarlichter, tiefen Schnee und eine berühmte Weihnachtsstadt direkt am Polarkreis.',
    ];

    return [
        'tone' => 'soft',
        'text' => pickHintFromPool($pool, 'xmas-daily|generic|' . $seedKey),
        'strength' => 'soft',
    ];
}

function decodeStoredChristmasHint(?string $json): ?array
{
    if (!$json) {
        return null;
    }

    $decoded = json_decode($json, true);
    if (!is_array($decoded) || empty($decoded['text'])) {
        return null;
    }

    return [
        'tone' => (string)($decoded['tone'] ?? 'soft'),
        'text' => (string)$decoded['text'],
        'strength' => (string)($decoded['strength'] ?? 'soft'),
    ];
}

function buildChristmasAmbientHint(
    ?array $currentTarget,
    int $hopCount = 0,
    int $totalHints = 0,
    bool $completed = false,
    ?array $storedHint = null
): array {
    if ($completed) {
        return [
            'tone' => 'success',
            'text' => 'Die Weihnachts-Eiswerkstatt in Lappland ist entdeckt! Der Weihnachtsmann und seine Wichtel danken dir für die Hilfe.',
            'strength' => 'success',
        ];
    }

    if ($storedHint && !empty($storedHint['text'])) {
        return $storedHint;
    }

    if ($totalHints >= 2 && $hopCount >= 3) {
        return buildChristmasWorkshopHint($totalHints, 'xmas-ambient|' . $hopCount . '|' . $totalHints);
    }

    if (!$currentTarget) {
        return [
            'tone' => 'soft',
            'text' => 'Öffne die Karte und zoome etwas näher an die Eisdielen heran – irgendwo blinzelt der Weihnachtswichtel hervor.',
            'strength' => 'soft',
        ];
    }

    return [
        'tone' => 'soft',
        'text' => 'Der Weihnachtswichtel versteckt sich auf deiner Karte. Tipp ihn an oder stimme in der Foto-Challenge ab, um Hinweise nach Lappland zu sammeln.',
        'strength' => 'soft',
    ];
}

function calculatePhotoBonusHints(
    int $campaignVotesCast,
    int $openMatchesTotal,
    int $openMatchesRemaining,
    int $votesPerHint = 5,
    int $maxBonus = 10
): array {
    $safeVotes = max(0, $campaignVotesCast);
    $step = max(1, $votesPerHint);
    $allOpenCompleted = $openMatchesTotal > 0 && $openMatchesRemaining === 0 && $safeVotes > 0;
    $earned = min($maxBonus, intdiv($safeVotes, $step) + ($allOpenCompleted ? 1 : 0));
    $nextMilestone = (intdiv($safeVotes, $step) + 1) * $step;

    return [
        'earned_bonus_hints' => $earned,
        'all_open_completed' => $allOpenCompleted,
        'votes_until_next_hint' => $earned >= $maxBonus ? 0 : max(0, $nextMilestone - $safeVotes),
    ];
}

function getChristmasPhotoChallengeStatus(PDO $pdo, int $userId, array $config): array
{
    $votesPerHint = (int)($config['photo_votes_per_bonus_hint'] ?? 5);
    $periodStart = (string)($config['period_start'] ?? '2026-12-01 00:00:00');

    $default = [
        'active_challenges_count' => 0,
        'active_challenge_id' => null,
        'active_challenge_title' => null,
        'active_challenge_status' => null,
        'open_matches_total' => 0,
        'open_matches_voted' => 0,
        'open_matches_remaining' => 0,
        'campaign_votes_cast' => 0,
        'votes_per_bonus_hint' => $votesPerHint,
        'earned_bonus_hints' => 0,
        'all_open_completed' => false,
        'votes_until_next_hint' => $votesPerHint,
    ];

    try {
        $stmtChallenges = $pdo->query("
            SELECT id, title, status
            FROM photo_challenges
            WHERE status IN ('active', 'submission_open', 'submission_closed', 'group_running', 'ko_running')
            ORDER BY FIELD(status, 'ko_running', 'group_running', 'active', 'submission_open', 'submission_closed'), id DESC
        ");
        $activeChallenges = $stmtChallenges ? $stmtChallenges->fetchAll(PDO::FETCH_ASSOC) : [];
        $activeIds = array_map(static fn(array $c): int => (int)$c['id'], $activeChallenges);

        $openTotal = 0;
        $openVoted = 0;

        if (!empty($activeIds)) {
            $placeholders = implode(',', array_fill(0, count($activeIds), '?'));
            $stmtOpen = $pdo->prepare("
                SELECT COUNT(*) AS available_votes,
                       SUM(CASE WHEN v.id IS NULL THEN 0 ELSE 1 END) AS cast_votes
                FROM photo_challenge_matches m
                JOIN photo_challenges ch ON ch.id = m.challenge_id
                LEFT JOIN photo_challenge_groups g ON g.id = m.group_id
                LEFT JOIN photo_challenge_votes v
                  ON v.match_id = m.id
                 AND v.nutzer_id = ?
                WHERE m.challenge_id IN ({$placeholders})
                  AND m.status = 'open'
                  AND (
                    (
                      ch.status = 'group_running'
                      AND m.phase = 'group'
                      AND (g.start_at IS NULL OR g.start_at <= NOW())
                      AND (g.end_at IS NULL OR g.end_at >= NOW())
                    )
                    OR (
                      ch.status = 'ko_running'
                      AND m.phase = 'ko'
                    )
                  )
            ");
            $stmtOpen->execute(array_merge([$userId], $activeIds));
            $openRow = $stmtOpen->fetch(PDO::FETCH_ASSOC);
            $openTotal = (int)($openRow['available_votes'] ?? 0);
            $openVoted = (int)($openRow['cast_votes'] ?? 0);
        }

        if (!empty($activeIds)) {
            $placeholders = implode(',', array_fill(0, count($activeIds), '?'));
            $stmtVotes = $pdo->prepare("
                SELECT COUNT(DISTINCT v.match_id)
                FROM photo_challenge_votes v
                JOIN photo_challenge_matches m ON m.id = v.match_id
                WHERE v.nutzer_id = ?
                  AND (v.created_at >= ? OR m.challenge_id IN ({$placeholders}))
            ");
            $stmtVotes->execute(array_merge([$userId, $periodStart], $activeIds));
        } else {
            $stmtVotes = $pdo->prepare("
                SELECT COUNT(*)
                FROM photo_challenge_votes
                WHERE nutzer_id = ?
                  AND created_at >= ?
            ");
            $stmtVotes->execute([$userId, $periodStart]);
        }
        $campaignVotesCast = (int)$stmtVotes->fetchColumn();
        $openRemaining = max(0, $openTotal - $openVoted);
        $bonus = calculatePhotoBonusHints($campaignVotesCast, $openTotal, $openRemaining, $votesPerHint);
        $primary = $activeChallenges[0] ?? null;

        return [
            'active_challenges_count' => count($activeChallenges),
            'active_challenge_id' => $primary ? (int)$primary['id'] : null,
            'active_challenge_title' => $primary ? (string)$primary['title'] : null,
            'active_challenge_status' => $primary ? (string)$primary['status'] : null,
            'open_matches_total' => $openTotal,
            'open_matches_voted' => $openVoted,
            'open_matches_remaining' => $openRemaining,
            'campaign_votes_cast' => $campaignVotesCast,
            'votes_per_bonus_hint' => $votesPerHint,
            'earned_bonus_hints' => $bonus['earned_bonus_hints'],
            'all_open_completed' => $bonus['all_open_completed'],
            'votes_until_next_hint' => $bonus['votes_until_next_hint'],
        ];
    } catch (Throwable $e) {
        return $default;
    }
}

function getChristmasWinterActivityStatus(PDO $pdo, int $userId, array $config): array
{
    $periodStart = (string)($config['period_start'] ?? '2026-12-01 00:00:00');
    $periodEnd = (string)($config['period_end'] ?? '2027-01-06 23:59:59');
    $hasWinterCheckin = false;
    $hasHolidayPresent = false;
    $hasHolidayCheckinUpgrade = false;

    try {
        $stmtCheckin = $pdo->prepare("
            SELECT 1
            FROM checkins
            WHERE nutzer_id = :user_id
              AND datum >= :period_start
              AND datum <= :period_end
            LIMIT 1
        ");
        $stmtCheckin->execute([
            'user_id' => $userId,
            'period_start' => $periodStart,
            'period_end' => $periodEnd,
        ]);
        $hasWinterCheckin = (bool)$stmtCheckin->fetchColumn();
    } catch (Throwable $e) {
        $hasWinterCheckin = false;
    }

    try {
        $stmtAward = $pdo->prepare("
            SELECT level
            FROM user_awards
            WHERE user_id = :user_id
              AND award_id = 53
              AND level IN (5, 6)
        ");
        $stmtAward->execute(['user_id' => $userId]);
        $levels = array_map('intval', $stmtAward->fetchAll(PDO::FETCH_COLUMN));
        $hasHolidayPresent = !empty($levels);
        $hasHolidayCheckinUpgrade = in_array(6, $levels, true);
    } catch (Throwable $e) {
        $hasHolidayPresent = false;
        $hasHolidayCheckinUpgrade = false;
    }

    return [
        'has_winter_checkin' => $hasWinterCheckin,
        'has_holiday_present' => $hasHolidayPresent,
        'has_holiday_checkin_upgrade' => $hasHolidayCheckinUpgrade,
    ];
}

function buildChristmasAdventLights(array $metrics): array
{
    $hopCount = max(0, (int)($metrics['hop_count'] ?? 0));
    $completed = !empty($metrics['completed']);
    $campaignVotesCast = max(0, (int)($metrics['campaign_votes_cast'] ?? 0));
    $allOpenCompleted = !empty($metrics['all_open_completed']);
    $hasHolidayPresent = !empty($metrics['has_holiday_present']);
    $hasWinterCheckin = !empty($metrics['has_winter_checkin']);

    $elfCurrent = min(3, max($hopCount, $completed ? 3 : 0));
    $photoLit = $campaignVotesCast >= 5 || $allOpenCompleted;
    $photoCurrent = $allOpenCompleted ? 5 : min(5, $campaignVotesCast);
    $winterHeartLit = $hasHolidayPresent || $hasWinterCheckin;

    return [
        [
            'id' => 'elf_tracks',
            'title' => 'Spürnase',
            'description' => 'Wichtel 3× auf der Karte aufgespürt',
            'lit' => $hopCount >= 3 || $completed,
            'current' => $elfCurrent,
            'target' => 3,
        ],
        [
            'id' => 'photo_jury',
            'title' => 'Winter-Jury',
            'description' => 'Mind. 5 Stimmen in der Foto-Challenge abgegeben',
            'lit' => $photoLit,
            'current' => $photoCurrent,
            'target' => 5,
        ],
        [
            'id' => 'lapland_workshop',
            'title' => 'Polarexpedition',
            'description' => 'Eis-Werkstatt in Lappland entdeckt',
            'lit' => $completed,
            'current' => $completed ? 1 : 0,
            'target' => 1,
        ],
        [
            'id' => 'winter_heart',
            'title' => 'Eis-Herz im Winter',
            'description' => 'Feiertags-Geschenk oder Dezember-Check-in gesichert',
            'lit' => $winterHeartLit,
            'current' => $winterHeartLit ? 1 : 0,
            'target' => 1,
            'bonus_winter_checkin' => $hasWinterCheckin,
        ],
    ];
}

function persistCurrentChristmasLocation(PDO $pdo, int $userId, array $location, array $history, int $hopCount): void
{
    $stmt = $pdo->prepare(
        "UPDATE christmas_elf_progress
         SET current_location_json = :current_location_json,
             path_json = :path_json,
             current_index = :current_index,
             hop_count = :hop_count
         WHERE user_id = :user_id"
    );
    $stmt->execute([
        'current_location_json' => encodeJsonValue($location),
        'path_json' => encodeJsonValue($history),
        'current_index' => $hopCount,
        'hop_count' => $hopCount,
        'user_id' => $userId,
    ]);
}

function appendChristmasCollectedHint(array $existingHints, array $newHint, string $source = 'quiz'): array
{
    $text = trim((string)($newHint['text'] ?? ''));
    $strength = (string)($newHint['strength'] ?? $newHint['tone'] ?? 'soft');
    if ($text === '' || $strength === 'direction' || $strength === 'success') {
        return $existingHints;
    }

    $normalized = [];
    foreach ($existingHints as $entry) {
        if (!is_array($entry) || empty($entry['text'])) {
            continue;
        }
        if (trim((string)$entry['text']) === $text) {
            return $existingHints;
        }
        $normalized[] = [
            'text' => trim((string)$entry['text']),
            'strength' => (string)($entry['strength'] ?? 'soft'),
            'source' => (string)($entry['source'] ?? 'quiz'),
        ];
    }

    $normalized[] = [
        'text' => $text,
        'strength' => $strength,
        'source' => $source,
    ];

    return array_slice($normalized, -12);
}

function resolveChristmasCollectedHintsFromRow(array $row): array
{
    $decoded = decodeJsonArray($row['collected_hints_json'] ?? null);
    $list = [];
    foreach ($decoded as $item) {
        if (!is_array($item) || empty($item['text'])) {
            continue;
        }
        $list = appendChristmasCollectedHint($list, $item, (string)($item['source'] ?? 'quiz'));
    }

    $lastHint = decodeStoredChristmasHint($row['last_hint_json'] ?? null);
    if ($lastHint) {
        $list = appendChristmasCollectedHint($list, $lastHint, 'quiz');
    }

    return $list;
}

function saveChristmasLastHint(PDO $pdo, int $userId, array $hint, string $source = 'quiz'): void
{
    $row = getChristmasProgressRow($pdo, $userId) ?? [];
    $existing = resolveChristmasCollectedHintsFromRow($row);
    $updatedHints = appendChristmasCollectedHint($existing, $hint, $source);

    $stmt = $pdo->prepare(
        "UPDATE christmas_elf_progress
         SET last_hint_json = :last_hint_json,
             collected_hints_json = :collected_hints_json
         WHERE user_id = :user_id"
    );
    $stmt->execute([
        'last_hint_json' => encodeJsonValue($hint),
        'collected_hints_json' => encodeJsonValue($updatedHints),
        'user_id' => $userId,
    ]);
}

function persistChristmasStoryState(
    PDO $pdo,
    int $userId,
    int $storyStage,
    array $storyState,
    bool $markFinaleCompleted = false
): void {
    $sql = "UPDATE christmas_elf_progress
            SET story_stage = :story_stage,
                story_state_json = :story_state_json";
    if ($markFinaleCompleted) {
        $sql .= ", finale_completed_at = COALESCE(finale_completed_at, NOW())";
    }
    $sql .= " WHERE user_id = :user_id";

    $stmt = $pdo->prepare($sql);
    $stmt->execute([
        'story_stage' => $storyStage,
        'story_state_json' => encodeJsonValue($storyState),
        'user_id' => $userId,
    ]);
}

function recordChristmasQuizSuccessForStory(
    PDO $pdo,
    array $row,
    array $photoStatus,
    array $config,
    ?DateTimeImmutable $now = null
): array {
    $storyState = decodeChristmasStoryState($row['story_state_json'] ?? null);
    $storyStage = (int)($row['story_stage'] ?? 0);
    $stageChanged = false;
    $note = null;

    if ($storyStage === 0) {
        $stage1 = getChristmasStoryStageByNumber(1);
        if ($stage1 && isChristmasStageDateReached($stage1, $now)) {
            $required = (int)($stage1['required_quiz_correct'] ?? 2);
            if ((int)$storyState['stage1_quiz_correct'] < $required) {
                $storyState['stage1_quiz_correct'] = (int)$storyState['stage1_quiz_correct'] + 1;
                $stageChanged = true;
                if ($storyState['stage1_quiz_correct'] >= $required) {
                    $note = 'Zutaten-Spur 1 freigeschaltet! Schau im Tab „Zutaten-Jagd“ nach dem Hinweis zur ersten weltweiten Karten-Station.';
                } else {
                    $note = sprintf(
                        'Etappe 1 Fortschritt: %d/%d Wichtel-Quizfragen richtig gelöst.',
                        $storyState['stage1_quiz_correct'],
                        $required
                    );
                }
            }
        }
    } elseif ($storyStage === 2) {
        $stage3 = getChristmasStoryStageByNumber(3);
        if ($stage3 && isChristmasStageDateReached($stage3, $now)) {
            $requiredQuiz = (int)($stage3['fallback_quiz_correct'] ?? 2);
            if ((int)$storyState['stage3_quiz_correct'] < $requiredQuiz) {
                $storyState['stage3_quiz_correct'] = (int)$storyState['stage3_quiz_correct'] + 1;
                $stageChanged = true;
                if ($storyState['stage3_quiz_correct'] >= $requiredQuiz) {
                    $note = 'Zutaten-Spur 3 freigeschaltet! Schau im Tab „Zutaten-Jagd“ nach dem Hinweis auf der Südhalbkugel.';
                } else {
                    $note = sprintf(
                        'Etappe 3 Alternativweg: %d/%d Wichtel-Quizfragen gelöst.',
                        $storyState['stage3_quiz_correct'],
                        $requiredQuiz
                    );
                }
            }
        }
    }

    if ($stageChanged && !empty($row['user_id'])) {
        persistChristmasStoryState($pdo, (int)$row['user_id'], $storyStage, $storyState, false);
    }

    return [
        'changed' => $stageChanged,
        'story_state' => $storyState,
        'note' => $note,
    ];
}

function shouldRelocateChristmasElf(
    ?array $currentTarget,
    ?array $center,
    bool $relocateIfFar = true,
    bool $forceRelocate = false,
    float $maxDistanceKm = 60.0
): bool {
    if ($forceRelocate || !$currentTarget) {
        return true;
    }
    if (!$relocateIfFar || !$center || !isset($center['lat'], $center['lng'])) {
        return false;
    }

    $distanceKm = approximateDistanceKm(
        (float)$center['lat'],
        (float)$center['lng'],
        (float)$currentTarget['lat'],
        (float)$currentTarget['lng']
    );

    return $distanceKm > $maxDistanceKm;
}

function normalizeChristmasProgressRow(
    PDO $pdo,
    int $userId,
    array $config,
    bool $allowReset = false,
    ?array $context = null
): array {
    ensureChristmasCampaignTables($pdo);
    $row = getChristmasProgressRow($pdo, $userId);

    if (!$row) {
        $row = createChristmasProgressRow($pdo, $userId);
    }

    if ($allowReset && !empty($row['completed_at'])) {
        $stmt = $pdo->prepare(
            "UPDATE christmas_elf_progress
             SET current_location_json = NULL,
                 path_json = NULL,
                 current_index = 0,
                 hop_count = 0,
                 workshop_hint_claims = 0,
                 daily_hint_claims = 0,
                 photo_vote_hint_claims = 0,
                 quiz_correct_count = 0,
                 asked_quiz_ids_json = NULL,
                 last_hint_claimed_on = NULL,
                 last_hint_json = NULL,
                 collected_hints_json = NULL,
                 completed_at = NULL,
                 story_stage = 0,
                 story_state_json = NULL,
                 finale_completed_at = NULL
             WHERE user_id = :user_id"
        );
        $stmt->execute(['user_id' => $userId]);
        $row = getChristmasProgressRow($pdo, $userId) ?: $row;
    }

    $completed = !empty($row['completed_at']);
    $finaleCompleted = !empty($row['finale_completed_at']) || ((int)($row['story_stage'] ?? 0) >= 6);
    $effectiveContext = $context ?? [
        'center' => null,
        'visible_shops' => [],
        'nearby_shops' => [],
        'relocate_if_far' => true,
        'force_relocate' => false,
    ];
    $history = sanitizeShopPool(decodeJsonArray($row['path_json'] ?? null), 40);
    $currentTarget = !$finaleCompleted ? decodeLocation($row['current_location_json'] ?? null) : null;

    $hasSpawnContext = !empty($effectiveContext['center'])
        || !empty($effectiveContext['visible_shops'])
        || !empty($effectiveContext['nearby_shops']);

    $needsRelocation = !$finaleCompleted
        && $hasSpawnContext
        && shouldRelocateChristmasElf(
            $currentTarget,
            $effectiveContext['center'] ?? null,
            array_key_exists('relocate_if_far', $effectiveContext) ? (bool)$effectiveContext['relocate_if_far'] : true,
            !empty($effectiveContext['force_relocate']),
            60.0
        );

    if ($needsRelocation) {
        $fallbackShops = loadFallbackCandidatePool($pdo, $effectiveContext['center'] ?? null, 40);
        $visibleShops = $effectiveContext['visible_shops'] ?? [];
        $nearbyShops = $effectiveContext['nearby_shops'] ?? [];

        if (!empty($effectiveContext['force_relocate']) && $visibleShops) {
            $spawnLocation = randomPoolEntry($visibleShops);
        } else {
            $spawnLocation = chooseInitialBunnyLocation(
                $visibleShops,
                $nearbyShops,
                $fallbackShops,
                $config
            );
        }

        if ($spawnLocation) {
            $history = appendEasterHistory($history, $spawnLocation);
            persistCurrentChristmasLocation($pdo, $userId, $spawnLocation, $history, (int)($row['hop_count'] ?? 0));
            $row = getChristmasProgressRow($pdo, $userId) ?: $row;
            $currentTarget = $spawnLocation;
        }
    }

    $today = (new DateTimeImmutable('now', new DateTimeZone('Europe/Berlin')))->format('Y-m-d');
    $hopCount = (int)($row['hop_count'] ?? 0);
    $workshopHintCount = (int)($row['workshop_hint_claims'] ?? 0);
    $dailyHintCount = (int)($row['daily_hint_claims'] ?? 0);
    $photoVoteHintCount = (int)($row['photo_vote_hint_claims'] ?? 0);
    $quizCorrectCount = (int)($row['quiz_correct_count'] ?? 0);
    $askedQuizIds = array_values(array_filter(array_map('strval', decodeJsonArray($row['asked_quiz_ids_json'] ?? null))));
    $currentQuiz = !$finaleCompleted
        ? sanitizeQuizForClient(selectNextChristmasQuizQuestion($userId, $askedQuizIds, $hopCount + $quizCorrectCount))
        : null;
    $totalHints = getChristmasCollectedHintCountFromRow($row);
    $storedHint = decodeStoredChristmasHint($row['last_hint_json'] ?? null);
    $collectedHints = resolveChristmasCollectedHintsFromRow($row);
    $hint = buildChristmasAmbientHint($currentTarget, $hopCount, $totalHints, $completed, $storedHint);

    $photoStatus = getChristmasPhotoChallengeStatus($pdo, $userId, $config);
    $availablePhotoBonusHints = max(0, (int)$photoStatus['earned_bonus_hints'] - $photoVoteHintCount);
    $photoStatus['claimed_bonus_hints'] = $photoVoteHintCount;
    $photoStatus['available_bonus_hints'] = $availablePhotoBonusHints;

    $winterActivity = getChristmasWinterActivityStatus($pdo, $userId, $config);
    $adventLights = buildChristmasAdventLights([
        'hop_count' => $hopCount,
        'completed' => $completed,
        'campaign_votes_cast' => $photoStatus['campaign_votes_cast'],
        'all_open_completed' => $photoStatus['all_open_completed'],
        'has_holiday_present' => $winterActivity['has_holiday_present'],
        'has_winter_checkin' => $winterActivity['has_winter_checkin'],
    ]);

    $story = buildChristmasStoryPayload($row, $photoStatus, $config);
    $workshopUnlocked = isChristmasWorkshopUnlocked($row, (int)$story['completed_stage'], $totalHints, $config);
    $workshopPayload = $workshopUnlocked
        ? array_merge($config['workshop_location'], [
            'unlocked' => true,
            'found' => $completed,
            'requires_story_stage' => (int)($config['workshop_unlock_requirements']['story_stage'] ?? 1),
            'requires_hints' => (int)($config['workshop_unlock_requirements']['total_hints'] ?? 3),
        ])
        : [
            'unlocked' => false,
            'found' => false,
            'requires_story_stage' => (int)($config['workshop_unlock_requirements']['story_stage'] ?? 1),
            'requires_hints' => (int)($config['workshop_unlock_requirements']['total_hints'] ?? 3),
            'current_story_stage' => (int)$story['completed_stage'],
            'current_hints' => $totalHints,
        ];

    return [
        'row' => $row,
        'path' => $history,
        'progress' => [
            'completed' => $completed,
            'finale_completed' => $finaleCompleted,
            'hop_count' => $hopCount,
            'workshop_hint_claims' => $workshopHintCount,
            'daily_hint_claims' => $dailyHintCount,
            'photo_vote_hint_claims' => $photoVoteHintCount,
            'quiz_correct_count' => $quizCorrectCount,
            'total_hints_found' => $totalHints,
            'current_target' => $currentTarget,
            'current_quiz' => $currentQuiz,
            'daily_hint_available' => ($row['last_hint_claimed_on'] ?? null) !== $today,
            'hint' => $hint,
            'collected_hints' => $collectedHints,
            'photo_challenge' => $photoStatus,
            'winter_activity' => $winterActivity,
            'advent_lights' => $adventLights,
            'story' => $story,
            'active_secret_station' => $story['active_secret_station'],
            'workshop' => $workshopPayload,
        ],
        'rules' => [
            'elf_min_zoom' => (int)($config['elf_min_zoom'] ?? 9),
            'workshop_min_zoom' => (int)($config['workshop_min_zoom'] ?? 6),
        ],
    ];
}

function reconcileChristmasWorkshopAward(PDO $pdo, int $userId): array
{
    if ($userId <= 0) {
        return [];
    }

    try {
        $stmtTable = $pdo->query("SHOW TABLES LIKE 'christmas_elf_progress'");
        if (!$stmtTable || !$stmtTable->fetchColumn()) {
            return [];
        }

        $stmt = $pdo->prepare("
            SELECT completed_at, finale_completed_at
            FROM christmas_elf_progress
            WHERE user_id = :user_id
              AND (completed_at IS NOT NULL OR finale_completed_at IS NOT NULL)
            LIMIT 1
        ");
        $stmt->execute(['user_id' => $userId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return [];
        }

        $achievements = [];
        if (!empty($row['completed_at'])) {
            $achievements = array_merge(
                $achievements,
                grantSeasonalActionAward($pdo, 'christmas_2026', 'hideout_found', $userId)
            );
        }
        if (!empty($row['finale_completed_at'])) {
            $achievements = array_merge(
                $achievements,
                grantSeasonalActionAward($pdo, 'christmas_2026', 'finale_completed', $userId)
            );
        }

        return $achievements;
    } catch (Throwable $e) {
        return [];
    }
}
