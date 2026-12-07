CREATE TABLE IF NOT EXISTS push_identity (
  id INT PRIMARY KEY, publicKey VARCHAR(100) NOT NULL, privateKey VARCHAR(64) NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS push_devices (
  id CHAR(64) PRIMARY KEY, sessionId VARCHAR(32) NOT NULL, endpoint TEXT NOT NULL,
  p256dh VARCHAR(100) NOT NULL, auth VARCHAR(32) NOT NULL,
  FOREIGN KEY (sessionId) REFERENCES account_sessions(id) ON DELETE CASCADE
);
