CREATE TABLE IF NOT EXISTS points_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  points INTEGER NOT NULL,
  reason TEXT NOT NULL,
  ref_id TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);
INSERT INTO platform_settings (key, value) VALUES
  ('offer_welcome_percent','50'),('offer_welcome_days','18'),
  ('offer_welcome_validity_days','18'),('offer_post_percent','0')
ON CONFLICT(key) DO UPDATE SET value = excluded.value;
