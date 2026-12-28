CREATE TABLE perf_samples (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'entry',
  entry_ms INTEGER NOT NULL DEFAULT 0,
  platform_ms INTEGER,
  guest INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX idx_perf_samples_kind_created ON perf_samples (kind, created_at);
--> statement-breakpoint
CREATE INDEX idx_sessions_last_seen ON sessions (last_seen_at);
--> statement-breakpoint
CREATE INDEX idx_sessions_expires ON sessions (expires_at);
--> statement-breakpoint
CREATE INDEX idx_payments_status_created ON payments (status, created_at);
--> statement-breakpoint
CREATE INDEX idx_payments_created ON payments (created_at);
--> statement-breakpoint
CREATE INDEX idx_subscriptions_status_expires ON subscriptions (status, expires_at);
--> statement-breakpoint
CREATE INDEX idx_subscriptions_created ON subscriptions (created_at);
--> statement-breakpoint
CREATE INDEX idx_notifications_user_read_created ON notifications (user_id, is_read, created_at);
--> statement-breakpoint
CREATE INDEX idx_deliveries_status_retry ON notification_deliveries (status, next_retry_at);
--> statement-breakpoint
CREATE INDEX idx_deliveries_user_created ON notification_deliveries (user_id, created_at);
--> statement-breakpoint
CREATE INDEX idx_deliveries_created ON notification_deliveries (created_at);
--> statement-breakpoint
CREATE INDEX idx_exam_results_user_created ON exam_results (user_id, created_at);
--> statement-breakpoint
CREATE INDEX idx_submissions_user_created ON submissions (user_id, created_at);
--> statement-breakpoint
CREATE INDEX idx_submissions_assignment ON submissions (assignment_id);
--> statement-breakpoint
CREATE INDEX idx_attendance_class_day ON attendance (class_id, day);
--> statement-breakpoint
CREATE INDEX idx_attendance_user_day ON attendance (user_id, day);
--> statement-breakpoint
CREATE INDEX idx_class_members_class ON class_members (class_id);
--> statement-breakpoint
CREATE INDEX idx_class_members_user ON class_members (user_id);
--> statement-breakpoint
CREATE INDEX idx_assignments_class ON assignments (class_id);
--> statement-breakpoint
CREATE INDEX idx_classes_teacher ON classes (teacher_id);
--> statement-breakpoint
CREATE INDEX idx_certificates_user ON certificates (user_id);
--> statement-breakpoint
CREATE INDEX idx_coupons_user_created ON coupons (user_id, created_at);
--> statement-breakpoint
CREATE INDEX idx_assessments_user_created ON assessments (user_id, created_at);
--> statement-breakpoint
CREATE INDEX idx_exam_attempts_user_created ON exam_attempt_details (user_id, created_at);
--> statement-breakpoint
CREATE INDEX idx_homework_user_status ON homework_submissions (user_id, status);
--> statement-breakpoint
CREATE INDEX idx_homework_status_created ON homework_submissions (status, created_at);
--> statement-breakpoint
CREATE INDEX idx_enrollments_user_level ON level_enrollments (user_id, level);
--> statement-breakpoint
CREATE INDEX idx_exam_sessions_user_status ON exam_sessions (user_id, status);
--> statement-breakpoint
CREATE INDEX idx_tasahil_progress_user ON tasahil_progress (user_id);
--> statement-breakpoint
CREATE INDEX idx_tasahil_words_user_due ON tasahil_words (user_id, due_at);
--> statement-breakpoint
CREATE INDEX idx_deep_progress_user ON deep_progress (user_id);
--> statement-breakpoint
CREATE INDEX idx_referrals_referrer_status ON referrals (referrer_id, status);
--> statement-breakpoint
CREATE INDEX idx_referral_visits_referrer ON referral_visits (referrer_id);
--> statement-breakpoint
CREATE INDEX idx_referral_rewards_user_status ON referral_rewards (user_id, status);
--> statement-breakpoint
CREATE INDEX idx_assistant_conv_user ON assistant_conversations (user_id, last_message_at);
--> statement-breakpoint
CREATE INDEX idx_assistant_conv_phone ON assistant_conversations (phone_norm);
--> statement-breakpoint
CREATE INDEX idx_assistant_msg_conv_created ON assistant_messages (conversation_id, created_at);
--> statement-breakpoint
CREATE INDEX idx_whatsapp_links_phone ON whatsapp_links (phone_norm);
--> statement-breakpoint
CREATE INDEX idx_auth_attempts_key_kind ON auth_attempts (key_hash, kind);
--> statement-breakpoint
CREATE INDEX idx_audit_created ON audit_log (created_at);
--> statement-breakpoint
CREATE INDEX idx_admin_room_read_created ON admin_room_messages (is_read, created_at);
--> statement-breakpoint
CREATE INDEX idx_ai_usage_user_created ON ai_usage_logs (user_id, created_at);
--> statement-breakpoint
CREATE INDEX idx_security_events_kind_created ON security_events (kind, created_at);
--> statement-breakpoint
CREATE INDEX idx_users_created ON users (created_at);
--> statement-breakpoint
CREATE INDEX idx_users_role ON users (role);
--> statement-breakpoint
CREATE INDEX idx_level_prices_level ON level_prices (level, currency);
--> statement-breakpoint
CREATE INDEX idx_gateway_events_created ON gateway_events (created_at);
