CREATE TABLE launch_verifications (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'internal',
  status TEXT NOT NULL DEFAULT 'passed',
  summary TEXT NOT NULL DEFAULT '',
  details_json TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX idx_launch_verifications_created ON launch_verifications (created_at);
--> statement-breakpoint
ALTER TABLE deep_progress ADD COLUMN project_review_status TEXT NOT NULL DEFAULT 'not_submitted';
--> statement-breakpoint
ALTER TABLE deep_progress ADD COLUMN project_submitted_at INTEGER;
--> statement-breakpoint
ALTER TABLE deep_progress ADD COLUMN project_reviewed_at INTEGER;
--> statement-breakpoint
ALTER TABLE deep_progress ADD COLUMN project_reviewer TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE deep_progress ADD COLUMN project_feedback TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE deep_progress ADD COLUMN project_human_score INTEGER;
