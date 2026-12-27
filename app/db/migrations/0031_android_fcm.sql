CREATE TABLE IF NOT EXISTS `android_devices` (
  `sessionId` VARCHAR(32) PRIMARY KEY,
  `ticket` CHAR(64) UNIQUE,
  `until` TIMESTAMP NULL,
  `secret` CHAR(64) UNIQUE,
  `token` VARCHAR(1024),
  `answer` CHAR(64),
  `callId` VARCHAR(36),
  FOREIGN KEY (`sessionId`) REFERENCES `account_sessions`(`id`) ON DELETE CASCADE
);
