<?php

require_once __DIR__ . '/seasonal_campaigns.php';
require_once __DIR__ . '/christmas_quiz.php';

function getChristmasStoryStages(): array
{
    return [
        [
            'stage_number' => 1,
            'id' => 'frozen_note',
            'title' => 'Der gefrorene Notizzettel',
            'unlock_at' => '2026-12-08 00:00:00',
            'type' => 'quiz_then_station',
            'required_quiz_correct' => 2,
            'intro' => 'Die Weihnachts-Eismaschine am Polarkreis ist eingefroren! Löse zuerst 2 Wichtel-Quizfragen, damit sich auf der Weltkarte die erste geheime Zutaten-Station (weit weg in Asien!) zeigt.',
            'ingredient' => [
                'id' => 'polar_vanilla',
                'name' => 'Polarkristall-Vanille',
                'code' => 'V',
                'emoji' => '❄️',
            ],
            'secret_station' => [
                'id' => 'station_1_sapporo',
                'name' => 'Schnee-Festival-Eisbar Sapporo (Japan)',
                'badge' => 'Zutat 1 · Eis-Spur',
                'lat' => 43.0618,
                'lng' => 141.3545,
                'min_zoom' => 3,
                'clue' => 'Der Wintersturm wehte die erste Zutat weit nach Ostasien auf die nördlichste Hauptinsel Japans – in eine Millionenstadt, in der jeden Februar haushohe Figuren aus Eis und Schnee entstehen.',
                'extra_clue' => 'Direkter Tipp: Suche auf Hokkaidō (Nordjapan) rund um die Stadt Sapporo!',
            ],
        ],
        [
            'stage_number' => 2,
            'id' => 'cinnamon_anagram',
            'title' => 'Das Zimt-Anagramm',
            'unlock_at' => '2026-12-11 00:00:00',
            'type' => 'codeword',
            'intro' => 'Der Weihnachtswichtel hat einen zerknüllten Gewürz-Zettel im Schnee gefunden.',
            'prompt' => 'Im Schneesturm hat der Wichtel seinen Gewürz-Zettel zerknüllt. Ordne die 9 Buchstaben „T E S N I R N A S“ zu einem duftenden Wintergewürz!',
            'scrambled' => 'T E S N I R N A S',
            'accepted_answers' => ['sternanis', 'stern-anis'],
            'help_hint' => 'Es beginnt mit S, hat die Form eines Sterns und duftet nach Weihnachten.',
            'help_hint_strong' => 'Noch ein Stupser: Die ersten fünf Buchstaben lauten S-T-E-R-N …',
            'ingredient' => [
                'id' => 'star_cinnamon',
                'name' => 'Sternanis-Zimt',
                'code' => 'Z',
                'emoji' => '⭐',
            ],
        ],
        [
            'stage_number' => 3,
            'id' => 'community_trail',
            'title' => 'Spur aus der Community',
            'unlock_at' => '2026-12-13 00:00:00',
            'type' => 'community_then_station',
            'required_photo_votes' => 3,
            'fallback_quiz_correct' => 2,
            'intro' => 'Die Eis-Community hilft beim Suchen! Gib 3 Stimmen in der laufenden Foto-Challenge ab – oder beantworte 2 Wichtel-Quizfragen – um die zweite weltweite Zutaten-Station auf der Südhalbkugel zu enthüllen.',
            'ingredient' => [
                'id' => 'glacier_milk',
                'name' => 'Gletschermilch',
                'code' => 'G',
                'emoji' => '🥛',
            ],
            'secret_station' => [
                'id' => 'station_2_patagonia',
                'name' => 'Perito-Moreno-Gletscher (Patagonien, Argentinien)',
                'badge' => 'Zutat 3 · Eis-Spur',
                'lat' => -50.3379,
                'lng' => -72.2648,
                'min_zoom' => 3,
                'clue' => 'Die Gletschermilch landete auf der Südhalbkugel ganz im Süden Südamerikas – dort, wo eine berühmte türkisblaue Gletscherzunge in einen patagonischen See kalbt.',
                'extra_clue' => 'Direkter Tipp: Suche im Süden Argentiniens (Patagonien) nahe El Calafate am Perito-Moreno-Gletscher!',
            ],
        ],
        [
            'stage_number' => 4,
            'id' => 'elf_logic',
            'title' => 'Das Wichtel-Logikrätsel',
            'unlock_at' => '2026-12-16 00:00:00',
            'type' => 'logic_choice',
            'intro' => 'Vier Wichtel sind mit unterschiedlichen Schlitten und Geheimzutaten aufgebrochen. Nur eine Kombination stimmt.',
            'prompt' => 'Welcher Wichtel transportiert das geheime Nordlicht-Karamell im goldenen Schlitten?',
            'clues' => [
                'Lumi fährt den blauen Schlitten und transportiert Bratapfel.',
                'Fiete hat weder den roten noch den goldenen Schlitten – und Spekulatius liegt im roten Schlitten.',
                'Das gesuchte Nordlicht-Karamell ist im goldenen Schlitten versteckt.',
                'Tilda liebt Spekulatius und lenkt deshalb den roten Schlitten.',
            ],
            'options' => ['Fiete', 'Lumi', 'Nisse', 'Tilda'],
            'correct_index' => 2,
            'ingredient' => [
                'id' => 'aurora_caramel',
                'name' => 'Nordlicht-Karamell',
                'code' => 'K',
                'emoji' => '🍮',
            ],
        ],
        [
            'stage_number' => 5,
            'id' => 'arctic_expedition',
            'title' => 'Expedition ans andere Ende der Welt',
            'unlock_at' => '2026-12-19 00:00:00',
            'type' => 'choice_then_station',
            'intro' => 'Die fünfte und letzte Zutat wurde weit über den Pazifik in den eisigen Nordwesten Nordamerikas geweht. Beantworte die Expeditionsfrage, um die dritte weltweite Zutaten-Station auf deiner Karte freizuschalten.',
            'prompt' => 'In welchem nördlichsten Bundesstaat der USA liegt die letzte Geheimzutat – berühmt für Gletscher, Polarlichter und das traditionelle Beeren-Eis „Akutaq“?',
            'options' => ['Kalifornien', 'Alaska', 'Florida', 'Texas'],
            'correct_index' => 1,
            'ingredient' => [
                'id' => 'snow_mint',
                'name' => 'Schneeflocken-Minze',
                'code' => 'M',
                'emoji' => '🌿',
            ],
            'secret_station' => [
                'id' => 'station_3_alaska',
                'name' => 'Polarlicht-Eisstand Anchorage (Alaska)',
                'badge' => 'Zutat 5 · Eis-Spur',
                'lat' => 61.2181,
                'lng' => -149.9003,
                'min_zoom' => 3,
                'clue' => 'Die fünfte Zutat liegt an einer Meeresbucht im äußersten Nordwesten Nordamerikas – in der größten Stadt dieses eisigen US-Bundesstaats.',
                'extra_clue' => 'Direkter Tipp: Zoome in den Nordwesten Nordamerikas nach Alaska direkt auf Anchorage!',
            ],
        ],
        [
            'stage_number' => 6,
            'id' => 'lapland_finale',
            'title' => 'Finale: Start der Weihnachts-Eismaschine',
            'unlock_at' => '2026-12-22 00:00:00',
            'type' => 'recipe_order',
            'intro' => 'Alle 5 geheimen Zutaten sind beisammen! Öffne den Eismaschinen-Tresor in der Lappland-Werkstatt und gib die Zutaten in der Reihenfolge des Wichtel-Reims hinein.',
            'rhyme' => [
                'Erst schmilzt der Gletscher sanft im Kessel,',
                'dann zieht Vanille in den Sessel.',
                'Ein Hauch von Zimt und Sternenpracht,',
                'wird gold vom Karamell bewacht.',
                'Zum Schluss gibt Minze Frische-Glanz – dann startet unser Eis-Tanz!',
            ],
            'expected_order' => [
                'glacier_milk',
                'polar_vanilla',
                'star_cinnamon',
                'aurora_caramel',
                'snow_mint',
            ],
        ],
    ];
}

function getChristmasStoryStageByNumber(int $stageNumber): ?array
{
    foreach (getChristmasStoryStages() as $stage) {
        if ((int)$stage['stage_number'] === $stageNumber) {
            return $stage;
        }
    }

    return null;
}

function decodeChristmasStoryState(?string $json): array
{
    $decoded = decodeJsonArray($json);
    $wrongAttempts = is_array($decoded['wrong_attempts'] ?? null) ? $decoded['wrong_attempts'] : [];
    $collected = is_array($decoded['collected_ingredients'] ?? null)
        ? array_values(array_filter(array_map('strval', $decoded['collected_ingredients'])))
        : [];
    $discoveredStations = is_array($decoded['discovered_stations'] ?? null)
        ? array_values(array_filter(array_map('strval', $decoded['discovered_stations'])))
        : [];

    return [
        'stage1_quiz_correct' => max(0, (int)($decoded['stage1_quiz_correct'] ?? 0)),
        'stage3_quiz_correct' => max(0, (int)($decoded['stage3_quiz_correct'] ?? 0)),
        'stage5_riddle_solved' => !empty($decoded['stage5_riddle_solved']),
        'wrong_attempts' => $wrongAttempts,
        'collected_ingredients' => $collected,
        'discovered_stations' => $discoveredStations,
    ];
}

function isChristmasStageDateReached(array $stage, ?DateTimeImmutable $now = null): bool
{
    $tz = new DateTimeZone('Europe/Berlin');
    $reference = $now ?? new DateTimeImmutable('now', $tz);
    $unlockAt = new DateTimeImmutable((string)$stage['unlock_at'], $tz);

    return $reference >= $unlockAt;
}

function isChristmasWorkshopUnlocked(array $row, int $storyStage, int $totalHints, array $config): bool
{
    if (!empty($row['completed_at'])) {
        return true;
    }

    $requirements = $config['workshop_unlock_requirements'] ?? ['story_stage' => 1, 'total_hints' => 3];
    $reqStage = max(1, (int)($requirements['story_stage'] ?? 1));
    $reqHints = max(1, (int)($requirements['total_hints'] ?? 3));

    return $storyStage >= $reqStage && $totalHints >= $reqHints;
}

function sanitizeChristmasStageForClient(array $stage, array $storyState, array $photoStatus, bool $workshopFound): array
{
    $number = (int)$stage['stage_number'];
    $base = [
        'stage_number' => $number,
        'id' => (string)$stage['id'],
        'title' => (string)$stage['title'],
        'unlock_at' => (string)$stage['unlock_at'],
        'type' => (string)$stage['type'],
        'intro' => (string)($stage['intro'] ?? ''),
    ];

    if ($number === 1) {
        $required = (int)($stage['required_quiz_correct'] ?? 2);
        $current = min($required, (int)($storyState['stage1_quiz_correct'] ?? 0));
        $stationUnlocked = $current >= $required;
        $base['quiz_progress'] = [
            'current' => $current,
            'required' => $required,
        ];
        $base['station_unlocked'] = $stationUnlocked;
        if ($stationUnlocked && !empty($stage['secret_station']['clue'])) {
            $base['station_clue'] = (string)$stage['secret_station']['clue'];
            $base['station_extra_clue'] = (string)($stage['secret_station']['extra_clue'] ?? '');
        }
    } elseif ($number === 2) {
        $base['prompt'] = (string)$stage['prompt'];
        $base['scrambled'] = (string)$stage['scrambled'];
        $attempts2 = (int)($storyState['wrong_attempts']['stage_2'] ?? 0);
        if ($attempts2 >= 2 && !empty($stage['help_hint_strong'])) {
            $base['help_hint'] = (string)$stage['help_hint'] . ' ' . (string)$stage['help_hint_strong'];
        } elseif ($attempts2 >= 1) {
            $base['help_hint'] = (string)$stage['help_hint'];
        }
    } elseif ($number === 3) {
        $requiredVotes = (int)($stage['required_photo_votes'] ?? 3);
        $requiredFallbackQuiz = (int)($stage['fallback_quiz_correct'] ?? 2);
        $votesCast = max(0, (int)($photoStatus['campaign_votes_cast'] ?? 0));
        $allOpenCompleted = !empty($photoStatus['all_open_completed']);
        $quizCount = (int)($storyState['stage3_quiz_correct'] ?? 0);
        $stationUnlocked = $votesCast >= $requiredVotes || $allOpenCompleted || $quizCount >= $requiredFallbackQuiz;

        $base['community_progress'] = [
            'votes_cast' => min($requiredVotes, $votesCast),
            'required_votes' => $requiredVotes,
            'all_open_completed' => $allOpenCompleted,
            'quiz_current' => min($requiredFallbackQuiz, $quizCount),
            'quiz_required' => $requiredFallbackQuiz,
        ];
        $base['station_unlocked'] = $stationUnlocked;
        if ($stationUnlocked && !empty($stage['secret_station']['clue'])) {
            $base['station_clue'] = (string)$stage['secret_station']['clue'];
            $base['station_extra_clue'] = (string)($stage['secret_station']['extra_clue'] ?? '');
        }
    } elseif ($number === 4) {
        $base['prompt'] = (string)$stage['prompt'];
        $base['clues'] = array_values($stage['clues'] ?? []);
        $base['options'] = array_values($stage['options'] ?? []);
    } elseif ($number === 5) {
        $riddleSolved = !empty($storyState['stage5_riddle_solved']);
        $base['prompt'] = (string)$stage['prompt'];
        $base['options'] = array_values($stage['options'] ?? []);
        $base['riddle_solved'] = $riddleSolved;
        $base['station_unlocked'] = $riddleSolved;
        if ($riddleSolved && !empty($stage['secret_station']['clue'])) {
            $base['station_clue'] = (string)$stage['secret_station']['clue'];
            $base['station_extra_clue'] = (string)($stage['secret_station']['extra_clue'] ?? '');
        }
    } elseif ($number === 6) {
        $base['rhyme'] = array_values($stage['rhyme'] ?? []);
        $base['requires_workshop'] = !$workshopFound;
        $base['workshop_found'] = $workshopFound;
    }

    return $base;
}

function buildChristmasStoryPayload(
    array $row,
    array $photoStatus,
    array $config,
    ?DateTimeImmutable $now = null
): array {
    $tz = new DateTimeZone('Europe/Berlin');
    $reference = $now ?? new DateTimeImmutable('now', $tz);
    $stages = getChristmasStoryStages();
    $storyState = decodeChristmasStoryState($row['story_state_json'] ?? null);
    $finaleCompleted = !empty($row['finale_completed_at']) || ((int)($row['story_stage'] ?? 0) >= 6);
    $completedStage = $finaleCompleted ? 6 : max(0, min(5, (int)($row['story_stage'] ?? 0)));
    $workshopFound = !empty($row['completed_at']);

    $collectedIngredients = [];
    $stagesSummary = [];
    $activeSecretStation = null;
    $nextStageClient = null;
    $nextUnlockAt = null;
    $hasOpenAction = false;

    foreach ($stages as $stage) {
        $num = (int)$stage['stage_number'];
        $dateUnlocked = isChristmasStageDateReached($stage, $reference);
        $isCompleted = $num <= $completedStage;

        if ($isCompleted && !empty($stage['ingredient'])) {
            $collectedIngredients[] = $stage['ingredient'];
        }

        if ($isCompleted) {
            $status = 'completed';
        } elseif ($num === $completedStage + 1) {
            $status = $dateUnlocked ? 'active' : 'locked_date';
            if ($dateUnlocked) {
                $hasOpenAction = true;
                $nextStageClient = sanitizeChristmasStageForClient($stage, $storyState, $photoStatus, $workshopFound);
                if (!empty($nextStageClient['station_unlocked']) && !empty($stage['secret_station'])) {
                    $activeSecretStation = array_merge($stage['secret_station'], [
                        'stage_number' => $num,
                    ]);
                }
            } else {
                $nextUnlockAt = (string)$stage['unlock_at'];
            }
        } else {
            $status = $dateUnlocked ? 'locked_previous' : 'locked_date';
        }

        $stagesSummary[] = [
            'stage_number' => $num,
            'id' => (string)$stage['id'],
            'title' => (string)$stage['title'],
            'unlock_at' => (string)$stage['unlock_at'],
            'date_unlocked' => $dateUnlocked,
            'status' => $status,
            'ingredient' => $isCompleted && !empty($stage['ingredient'])
                ? $stage['ingredient']
                : (!empty($stage['ingredient']) ? [
                    'id' => (string)$stage['ingredient']['id'],
                    'name' => 'Geheime Zutat ' . $num,
                    'emoji' => '🔒',
                ] : null),
        ];
    }

    return [
        'story_title' => 'Die eingefrorene Weihnachts-Eismaschine',
        'completed_stage' => $completedStage,
        'total_stages' => count($stages),
        'finale_completed' => $finaleCompleted,
        'has_open_action' => $hasOpenAction,
        'next_unlock_at' => $nextUnlockAt,
        'collected_ingredients' => $collectedIngredients,
        'active_stage' => $nextStageClient,
        'active_secret_station' => $activeSecretStation,
        'stages_summary' => $stagesSummary,
    ];
}

function evaluateChristmasStage2Codeword(string $input): bool
{
    $normalized = strtolower(trim($input));
    $normalized = str_replace([' ', '-', '_'], '', $normalized);
    return $normalized === 'sternanis';
}

function evaluateChristmasStage4Logic(int $choiceIndex): bool
{
    return $choiceIndex === 2;
}

function evaluateChristmasStage5Choice(int $choiceIndex): bool
{
    return $choiceIndex === 1;
}

function countChristmasStage6CorrectPositions(array $ingredientIds): int
{
    $stage6 = getChristmasStoryStageByNumber(6);
    $expected = $stage6['expected_order'] ?? ['glacier_milk', 'polar_vanilla', 'star_cinnamon', 'aurora_caramel', 'snow_mint'];
    $normalized = array_values(array_map('strval', $ingredientIds));
    $matches = 0;

    foreach ($expected as $index => $expectedId) {
        if (($normalized[$index] ?? null) === $expectedId) {
            $matches++;
        }
    }

    return $matches;
}

function getChristmasStage4FeedbackForWrongChoice(int $choiceIndex): string
{
    if ($choiceIndex === 0) {
        return 'Hinweis 2 schließt Fiete aus: Fiete hat weder den roten noch den goldenen Schlitten – das Karamell liegt aber im goldenen Schlitten!';
    }
    if ($choiceIndex === 1) {
        return 'Hinweis 1 schließt Lumi aus: Lumi fährt den blauen Schlitten mit Bratapfel – gesucht ist der goldene Schlitten!';
    }
    if ($choiceIndex === 3) {
        return 'Hinweis 4 schließt Tilda aus: Tilda lenkt den roten Schlitten mit Spekulatius – gesucht ist der goldene Schlitten!';
    }

    return 'Prüfe die 4 Hinweise noch einmal Schritt für Schritt – wer bleibt für den goldenen Schlitten übrig?';
}

function evaluateChristmasStage6RecipeOrder(array $ingredientIds): bool
{
    $stage6 = getChristmasStoryStageByNumber(6);
    $expected = $stage6['expected_order'] ?? ['glacier_milk', 'polar_vanilla', 'star_cinnamon', 'aurora_caramel', 'snow_mint'];
    $normalized = array_values(array_map('strval', $ingredientIds));

    return $normalized === $expected;
}
