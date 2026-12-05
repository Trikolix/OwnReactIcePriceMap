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

// 6. Christmas elf quiz checks
$quizPool = getChristmasQuizQuestionPool();
expectChristmasTrue(count($quizPool) >= 25, 'Quiz pool has at least 25 questions');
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

echo "Christmas campaign PHP tests passed\n";
