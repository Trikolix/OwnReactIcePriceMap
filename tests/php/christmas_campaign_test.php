<?php

require_once __DIR__ . '/../../backend/lib/christmas_campaign.php';
require_once __DIR__ . '/../../backend/lib/christmas_push_notifications.php';

function expectChristmasResult($actual, $expected, string $message): void
{
    if ($actual !== $expected) {
        throw new RuntimeException($message . ': ' . json_encode($actual) . ' != ' . json_encode($expected));
    }
}

function expectChristmasTrue(bool $condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException($message);
    }
}

// 1. Campaign config checks
$config = getSeasonalCampaignConfig('christmas_2026');
expectChristmasTrue(is_array($config), 'christmas_2026 config exists');
expectChristmasResult((int)$config['award_level'], 4, 'christmas_2026 uses SecretClickAward level 4');
expectChristmasResult((int)$config['finale_award_level'], 5, 'christmas_2026 uses SecretClickAward level 5 for finale');
expectChristmasResult((int)$config['elf_min_zoom'], 9, 'christmas_2026 lowers elf_min_zoom to 9');
expectChristmasTrue(
    $config['workshop_location']['lat'] > 66.0 && $config['workshop_location']['lng'] > 25.0,
    'christmas_2026 workshop is located in Lapland'
);

// 2. Lapland workshop hint progression checks
$pools = getChristmasWorkshopHintPools();
$softHint = buildChristmasWorkshopHint(0, 'unit-soft');
expectChristmasTrue(in_array($softHint['strength'], ['soft', 'medium', 'strong', 'very_strong'], true), 'Workshop hint returns valid strength');
expectChristmasTrue(!empty($softHint['text']), 'Workshop hint text is non-empty');
$veryStrongPool = implode(' ', $pools['very_strong']);
expectChristmasTrue(strpos($veryStrongPool, 'Rovaniemi') !== false, 'Very strong hints point to Rovaniemi');

// 3. Photo challenge bonus hint calculation checks
expectChristmasResult(
    calculatePhotoBonusHints(0, 4, 4, 5),
    ['earned_bonus_hints' => 0, 'all_open_completed' => false, 'votes_until_next_hint' => 5],
    'Zero votes yield zero bonus hints and 5 votes needed'
);
expectChristmasResult(
    calculatePhotoBonusHints(4, 6, 2, 5),
    ['earned_bonus_hints' => 0, 'all_open_completed' => false, 'votes_until_next_hint' => 1],
    'Four votes need 1 more vote for first bonus hint'
);
expectChristmasResult(
    calculatePhotoBonusHints(5, 8, 3, 5),
    ['earned_bonus_hints' => 1, 'all_open_completed' => false, 'votes_until_next_hint' => 5],
    'Five votes unlock 1 bonus hint'
);
expectChristmasResult(
    calculatePhotoBonusHints(3, 3, 0, 5),
    ['earned_bonus_hints' => 1, 'all_open_completed' => true, 'votes_until_next_hint' => 2],
    'Completing all open duels grants an immediate bonus hint even under 5 votes'
);
expectChristmasResult(
    calculatePhotoBonusHints(60, 4, 0, 5, 10)['earned_bonus_hints'],
    10,
    'Earned bonus hints respect maximum cap'
);

// 4. Four Adventslichter builder checks
$lightsInitial = buildChristmasAdventLights([
    'hop_count' => 1,
    'completed' => false,
    'campaign_votes_cast' => 2,
    'all_open_completed' => false,
    'has_holiday_present' => false,
    'has_winter_checkin' => false,
]);
expectChristmasResult(count($lightsInitial), 4, 'Always builds 4 Advent lights');
expectChristmasResult($lightsInitial[0]['lit'], false, 'Elf light requires 3 hops');
expectChristmasResult($lightsInitial[1]['lit'], false, 'Photo jury light requires 5 votes or all open completed');
expectChristmasResult($lightsInitial[2]['lit'], false, 'Lapland light requires workshop discovery');
expectChristmasResult($lightsInitial[3]['lit'], false, 'Winter heart light starts unlit');

$lightsDone = buildChristmasAdventLights([
    'hop_count' => 1,
    'completed' => true,
    'campaign_votes_cast' => 5,
    'all_open_completed' => false,
    'has_holiday_present' => true,
    'has_winter_checkin' => true,
]);
expectChristmasResult(array_column($lightsDone, 'lit'), [true, true, true, true], 'All 4 Advent lights light up when milestones are reached');
expectChristmasResult($lightsDone[3]['bonus_winter_checkin'], true, 'Winter check-in bonus flag is preserved');

// 5. Smart push window, round keys, messages, and cooldown guards
$berlin = new DateTimeZone('Europe/Berlin');
expectChristmasResult(
    isWithinFriendlyPushWindow(new DateTimeImmutable('2026-12-05 16:30:00', $berlin)),
    true,
    '16:30 Berlin is inside friendly push window'
);
expectChristmasResult(
    isWithinFriendlyPushWindow(new DateTimeImmutable('2026-12-05 03:15:00', $berlin)),
    false,
    '03:15 Berlin is outside friendly push window'
);

expectChristmasResult(
    determinePhotoChallengeRoundKey(['status' => 'group_running'], [['id' => 12], ['id' => 11]], []),
    'group_wave_11_12',
    'Group wave key sorts active group IDs deterministically'
);
expectChristmasResult(
    determinePhotoChallengeRoundKey(['status' => 'ko_running'], [], [['round' => 2, 'bracket_type' => 'main'], ['round' => 3, 'bracket_type' => 'third_place']]),
    'ko_round_2',
    'KO round key tracks main bracket round'
);

$xmasMsg = buildPhotoChallengePushMessage('Winter-Eis 2026', 'ko_running', 3, new DateTimeImmutable('2026-12-10 17:00:00', $berlin));
expectChristmasTrue(strpos($xmasMsg, 'Weihnachtswichtel') !== false && strpos($xmasMsg, '3 offene Stimmen') !== false, 'Christmas photo challenge push mentions elf bonus and open vote count');

expectChristmasResult(
    shouldSendRecurringPushToUser(['opt_in' => true, 'already_sent' => false, 'remaining_votes' => 0, 'hours_since_last_push' => null], 120),
    false,
    'Users with 0 remaining votes are never pushed'
);
expectChristmasResult(
    shouldSendRecurringPushToUser(['opt_in' => true, 'already_sent' => false, 'remaining_votes' => 4, 'hours_since_last_push' => 72], 120),
    false,
    'Users pushed within 120h cooldown are skipped'
);
expectChristmasResult(
    shouldSendRecurringPushToUser(['opt_in' => true, 'already_sent' => false, 'remaining_votes' => 4, 'hours_since_last_push' => 130], 120),
    true,
    'Eligible user past 120h cooldown with open votes receives push'
);
expectChristmasResult(resolveChristmasCampaignMilestone('2026-12-09'), 'story_launch', 'Dec 9 triggers story_launch milestone');
expectChristmasResult(resolveChristmasCampaignMilestone('2026-12-17'), 'mid_advent', 'Dec 17 triggers mid_advent milestone');
expectChristmasResult(resolveChristmasCampaignMilestone('2026-12-22'), 'story_finale', 'Dec 22 triggers story_finale milestone');
expectChristmasResult(resolveChristmasCampaignMilestone('2026-12-24'), 'present', 'Dec 24 triggers present milestone');
expectChristmasResult(resolveChristmasCampaignMilestone('2026-12-14'), null, 'Dec 14 has no Christmas campaign push milestone');

// 6. Christmas elf quiz checks
$quizPool = getChristmasQuizQuestionPool();
expectChristmasTrue(count($quizPool) >= 40, 'Quiz pool has at least 40 questions');
foreach ($quizPool as $qId => $q) {
    expectChristmasResult(count($q['options'] ?? []), 4, "Quiz {$qId} has 4 options");
    $ci = $q['correct_index'] ?? -1;
    expectChristmasTrue(is_int($ci) && $ci >= 0 && $ci <= 3, "Quiz {$qId} has valid correct_index");
    expectChristmasTrue(!empty(trim((string)($q['fun_fact'] ?? ''))), "Quiz {$qId} has non-empty fun_fact");
    $combined = strtolower($q['question'] . ' ' . implode(' ', $q['options']) . ' ' . $q['fun_fact']);
    expectChristmasTrue(strpos($combined, 'rovaniemi') === false, "Quiz {$qId} does not spoil workshop city Rovaniemi");
}

$firstQuiz = selectNextChristmasQuizQuestion(42, [], 0);
$clientQuiz = sanitizeQuizForClient($firstQuiz);
expectChristmasTrue(!array_key_exists('correct_index', $clientQuiz), 'Client quiz payload never leaks correct_index');
expectChristmasTrue(!array_key_exists('fun_fact', $clientQuiz), 'Client quiz payload omits fun_fact until answered');

$allIdsExceptLast = array_slice(array_keys($quizPool), 0, count($quizPool) - 1);
$remainingId = array_keys($quizPool)[count($quizPool) - 1];
$selectedRemaining = selectNextChristmasQuizQuestion(42, $allIdsExceptLast, 5);
expectChristmasResult($selectedRemaining['id'], $remainingId, 'Quiz selector avoids already asked IDs');

$correctIdx = (int)$firstQuiz['correct_index'];
$wrongIdx = ($correctIdx + 1) % 4;
$rightEval = evaluateChristmasQuizAnswer($firstQuiz['id'], $correctIdx, 42, [], 0);
$wrongEval = evaluateChristmasQuizAnswer($firstQuiz['id'], $wrongIdx, 42, [], 0);
expectChristmasResult($rightEval['is_correct'], true, 'Correct answer evaluates as true');
expectChristmasResult($wrongEval['is_correct'], false, 'Wrong answer evaluates as false');
expectChristmasResult($wrongEval['correct_option'], $firstQuiz['options'][$correctIdx], 'Evaluation exposes correct option text');

// 7. Auto-relocation checks for far away / Chemnitz race-condition fix
$chemnitzTarget = ['shop_id' => 1, 'name' => 'Chemnitz', 'lat' => 50.8337, 'lng' => 12.9192];
$berlinCenter = ['lat' => 52.52, 'lng' => 13.405];
$nearbyChemnitzCenter = ['lat' => 50.85, 'lng' => 12.95];
expectChristmasResult(
    shouldRelocateChristmasElf($chemnitzTarget, $berlinCenter, true, false, 60.0),
    true,
    'Elf relocates when > 60 km away from current map center'
);
expectChristmasResult(
    shouldRelocateChristmasElf($chemnitzTarget, $nearbyChemnitzCenter, true, false, 60.0),
    false,
    'Elf stays put when within 60 km of map center'
);
expectChristmasResult(
    shouldRelocateChristmasElf($chemnitzTarget, $nearbyChemnitzCenter, false, true, 60.0),
    true,
    'Elf relocates when force_relocate is true'
);
expectChristmasResult(
    shouldRelocateChristmasElf(null, $nearbyChemnitzCenter, false, false, 60.0),
    true,
    'Elf spawns when current_target is null'
);

// 8. Workshop gating checks
expectChristmasResult(
    isChristmasWorkshopUnlocked(['completed_at' => null], 0, 5, $config),
    false,
    'Workshop remains locked before Stage 1 is finished'
);
expectChristmasResult(
    isChristmasWorkshopUnlocked(['completed_at' => null], 1, 2, $config),
    false,
    'Workshop remains locked with Stage 1 done but under 3 hints'
);
expectChristmasResult(
    isChristmasWorkshopUnlocked(['completed_at' => null], 1, 3, $config),
    true,
    'Workshop unlocks once Stage 1 is completed and at least 3 hints collected'
);
expectChristmasResult(
    isChristmasWorkshopUnlocked(['completed_at' => '2026-12-06 10:00:00'], 0, 0, $config),
    true,
    'Workshop stays unlocked for players who discovered it before the update'
);

// 9. Multi-day 6-stage puzzle anti-spoiler, date-gating, and catch-up checks
$dec08 = new DateTimeImmutable('2026-12-08 18:00:00', $berlin);
$initialStory = buildChristmasStoryPayload([
    'story_stage' => 0,
    'story_state_json' => json_encode(['stage1_quiz_correct' => 1]),
    'completed_at' => null,
    'finale_completed_at' => null,
], ['campaign_votes_cast' => 0, 'all_open_completed' => false], $config, $dec08);
expectChristmasResult($initialStory['active_secret_station'], null, 'Secret station 1 stays hidden until 2 quizzes solved');
expectChristmasResult($initialStory['active_stage']['stage_number'], 1, 'Stage 1 is active on Dec 8');

$stage1StationReady = buildChristmasStoryPayload([
    'story_stage' => 0,
    'story_state_json' => json_encode(['stage1_quiz_correct' => 2]),
    'completed_at' => null,
    'finale_completed_at' => null,
], ['campaign_votes_cast' => 0, 'all_open_completed' => false], $config, $dec08);
expectChristmasResult($stage1StationReady['active_secret_station']['id'], 'station_1_sapporo', 'Secret station 1 unlocks after 2 quizzes');

// Verify all 3 secret ingredient stations are far away (> 2000 km) from Rovaniemi workshop
$workshopLat = (float)$config['workshop_location']['lat'];
$workshopLng = (float)$config['workshop_location']['lng'];
foreach ([1, 3, 5] as $stationStageNum) {
    $stageDef = getChristmasStoryStageByNumber($stationStageNum);
    $st = $stageDef['secret_station'] ?? null;
    expectChristmasTrue(is_array($st), "Stage {$stationStageNum} defines a secret station");
    expectChristmasResult((int)$st['min_zoom'], 3, "Station {$st['id']} uses min_zoom 3 for world-map discoverability");
    expectChristmasTrue(!empty($st['extra_clue']), "Station {$st['id']} provides a progressive extra_clue");
    $distKm = approximateDistanceKm($workshopLat, $workshopLng, (float)$st['lat'], (float)$st['lng']);
    expectChristmasTrue($distKm > 2000.0, "Station {$st['id']} is at least 2000 km away from Rovaniemi ({$distKm} km)");
}

$dec17 = new DateTimeImmutable('2026-12-17 12:00:00', $berlin);
$latecomerStory = buildChristmasStoryPayload([
    'story_stage' => 1,
    'story_state_json' => null,
    'completed_at' => null,
    'finale_completed_at' => null,
], ['campaign_votes_cast' => 0, 'all_open_completed' => false], $config, $dec17);
expectChristmasResult($latecomerStory['active_stage']['stage_number'], 2, 'Latecomer immediately plays Stage 2 on Dec 17 without waiting');
expectChristmasResult($latecomerStory['stages_summary'][3]['date_unlocked'], true, 'Stage 4 (Dec 16) is already date-unlocked on Dec 17 for catch-up');
expectChristmasResult($latecomerStory['stages_summary'][4]['date_unlocked'], false, 'Stage 5 (Dec 19) remains date-locked on Dec 17');

$dec13 = new DateTimeImmutable('2026-12-13 12:00:00', $berlin);
$stage3Locked = buildChristmasStoryPayload([
    'story_stage' => 2,
    'story_state_json' => json_encode(['stage3_quiz_correct' => 1]),
    'completed_at' => null,
    'finale_completed_at' => null,
], ['campaign_votes_cast' => 2, 'all_open_completed' => false], $config, $dec13);
expectChristmasResult($stage3Locked['active_secret_station'], null, 'Secret station 2 stays hidden until 3 votes or 2 fallback quizzes');

$stage3Unlocked = buildChristmasStoryPayload([
    'story_stage' => 2,
    'story_state_json' => json_encode(['stage3_quiz_correct' => 0]),
    'completed_at' => null,
    'finale_completed_at' => null,
], ['campaign_votes_cast' => 3, 'all_open_completed' => false], $config, $dec13);
expectChristmasResult($stage3Unlocked['active_secret_station']['id'], 'station_2_patagonia', 'Secret station 2 unlocks with 3 photo votes');

// 10. Puzzle answer evaluators
expectChristmasResult(evaluateChristmasStage2Codeword(' Stern-Anis '), true, 'Stage 2 accepts Sternanis');
expectChristmasResult(evaluateChristmasStage2Codeword('Zimt'), false, 'Stage 2 rejects wrong codeword');
expectChristmasResult(evaluateChristmasStage4Logic(2), true, 'Stage 4 accepts Nisse');
expectChristmasResult(evaluateChristmasStage4Logic(0), false, 'Stage 4 rejects wrong elf');
expectChristmasResult(evaluateChristmasStage5Choice(1), true, 'Stage 5 accepts Alaska');
expectChristmasResult(
    evaluateChristmasStage6RecipeOrder(['glacier_milk', 'polar_vanilla', 'star_cinnamon', 'aurora_caramel', 'snow_mint']),
    true,
    'Stage 6 accepts exact rhyme order'
);
expectChristmasResult(
    evaluateChristmasStage6RecipeOrder(['polar_vanilla', 'glacier_milk', 'star_cinnamon', 'aurora_caramel', 'snow_mint']),
    false,
    'Stage 6 rejects wrong ingredient order'
);
expectChristmasResult(
    countChristmasStage6CorrectPositions(['polar_vanilla', 'glacier_milk', 'star_cinnamon', 'aurora_caramel', 'snow_mint']),
    3,
    'Stage 6 partial feedback counts 3 matching positions when first two swapped'
);
expectChristmasTrue(
    strpos(getChristmasStage4FeedbackForWrongChoice(1), 'Lumi') !== false,
    'Stage 4 wrong choice feedback references Lumi clue specifically'
);

// 11. Collected hints logbook deduplication & legacy migration
$logbook = [];
$logbook = appendChristmasCollectedHint($logbook, ['text' => 'Der Wichtel flitzt nach Westen.', 'strength' => 'direction'], 'quiz');
expectChristmasResult(count($logbook), 0, 'Direction hints are excluded from workshop hint logbook');

$logbook = appendChristmasCollectedHint($logbook, ['text' => 'Tipp in Finnland.', 'strength' => 'medium'], 'quiz');
$logbook = appendChristmasCollectedHint($logbook, ['text' => 'Tipp in Finnland.', 'strength' => 'medium'], 'daily');
$logbook = appendChristmasCollectedHint($logbook, ['text' => 'Am Polarkreis.', 'strength' => 'strong'], 'photo');
expectChristmasResult(count($logbook), 2, 'Duplicate workshop hints are deduplicated in logbook');

$migrated = resolveChristmasCollectedHintsFromRow([
    'collected_hints_json' => null,
    'last_hint_json' => json_encode(['text' => 'Alt-Tipp aus last_hint_json', 'strength' => 'soft']),
]);
expectChristmasResult(count($migrated), 1, 'Legacy last_hint_json seeds collected_hints automatically');

echo "Christmas campaign PHP tests passed\n";
