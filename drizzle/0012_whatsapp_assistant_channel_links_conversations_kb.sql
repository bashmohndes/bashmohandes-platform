CREATE TABLE whatsapp_links (
  user_id TEXT PRIMARY KEY,
  phone_norm TEXT NOT NULL DEFAULT '',
  phone_display TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  verify_code_hash TEXT NOT NULL DEFAULT '',
  code_expires_at INTEGER,
  attempts INTEGER NOT NULL DEFAULT 0,
  verified_at INTEGER,
  verified_via TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX whatsapp_links_phone_norm_unique ON whatsapp_links (phone_norm) WHERE phone_norm <> '';
--> statement-breakpoint
CREATE TABLE assistant_conversations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT '',
  phone_norm TEXT NOT NULL DEFAULT '',
  channel TEXT NOT NULL DEFAULT 'in_app',
  status TEXT NOT NULL DEFAULT 'open',
  handoff_reason TEXT NOT NULL DEFAULT '',
  last_message_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE assistant_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  direction TEXT NOT NULL DEFAULT 'in',
  sender TEXT NOT NULL DEFAULT 'student',
  body TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL DEFAULT 'general',
  answered INTEGER NOT NULL DEFAULT 1,
  source TEXT NOT NULL DEFAULT '',
  provider_message_id TEXT NOT NULL DEFAULT '',
  delivery_status TEXT NOT NULL DEFAULT 'received',
  error TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE assistant_kb (
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL DEFAULT 'faq',
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  keywords TEXT NOT NULL DEFAULT '',
  auto_answer INTEGER NOT NULL DEFAULT 1,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE whatsapp_events (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'info',
  status TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  error TEXT NOT NULL DEFAULT '',
  provider_ref TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
