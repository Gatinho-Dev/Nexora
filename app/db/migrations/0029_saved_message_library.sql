CREATE TABLE IF NOT EXISTS `saved_message_folders` (
  `id` serial AUTO_INCREMENT NOT NULL,
  `userId` bigint unsigned NOT NULL,
  `name` varchar(64) NOT NULL,
  `color` varchar(16) NOT NULL DEFAULT '#7383FF',
  `position` int NOT NULL DEFAULT 0,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `saved_message_folders_id` PRIMARY KEY(`id`),
  INDEX `smf_user_position_idx` (`userId`,`position`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `saved_messages` (
  `id` serial AUTO_INCREMENT NOT NULL,
  `userId` bigint unsigned NOT NULL,
  `messageId` bigint unsigned NOT NULL,
  `folderId` bigint unsigned,
  `tags` json NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `saved_messages_id` PRIMARY KEY(`id`),
  CONSTRAINT `sm_user_message_uniq` UNIQUE(`userId`,`messageId`),
  INDEX `sm_user_folder_idx` (`userId`,`folderId`,`id`)
);
