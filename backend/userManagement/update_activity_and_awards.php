<?php
require_once __DIR__ . '/../lib/streaks.php';
require_once  __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/../lib/levelsystem.php';
require_once __DIR__ . '/../evaluators/ReferredUsersEvaluator.php';
require_once __DIR__ . '/../evaluators/CountryVisitEvaluator.php';
require_once __DIR__ . '/../evaluators/CommentCountEvaluator.php';
require_once __DIR__ . '/../evaluators/ReviewCountEvaluator.php';
require_once __DIR__ . '/../evaluators/WeekStreakEvaluator.php';
require_once __DIR__ . '/../evaluators/IcePortionsPerWeekEvaluator.php';
require_once __DIR__ . '/../evaluators/DetailedCheckinEvaluator.php';
require_once __DIR__ . '/../evaluators/DetailedCheckinCountEvaluator.php';
require_once __DIR__ . '/../evaluators/StammkundeEvaluator.php';
require_once __DIR__ . '/../evaluators/OeffisCountEvaluator.php';
require_once __DIR__ . '/../evaluators/EPR2025Evaluator.php';
require_once __DIR__ . '/../evaluators/TheTasteOfChemnitzEvaluator.php';
require_once __DIR__ . '/../evaluators/PhotoChallengeWinnerEvaluator.php';
require_once __DIR__ . '/../evaluators/IceShopOneByOneEvaluator.php';
require_once __DIR__ . '/../evaluators/ChallengeCountEvaluator.php';
require_once __DIR__ . '/../evaluators/TeamChallengeCountEvaluator.php';
require_once __DIR__ . '/../evaluators/IceSeasonEvaluator.php';
require_once __DIR__ . '/../evaluators/GroupCheckinEvaluator.php';
require_once __DIR__ . '/../evaluators/MultipleVehicleEvaluator.php';
require_once __DIR__ . '/../evaluators/SeasonalPresentEvaluator.php';
require_once __DIR__ . '/../evaluators/MembershipYearsEvaluator.php';
require_once __DIR__ . '/../evaluators/FavoriteShopCountEvaluator.php';
require_once __DIR__ . '/../evaluators/ProfileAvatarEvaluator.php';
require_once __DIR__ . '/../evaluators/SummerCampaignEvaluator.php';
require_once __DIR__ . '/../evaluators/SummerQrCountEvaluator.php';
require_once __DIR__ . '/../evaluators/TourDeGlaceAwardEvaluator.php';
require_once __DIR__ . '/../lib/auth.php';
require_once __DIR__ . '/../lib/award_grants.php';
require_once __DIR__ . '/../lib/christmas_campaign.php';

$authData = requireAuth($pdo);
$currentUserId = (int)$authData['user_id'];
 
try {
    ensureAwardShownAtColumn($pdo);
    // Nutzer-ID prüfen
    if ($currentUserId <= 0) {
        http_response_code(400);
        echo json_encode(['error' => 'Keine gültige Nutzer-ID übergeben']);
        exit;
    }
 
    $pdo->beginTransaction();
    streakReconcile($pdo, $currentUserId);
    $pdo->commit();

    // Letzte Aktivität aktualisieren
    $stmt = $pdo->prepare("UPDATE nutzer SET last_active_at = NOW() WHERE id = ?");
    $stmt->execute([$currentUserId]);
 
    // Award-Evaluatoren durchlaufen
    $evaluators = [
        new ReferredUsersEvaluator(),
        new CountryVisitEvaluator(),
        new CommentCountEvaluator(),
        new ReviewCountEvaluator(),
        new WeekStreakEvaluator(),
        new IcePortionsPerWeekEvaluator(),
        new DetailedCheckinEvaluator(),
        new DetailedCheckinCountEvaluator(),
        new StammkundeEvaluator(),
        new OeffisCountEvaluator(),
        new EPR2025Evaluator(),
        new TheTasteOfChemnitzEvaluator(),
        new PhotoChallengeWinnerEvaluator(),
        new IceShopOneByOneEvaluator(),
        new ChallengeCountEvaluator(),
        new TeamChallengeCountEvaluator(),
        new IceSeasonEvaluator(),
        new GroupCheckinEvaluator(),
        new MultipleVehicleEvaluator(),
        new SeasonalPresentEvaluator(),
        new MembershipYearsEvaluator(),
        new FavoriteShopCountEvaluator(),
        new ProfileAvatarEvaluator(),
        new SummerCampaignEvaluator(),
        new SummerQrCountEvaluator(),
        new TourDeGlaceAwardEvaluator(),
        // weitere Evaluatoren können hier ergänzt werden
    ];
 
    $newAwards = [];
    foreach ($evaluators as $evaluator) {
        try {
            $evaluated = $evaluator->evaluate($currentUserId);
            $newAwards = array_merge($newAwards, $evaluated);
        } catch (Exception $e) {
            error_log("Fehler beim Evaluator " . get_class($evaluator) . ": " . $e->getMessage());
        }
    }

    try {
        $newAwards = array_merge($newAwards, reconcileChristmasWorkshopAward($pdo, $currentUserId));
    } catch (Throwable $e) {
        error_log("Fehler bei Weihnachts-Award-Nachberechnung: " . $e->getMessage());
    }

    $newAwards = array_merge($newAwards, getPendingAwardPopups($pdo, $currentUserId));
 
    // Level-Änderung prüfen
    $levelChange = updateUserLevelIfChanged($pdo, $currentUserId);
 
    // JSON-Antwort vorbereiten
    echo json_encode([
        'status' => 'success',
        'new_awards' => $newAwards,
        'level_up' => $levelChange['level_up'] ?? false,
        'new_level' => $levelChange['level_up'] ? $levelChange['new_level'] : null,
        'current_level' => $levelChange['new_level'] ?? null,
        'level_name' => $levelChange['level_up'] ? $levelChange['level_name'] : null
    ]);
 
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'status' => 'error',
        'message' => 'Ein unerwarteter Fehler ist aufgetreten.' . $e->getMessage()
    ]);
}
?>
