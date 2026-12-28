CREATE TABLE users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, phone TEXT NOT NULL DEFAULT '', password_hash TEXT NOT NULL, salt TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'student', requested_role TEXT NOT NULL DEFAULT 'student', age_group TEXT NOT NULL DEFAULT 'adult', country TEXT NOT NULL DEFAULT 'السودان', track TEXT NOT NULL DEFAULT 'adults', level TEXT NOT NULL DEFAULT 'A1', guardian_consent INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'active', created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE user_lesson_progress (
  user_id TEXT NOT NULL, lesson_id TEXT NOT NULL, completed INTEGER NOT NULL DEFAULT 0, best_score INTEGER NOT NULL DEFAULT 0, total_questions INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, lesson_id)
);
--> statement-breakpoint
CREATE TABLE user_card_progress (
  user_id TEXT NOT NULL, word TEXT NOT NULL, known INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, word)
);
--> statement-breakpoint
CREATE TABLE user_activity_days (
  user_id TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (user_id, day)
);
--> statement-breakpoint
CREATE TABLE user_settings (
  user_id TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (user_id, key)
);
--> statement-breakpoint
CREATE TABLE level_configs (
  level TEXT PRIMARY KEY, fee_sdg INTEGER, repeat_fee_sdg INTEGER, duration_days INTEGER NOT NULL DEFAULT 60, grace_days INTEGER NOT NULL DEFAULT 7, pass_mark INTEGER NOT NULL DEFAULT 70, start_date TEXT NOT NULL DEFAULT '', end_date TEXT NOT NULL DEFAULT '', bankak_name TEXT NOT NULL DEFAULT '', bankak_account TEXT NOT NULL DEFAULT '', whatsapp TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE TABLE payments (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, level TEXT NOT NULL, amount_sdg INTEGER, reference TEXT NOT NULL DEFAULT '', receipt_blob_key TEXT, receipt_name TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending', note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, reviewed_at INTEGER
);
--> statement-breakpoint
CREATE TABLE subscriptions (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, level TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', starts_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, grace_until INTEGER NOT NULL, payment_id TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE exam_results (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, level TEXT NOT NULL, exam_type TEXT NOT NULL, score INTEGER NOT NULL, total INTEGER NOT NULL, passed INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE certificates (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, level TEXT NOT NULL, code TEXT NOT NULL, issued_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE term_favorites (
  user_id TEXT NOT NULL, term_id TEXT NOT NULL, PRIMARY KEY (user_id, term_id)
);
--> statement-breakpoint
CREATE TABLE custom_terms (
  id TEXT PRIMARY KEY, field TEXT NOT NULL, subfield TEXT NOT NULL DEFAULT '', term TEXT NOT NULL, ar TEXT NOT NULL, ipa TEXT NOT NULL DEFAULT '', definition TEXT NOT NULL DEFAULT '', explanation TEXT NOT NULL DEFAULT '', example TEXT NOT NULL DEFAULT '', example_ar TEXT NOT NULL DEFAULT '', context TEXT NOT NULL DEFAULT '', related TEXT NOT NULL DEFAULT '', level TEXT NOT NULL DEFAULT 'B1', created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE classes (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, level TEXT NOT NULL DEFAULT 'A1', teacher_id TEXT NOT NULL, teacher_name TEXT NOT NULL DEFAULT '', schedule TEXT NOT NULL DEFAULT '', meeting_link TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE class_members (
  class_id TEXT NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY (class_id, user_id)
);
--> statement-breakpoint
CREATE TABLE attendance (
  id TEXT PRIMARY KEY, class_id TEXT NOT NULL, user_id TEXT NOT NULL, day TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'present', note TEXT NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE TABLE assignments (
  id TEXT PRIMARY KEY, class_id TEXT NOT NULL DEFAULT '', title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', due_day TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL, created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE submissions (
  id TEXT PRIMARY KEY, assignment_id TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '', user_id TEXT NOT NULL, text_body TEXT NOT NULL, grade INTEGER, feedback TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'submitted', created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE notifications (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT 'info', is_read INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE audit_log (
  id TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, details TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
);
