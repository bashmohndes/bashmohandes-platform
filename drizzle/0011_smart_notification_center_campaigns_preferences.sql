CREATE TABLE notification_preferences (
  user_id TEXT PRIMARY KEY,
  educational INTEGER NOT NULL DEFAULT 1,
  subscription_payment INTEGER NOT NULL DEFAULT 1,
  announcements_offers INTEGER NOT NULL DEFAULT 1,
  marketing INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE notification_campaigns (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'announcement',
  channels TEXT NOT NULL DEFAULT 'in_app',
  target_type TEXT NOT NULL DEFAULT 'all',
  target_value TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  scheduled_at INTEGER,
  total_recipients INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL DEFAULT 'admin',
  dedupe_key TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  sent_at INTEGER,
  stopped_at INTEGER
);
--> statement-breakpoint
CREATE TABLE password_resets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
ALTER TABLE notification_deliveries ADD COLUMN category TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE notification_deliveries ADD COLUMN campaign_id TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE notification_deliveries ADD COLUMN recipient_name TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE notification_deliveries ADD COLUMN recipient_contact TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE notification_deliveries ADD COLUMN scheduled_at INTEGER;
--> statement-breakpoint
ALTER TABLE notification_deliveries ADD COLUMN next_retry_at INTEGER;
--> statement-breakpoint
ALTER TABLE notification_deliveries ADD COLUMN provider_ref TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE notification_templates ADD COLUMN category TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE notification_templates ADD COLUMN whatsapp_template_name TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE notifications ADD COLUMN category TEXT NOT NULL DEFAULT '';
