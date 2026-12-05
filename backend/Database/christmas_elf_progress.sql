CREATE TABLE IF NOT EXISTS `christmas_elf_progress` (
  `user_id` int NOT NULL,
  `path_json` longtext DEFAULT NULL,
  `current_location_json` longtext DEFAULT NULL,
  `current_index` int NOT NULL DEFAULT '0',
  `hop_count` int NOT NULL DEFAULT '0',
  `workshop_hint_claims` int NOT NULL DEFAULT '0',
  `daily_hint_claims` int NOT NULL DEFAULT '0',
  `photo_vote_hint_claims` int NOT NULL DEFAULT '0',
  `quiz_correct_count` int NOT NULL DEFAULT '0',
  `asked_quiz_ids_json` longtext DEFAULT NULL,
  `last_hint_claimed_on` date DEFAULT NULL,
  `last_hint_json` longtext DEFAULT NULL,
  `completed_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_christmas_elf_progress_user` FOREIGN KEY (`user_id`) REFERENCES `nutzer` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
