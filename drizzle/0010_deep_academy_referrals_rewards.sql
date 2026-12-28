ALTER TABLE payments ADD COLUMN discount_source TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS referral_profiles (
  user_id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS referral_visits (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  referrer_id TEXT NOT NULL,
  visitor_key TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE(code, visitor_key)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS referrals (
  id TEXT PRIMARY KEY,
  referrer_id TEXT NOT NULL,
  referred_user_id TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  status TEXT NOT NULL DEFAULT 'registered',
  admin_status TEXT NOT NULL DEFAULT 'none',
  payment_id TEXT NOT NULL DEFAULT '',
  review_note TEXT NOT NULL DEFAULT '',
  approved_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS referral_rewards (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  round INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'available',
  chosen_level TEXT NOT NULL DEFAULT '',
  subscription_id TEXT NOT NULL DEFAULT '',
  payment_id TEXT NOT NULL DEFAULT '',
  refund_amount INTEGER,
  currency TEXT NOT NULL DEFAULT 'SDG',
  admin_note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  redeemed_at INTEGER,
  updated_at INTEGER NOT NULL,
  UNIQUE(user_id, round)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS deep_progress (
  user_id TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0,
  best_score INTEGER NOT NULL DEFAULT 0,
  total_questions INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  project_text TEXT NOT NULL DEFAULT '',
  project_score INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(user_id, lesson_id)
);
