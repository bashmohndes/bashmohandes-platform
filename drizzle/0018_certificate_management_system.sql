ALTER TABLE certificates ADD COLUMN kind TEXT NOT NULL DEFAULT 'level';
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN status TEXT NOT NULL DEFAULT 'valid';
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN student_name TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN academy_ar TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN academy_en TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN course_ar TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN course_en TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN level_ar TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN level_en TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN score INTEGER;
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN started_at INTEGER;
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN completed_at INTEGER;
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN issue_source TEXT NOT NULL DEFAULT 'auto';
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN issued_by TEXT NOT NULL DEFAULT 'system';
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN issue_reason TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN template_version INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN revoked_at INTEGER;
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN revoked_by TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN revoke_reason TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN supersedes_id TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE certificates ADD COLUMN superseded_by_id TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE certificate_requirements (
  level TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 1,
  require_lessons INTEGER NOT NULL DEFAULT 1,
  lessons_percent INTEGER NOT NULL DEFAULT 100,
  require_homework INTEGER NOT NULL DEFAULT 1,
  homework_percent INTEGER NOT NULL DEFAULT 100,
  require_final_exam INTEGER NOT NULL DEFAULT 1,
  min_score INTEGER,
  require_project INTEGER NOT NULL DEFAULT 0,
  project_min_score INTEGER NOT NULL DEFAULT 60,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE certificate_events (
  id TEXT PRIMARY KEY,
  certificate_id TEXT NOT NULL DEFAULT '',
  code TEXT NOT NULL DEFAULT '',
  user_id TEXT NOT NULL DEFAULT '',
  event TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'system',
  reason TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX idx_certificates_code ON certificates (code);
--> statement-breakpoint
CREATE INDEX idx_certificates_user_level ON certificates (user_id, level, status);
--> statement-breakpoint
CREATE INDEX idx_certificate_events_cert ON certificate_events (certificate_id, created_at);
--> statement-breakpoint
CREATE INDEX idx_certificate_events_created ON certificate_events (created_at);
