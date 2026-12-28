ALTER TABLE users ADD COLUMN mfa_enabled integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE users ADD COLUMN mfa_required integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sessions ADD COLUMN id text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE sessions ADD COLUMN device_label text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE sessions ADD COLUMN last_seen_at integer;
--> statement-breakpoint
UPDATE sessions SET id = token_hash WHERE id = '';
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN received_amount integer;
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN idempotency_key text NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE security_events (
  id text PRIMARY KEY NOT NULL,
  user_id text NOT NULL DEFAULT '',
  actor text NOT NULL DEFAULT '',
  kind text NOT NULL,
  severity text NOT NULL DEFAULT 'info',
  summary text NOT NULL DEFAULT '',
  details text NOT NULL DEFAULT '',
  created_at integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE staff_roles (
  user_id text PRIMARY KEY NOT NULL,
  role text NOT NULL,
  active integer NOT NULL DEFAULT 1,
  granted_by text NOT NULL DEFAULT '',
  reason text NOT NULL DEFAULT '',
  created_at integer NOT NULL,
  updated_at integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE overpayment_refunds (
  id text PRIMARY KEY NOT NULL,
  payment_id text NOT NULL,
  user_id text NOT NULL,
  status text NOT NULL DEFAULT 'new',
  currency text NOT NULL DEFAULT 'SDG',
  due_amount integer NOT NULL,
  claimed_transferred integer NOT NULL,
  verified_transferred integer,
  excess_amount integer NOT NULL,
  refunded_amount integer,
  transfer_reference text NOT NULL DEFAULT '',
  proof_blob_key text,
  proof_name text NOT NULL DEFAULT '',
  admin_proof_blob_key text,
  contact_info text NOT NULL DEFAULT '',
  reject_reason text NOT NULL DEFAULT '',
  admin_note text NOT NULL DEFAULT '',
  reviewed_by text NOT NULL DEFAULT '',
  created_at integer NOT NULL,
  updated_at integer NOT NULL,
  completed_at integer
);
--> statement-breakpoint
CREATE TABLE policy_documents (
  key text PRIMARY KEY NOT NULL,
  title_ar text NOT NULL,
  summary_ar text NOT NULL DEFAULT '',
  body_ar text NOT NULL,
  version text NOT NULL DEFAULT '1',
  requires_ack integer NOT NULL DEFAULT 0,
  ack_label_ar text NOT NULL DEFAULT '',
  updated_by text NOT NULL DEFAULT '',
  updated_at integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE policy_acknowledgements (
  id text PRIMARY KEY NOT NULL,
  user_id text NOT NULL,
  policy_key text NOT NULL,
  version text NOT NULL,
  status text NOT NULL DEFAULT 'accepted',
  ack_at integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE data_requests (
  id text PRIMARY KEY NOT NULL,
  user_id text NOT NULL,
  kind text NOT NULL,
  status text NOT NULL DEFAULT 'new',
  details text NOT NULL DEFAULT '',
  admin_note text NOT NULL DEFAULT '',
  handled_by text NOT NULL DEFAULT '',
  created_at integer NOT NULL,
  updated_at integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE backup_logs (
  id text PRIMARY KEY NOT NULL,
  actor text NOT NULL DEFAULT '',
  kind text NOT NULL DEFAULT 'export',
  size_bytes integer NOT NULL DEFAULT 0,
  checksum text NOT NULL DEFAULT '',
  tables_count integer NOT NULL DEFAULT 0,
  rows_count integer NOT NULL DEFAULT 0,
  note text NOT NULL DEFAULT '',
  created_at integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX idx_payments_idempotency ON payments (user_id, idempotency_key) WHERE idempotency_key <> '';
--> statement-breakpoint
CREATE UNIQUE INDEX idx_refunds_one_active ON overpayment_refunds (payment_id) WHERE status <> 'rejected';
--> statement-breakpoint
CREATE UNIQUE INDEX idx_policy_ack_unique ON policy_acknowledgements (user_id, policy_key, version);
--> statement-breakpoint
CREATE INDEX idx_security_events_created ON security_events (created_at);
--> statement-breakpoint
CREATE INDEX idx_security_events_user ON security_events (user_id, created_at);
--> statement-breakpoint
CREATE INDEX idx_sessions_user ON sessions (user_id);
--> statement-breakpoint
CREATE INDEX idx_payments_user ON payments (user_id, created_at);
--> statement-breakpoint
CREATE INDEX idx_subscriptions_user ON subscriptions (user_id);
--> statement-breakpoint
CREATE INDEX idx_notifications_user ON notifications (user_id, created_at);
--> statement-breakpoint
CREATE INDEX idx_auth_otps_user ON auth_otps (user_id, purpose);
--> statement-breakpoint
CREATE INDEX idx_refunds_user ON overpayment_refunds (user_id, created_at);
--> statement-breakpoint
CREATE INDEX idx_data_requests_user ON data_requests (user_id, created_at);
