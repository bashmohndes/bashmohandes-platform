ALTER TABLE users ADD COLUMN email_verification_status TEXT NOT NULL DEFAULT 'verified';
--> statement-breakpoint
ALTER TABLE users ADD COLUMN email_verified_at INTEGER;
--> statement-breakpoint
ALTER TABLE users ADD COLUMN terms_accepted_at INTEGER;
--> statement-breakpoint
ALTER TABLE users ADD COLUMN terms_version TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
UPDATE users SET email_verification_status = 'verified', email_verified_at = COALESCE(email_verified_at, created_at);
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN invoice_number TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN original_amount INTEGER;
--> statement-breakpoint
UPDATE payments SET invoice_number = 'INV-' || upper(substr(id, 1, 8)) WHERE invoice_number = '';
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS payments_invoice_number_idx ON payments(invoice_number) WHERE invoice_number <> '';
--> statement-breakpoint
CREATE TABLE auth_otps (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  purpose TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  consumed_at INTEGER,
  delivery_status TEXT NOT NULL DEFAULT 'queued_not_configured',
  delivery_error TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  last_sent_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX auth_otps_user_purpose_idx ON auth_otps(user_id, purpose, created_at);
--> statement-breakpoint
CREATE TABLE auth_attempts (
  id TEXT PRIMARY KEY,
  key_hash TEXT NOT NULL,
  kind TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  window_started_at INTEGER NOT NULL,
  last_attempt_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX auth_attempts_key_kind_idx ON auth_attempts(key_hash, kind);
--> statement-breakpoint
CREATE TABLE student_profiles (
  user_id TEXT PRIMARY KEY,
  country TEXT NOT NULL DEFAULT '',
  whatsapp TEXT NOT NULL DEFAULT '',
  field TEXT NOT NULL DEFAULT '',
  faculty_id TEXT NOT NULL DEFAULT '',
  faculty_name TEXT NOT NULL DEFAULT '',
  department_id TEXT NOT NULL DEFAULT '',
  department_name TEXT NOT NULL DEFAULT '',
  specialization_id TEXT NOT NULL DEFAULT '',
  specialization_name TEXT NOT NULL DEFAULT '',
  study_level TEXT NOT NULL DEFAULT '',
  completed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE registration_journeys (
  user_id TEXT PRIMARY KEY,
  step TEXT NOT NULL DEFAULT 'verify_email',
  academy TEXT NOT NULL DEFAULT '',
  level TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'SDG',
  payment_id TEXT NOT NULL DEFAULT '',
  subscription_id TEXT NOT NULL DEFAULT '',
  manual_verification_requested_at INTEGER,
  completed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
