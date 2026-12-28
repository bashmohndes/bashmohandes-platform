CREATE TABLE tasahil_items (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  parent_id TEXT NOT NULL DEFAULT '',
  title_en TEXT NOT NULL,
  title_ar TEXT NOT NULL DEFAULT '',
  body_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'draft',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE tasahil_progress (
  user_id TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0,
  best_score INTEGER NOT NULL DEFAULT 0,
  total_questions INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, lesson_id)
);
--> statement-breakpoint
CREATE TABLE tasahil_words (
  user_id TEXT NOT NULL,
  word_key TEXT NOT NULL,
  word TEXT NOT NULL,
  ar TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'saved',
  ease INTEGER NOT NULL DEFAULT 250,
  interval_days INTEGER NOT NULL DEFAULT 1,
  reviews INTEGER NOT NULL DEFAULT 0,
  due_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, word_key)
);
