CREATE TABLE homework_submissions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  level TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'in_progress',
  score INTEGER,
  objective_score INTEGER,
  writing_score INTEGER,
  speaking_score INTEGER,
  answers_json TEXT NOT NULL DEFAULT '{}',
  skill_scores_json TEXT NOT NULL DEFAULT '{}',
  feedback TEXT NOT NULL DEFAULT '',
  writing_text TEXT NOT NULL DEFAULT '',
  speaking_transcript TEXT NOT NULL DEFAULT '',
  file_blob_key TEXT,
  file_name TEXT NOT NULL DEFAULT '',
  attempts INTEGER NOT NULL DEFAULT 0,
  reviewed_by TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX homework_user_lesson ON homework_submissions (user_id, lesson_id);
--> statement-breakpoint
CREATE TABLE level_enrollments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  level TEXT NOT NULL,
  subscription_id TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'studying',
  starts_at INTEGER NOT NULL,
  academic_days INTEGER NOT NULL DEFAULT 30,
  expected_finish_at INTEGER NOT NULL,
  prep_starts_at INTEGER,
  exam_opens_at INTEGER,
  exam_deadline_at INTEGER,
  supplementary_until INTEGER,
  supplementary_waived INTEGER NOT NULL DEFAULT 0,
  exam_attempts INTEGER NOT NULL DEFAULT 0,
  last_exam_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX enrollment_user_level ON level_enrollments (user_id, level);
--> statement-breakpoint
CREATE TABLE exam_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  level TEXT NOT NULL,
  seed TEXT NOT NULL,
  attempt_type TEXT NOT NULL DEFAULT 'first',
  status TEXT NOT NULL DEFAULT 'in_progress',
  started_at INTEGER NOT NULL,
  deadline_at INTEGER NOT NULL,
  submitted_at INTEGER,
  answers_json TEXT NOT NULL DEFAULT '{}',
  section_scores_json TEXT NOT NULL DEFAULT '{}',
  report_json TEXT NOT NULL DEFAULT '{}',
  total_score INTEGER,
  passed INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE admin_room_messages (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL DEFAULT 'info',
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  related_user_id TEXT NOT NULL DEFAULT '',
  related_payment_id TEXT NOT NULL DEFAULT '',
  related_level TEXT NOT NULL DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0,
  is_note INTEGER NOT NULL DEFAULT 0,
  parent_id TEXT NOT NULL DEFAULT '',
  dedupe_key TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE lesson_overrides (
  lesson_id TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 1,
  minutes_override INTEGER,
  title_ar_override TEXT NOT NULL DEFAULT '',
  goal_override TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
ALTER TABLE payments ADD COLUMN purpose TEXT NOT NULL DEFAULT 'level';
