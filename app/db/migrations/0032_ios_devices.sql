CREATE TABLE ios_devices (
  token VARCHAR(200) PRIMARY KEY,
  sessionId VARCHAR(32) NOT NULL,
  kind VARCHAR(8) NOT NULL,
  FOREIGN KEY (sessionId) REFERENCES account_sessions(id) ON DELETE CASCADE,
  UNIQUE KEY ios_session_kind (sessionId, kind)
);
