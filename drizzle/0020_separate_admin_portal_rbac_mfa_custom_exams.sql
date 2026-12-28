ALTER TABLE users ADD COLUMN mfa_secret TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE sessions ADD COLUMN scope TEXT NOT NULL DEFAULT 'public';
--> statement-breakpoint
ALTER TABLE sessions ADD COLUMN mfa_verified_at INTEGER;
--> statement-breakpoint
ALTER TABLE level_configs ADD COLUMN is_published INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE level_configs ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE support_tickets ADD COLUMN assigned_to TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE support_tickets ADD COLUMN priority TEXT NOT NULL DEFAULT 'normal';
--> statement-breakpoint
ALTER TABLE staff_roles ADD COLUMN permissions_json TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE custom_exams (
  id TEXT PRIMARY KEY,
  title_ar TEXT NOT NULL,
  title_en TEXT NOT NULL DEFAULT '',
  academy TEXT NOT NULL DEFAULT 'basic',
  level TEXT NOT NULL DEFAULT 'A1',
  description TEXT NOT NULL DEFAULT '',
  duration_minutes INTEGER NOT NULL DEFAULT 30,
  pass_mark INTEGER NOT NULL DEFAULT 60,
  max_attempts INTEGER NOT NULL DEFAULT 1,
  starts_at INTEGER,
  ends_at INTEGER,
  status TEXT NOT NULL DEFAULT 'draft',
  created_by TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE custom_exam_questions (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'mcq',
  prompt TEXT NOT NULL,
  options_json TEXT NOT NULL DEFAULT '[]',
  correct_index INTEGER NOT NULL DEFAULT 0,
  points INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE custom_exam_attempts (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  answers_json TEXT NOT NULL DEFAULT '{}',
  score INTEGER NOT NULL DEFAULT 0,
  total_points INTEGER NOT NULL DEFAULT 0,
  passed INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'graded',
  essay_score INTEGER,
  review_note TEXT NOT NULL DEFAULT '',
  reviewed_by TEXT NOT NULL DEFAULT '',
  started_at INTEGER NOT NULL,
  submitted_at INTEGER
);
--> statement-breakpoint
CREATE INDEX idx_custom_exam_questions_exam ON custom_exam_questions (exam_id, sort_order);
--> statement-breakpoint
CREATE INDEX idx_custom_exam_attempts_exam_user ON custom_exam_attempts (exam_id, user_id);
--> statement-breakpoint
CREATE INDEX idx_sessions_scope_user ON sessions (scope, user_id);
