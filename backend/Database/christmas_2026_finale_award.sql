-- Bonus-Award Level 5 für das Lösen des 6-Etappen-Weihnachtsrätsels 2026
-- („Die eingefrorene Weihnachts-Eismaschine“).
-- Referenziert in backend/lib/seasonal_campaigns.php (finale_award_level = 5, award_id = 54).

INSERT INTO `award_levels` (`award_id`, `level`, `threshold`, `icon_path`, `title_de`, `description_de`, `ep`)
VALUES (
  54,
  5,
  1,
  'uploads/awards/christmas_2026_finale.png',
  'Retter des Weihnachts-Eises 2026',
  'Du hast alle 6 Etappen rund um die eingefrorene Weihnachts-Eismaschine gelöst und die geheime Winter-Rezeptur in Lappland gestartet!',
  250
)
ON DUPLICATE KEY UPDATE
  `title_de` = VALUES(`title_de`),
  `description_de` = VALUES(`description_de`),
  `ep` = VALUES(`ep`);
