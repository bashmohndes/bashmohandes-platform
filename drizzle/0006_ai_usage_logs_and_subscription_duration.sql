ALTER TABLE subscriptions ADD COLUMN duration_days INTEGER;
--> statement-breakpoint
CREATE TABLE ai_usage_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT 'rules',
  status TEXT NOT NULL DEFAULT 'ok',
  error TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
