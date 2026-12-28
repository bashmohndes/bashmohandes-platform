ALTER TABLE users ADD COLUMN email_opt_in INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE users ADD COLUMN sms_opt_in INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE users ADD COLUMN whatsapp_opt_in INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN method_id TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN method_name TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN currency TEXT NOT NULL DEFAULT 'SDG';
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN amount INTEGER;
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN coupon_code TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN discount_percent INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN discount_amount INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN gateway_reference TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN verification_status TEXT NOT NULL DEFAULT 'manual_review';
--> statement-breakpoint
CREATE TABLE payment_methods (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'custom',
  scope TEXT NOT NULL DEFAULT 'sudan',
  account_name TEXT NOT NULL DEFAULT '',
  account_number TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL DEFAULT '',
  qr_blob_key TEXT,
  currency TEXT NOT NULL DEFAULT 'SDG',
  country_scope TEXT NOT NULL DEFAULT '',
  verification_mode TEXT NOT NULL DEFAULT 'manual',
  gateway_status TEXT NOT NULL DEFAULT 'not_configured',
  is_active INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE level_prices (
  id TEXT PRIMARY KEY,
  level TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'SDG',
  country TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX level_prices_unique ON level_prices (level, currency, country);
--> statement-breakpoint
CREATE TABLE coupons (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  percent INTEGER NOT NULL,
  max_discount_amount INTEGER,
  currency TEXT NOT NULL DEFAULT 'SDG',
  eligible_levels TEXT NOT NULL DEFAULT '',
  source_level TEXT NOT NULL DEFAULT '',
  combinable INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  expires_at INTEGER NOT NULL,
  used_payment_id TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE platform_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE TABLE notification_templates (
  event_key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  channels TEXT NOT NULL DEFAULT 'in_app',
  enabled INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE notification_deliveries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  event_key TEXT NOT NULL DEFAULT 'info',
  channel TEXT NOT NULL DEFAULT 'in_app',
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'delivered',
  attempts INTEGER NOT NULL DEFAULT 1,
  dedupe_key TEXT NOT NULL DEFAULT '',
  error TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  last_attempt_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX notification_deliveries_dedupe ON notification_deliveries (dedupe_key);
--> statement-breakpoint
CREATE TABLE assessments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'A1',
  kind TEXT NOT NULL,
  prompt TEXT NOT NULL DEFAULT '',
  answer_text TEXT NOT NULL DEFAULT '',
  rubric_json TEXT NOT NULL DEFAULT '{}',
  feedback TEXT NOT NULL DEFAULT '',
  overall_score INTEGER,
  basis TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE exam_attempt_details (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  level TEXT NOT NULL,
  score INTEGER NOT NULL,
  total INTEGER NOT NULL,
  passed INTEGER NOT NULL DEFAULT 0,
  breakdown_json TEXT NOT NULL DEFAULT '{}',
  answers_json TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE gateway_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'received',
  verified INTEGER NOT NULL DEFAULT 0,
  summary TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
