CREATE TABLE whatsapp_consents (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'refused',
  scope TEXT NOT NULL DEFAULT '',
  phone_norm TEXT NOT NULL DEFAULT '',
  phone_display TEXT NOT NULL DEFAULT '',
  phone_verified INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'preferences',
  text_version TEXT NOT NULL DEFAULT '1',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX whatsapp_consents_user_idx ON whatsapp_consents (user_id, created_at);
--> statement-breakpoint
CREATE TABLE disclaimer_acknowledgements (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  version TEXT NOT NULL,
  text_snapshot TEXT NOT NULL DEFAULT '',
  acknowledged_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX disclaimer_ack_user_version_idx ON disclaimer_acknowledgements (user_id, version);
--> statement-breakpoint
CREATE TABLE support_ticket_types (
  id TEXT PRIMARY KEY,
  label_ar TEXT NOT NULL,
  label_en TEXT NOT NULL DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE support_tickets (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  student_name TEXT NOT NULL DEFAULT '',
  student_email TEXT NOT NULL DEFAULT '',
  account_ref TEXT NOT NULL DEFAULT '',
  type_id TEXT NOT NULL DEFAULT '',
  type_label TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  attachment_blob_key TEXT,
  attachment_name TEXT NOT NULL DEFAULT '',
  attachment_mime TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new',
  email_status TEXT NOT NULL DEFAULT 'queued_no_official_email',
  email_to TEXT NOT NULL DEFAULT '',
  ack_email_status TEXT NOT NULL DEFAULT 'queued_provider_unverified',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_reply_at INTEGER
);
--> statement-breakpoint
CREATE INDEX support_tickets_user_idx ON support_tickets (user_id, created_at);
--> statement-breakpoint
CREATE INDEX support_tickets_status_idx ON support_tickets (status, created_at);
--> statement-breakpoint
CREATE TABLE support_ticket_messages (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL,
  sender TEXT NOT NULL DEFAULT 'student',
  author_name TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX support_ticket_messages_ticket_idx ON support_ticket_messages (ticket_id, created_at);
