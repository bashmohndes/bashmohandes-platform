import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const lessonProgress = sqliteTable("lesson_progress", {
  lessonId: text("lesson_id").primaryKey(),
  completed: integer("completed").notNull().default(0),
  bestScore: integer("best_score").notNull().default(0),
  totalQuestions: integer("total_questions").notNull().default(0),
  attempts: integer("attempts").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const cardProgress = sqliteTable("card_progress", {
  word: text("word").primaryKey(),
  known: integer("known").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const activityDays = sqliteTable("activity_days", {
  day: text("day").primaryKey(),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

// --- حسابات الطلاب والمعلمين ---
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  phone: text("phone").notNull().default(""),
  passwordHash: text("password_hash").notNull(),
  salt: text("salt").notNull(),
  role: text("role", { enum: ["student", "teacher"] }).notNull().default("student"),
  requestedRole: text("requested_role").notNull().default("student"),
  ageGroup: text("age_group").notNull().default("adult"),
  country: text("country").notNull().default("السودان"),
  track: text("track").notNull().default("adults"),
  level: text("level").notNull().default("A1"),
  guardianConsent: integer("guardian_consent").notNull().default(0),
  emailOptIn: integer("email_opt_in").notNull().default(1),
  smsOptIn: integer("sms_opt_in").notNull().default(0),
  whatsappOptIn: integer("whatsapp_opt_in").notNull().default(0),
  status: text("status", { enum: ["active", "suspended"] }).notNull().default("active"),
  // الحسابات السابقة لنظام OTP موثّقة تلقائيًا (grandfathered) ولا تُقفل أبدًا؛
  // التسجيل الجديد فقط يبدأ pending حتى يؤكد البريد أو تعتمده الإدارة يدويًا.
  emailVerificationStatus: text("email_verification_status").notNull().default("verified"),
  emailVerifiedAt: integer("email_verified_at", { mode: "timestamp_ms" }),
  termsAcceptedAt: integer("terms_accepted_at", { mode: "timestamp_ms" }),
  termsVersion: text("terms_version").notNull().default(""),
  // المصادقة متعددة العوامل برمز بريد: اختيارية للطالب، وإلزامية لحسابات
  // الإدارة والموظفين (mfa_required تُضبط عند منح دور إداري)
  mfaEnabled: integer("mfa_enabled").notNull().default(0),
  mfaRequired: integer("mfa_required").notNull().default(0),
  // سر TOTP لبوابة الإدارة (لا يُعاد للواجهة بعد الإعداد أبدًا)
  mfaSecret: text("mfa_secret").notNull().default(""),
  mustChangePassword: integer("must_change_password").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const sessions = sqliteTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  // معرّف جلسة عام للإدارة والإلغاء دون كشف تجزئة الرمز
  id: text("id").notNull().default(""),
  userId: text("user_id").notNull(),
  deviceLabel: text("device_label").notNull().default(""),
  // public = جلسة طالب/معلم، admin = جلسة بوابة الإدارة بعد MFA فقط
  scope: text("scope").notNull().default("public"),
  mfaVerifiedAt: integer("mfa_verified_at", { mode: "timestamp_ms" }),
  lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" }),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const userLessonProgress = sqliteTable("user_lesson_progress", {
  userId: text("user_id").notNull(),
  lessonId: text("lesson_id").notNull(),
  completed: integer("completed").notNull().default(0),
  bestScore: integer("best_score").notNull().default(0),
  totalQuestions: integer("total_questions").notNull().default(0),
  attempts: integer("attempts").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [primaryKey({ columns: [t.userId, t.lessonId] })]);

export const userCardProgress = sqliteTable("user_card_progress", {
  userId: text("user_id").notNull(),
  word: text("word").notNull(),
  known: integer("known").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [primaryKey({ columns: [t.userId, t.word] })]);

export const userActivityDays = sqliteTable("user_activity_days", {
  userId: text("user_id").notNull(),
  day: text("day").notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.day] })]);

export const userSettings = sqliteTable("user_settings", {
  userId: text("user_id").notNull(),
  key: text("key").notNull(),
  value: text("value").notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.key] })]);

// --- الرسوم والاشتراكات والدفع عبر بنكك ---
export const levelConfigs = sqliteTable("level_configs", {
  level: text("level").primaryKey(),
  feeSdg: integer("fee_sdg"),
  repeatFeeSdg: integer("repeat_fee_sdg"),
  durationDays: integer("duration_days").notNull().default(30),
  graceDays: integer("grace_days").notNull().default(0),
  passMark: integer("pass_mark").notNull().default(70),
  startDate: text("start_date").notNull().default(""),
  endDate: text("end_date").notNull().default(""),
  bankakName: text("bankak_name").notNull().default(""),
  bankakAccount: text("bankak_account").notNull().default(""),
  whatsapp: text("whatsapp").notNull().default(""),
  isPublished: integer("is_published").notNull().default(1),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const payments = sqliteTable("payments", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  level: text("level").notNull(),
  amountSdg: integer("amount_sdg"),
  reference: text("reference").notNull().default(""),
  receiptBlobKey: text("receipt_blob_key"),
  receiptName: text("receipt_name").notNull().default(""),
  status: text("status", { enum: ["pending", "submitted", "under_review", "approved", "rejected", "failed", "refunded"] }).notNull().default("pending"),
  methodId: text("method_id").notNull().default(""),
  methodName: text("method_name").notNull().default(""),
  currency: text("currency").notNull().default("SDG"),
  amount: integer("amount"),
  couponCode: text("coupon_code").notNull().default(""),
  discountPercent: integer("discount_percent").notNull().default(0),
  discountAmount: integer("discount_amount").notNull().default(0),
  gatewayReference: text("gateway_reference").notNull().default(""),
  verificationStatus: text("verification_status").notNull().default("manual_review"),
  note: text("note").notNull().default(""),
  purpose: text("purpose").notNull().default("level"),
  // مستوى البداية الذي حُسب عليه سعر العرض الترحيبي (level = ALL للوصول الشامل)
  offerBaseLevel: text("offer_base_level").notNull().default(""),
  // مصدر الخصم المطبق: welcome / post / deep69 / coupon (خصم واحد فقط، الأفضل)
  discountSource: text("discount_source").notNull().default(""),
  invoiceNumber: text("invoice_number").notNull().default(""),
  originalAmount: integer("original_amount"),
  // المبلغ المستلم فعليًا كما تحققت منه الإدارة عند الاعتماد (أساس حساب
  // المبلغ الزائد المستحق الاسترداد)، ومفتاح منع تكرار إرسال نفس الطلب
  receivedAmount: integer("received_amount"),
  idempotencyKey: text("idempotency_key").notNull().default(""),
  // بيانات التحويل اليدوي كما كتبها الطالب عند إرسال إثبات الدفع، والرقم
  // المرجعي لطلب الاشتراك (Order) الذي صدر عند تأكيد مراجعة الطلب
  senderName: text("sender_name").notNull().default(""),
  transferredAmount: integer("transferred_amount"),
  transferDate: text("transfer_date").notNull().default(""),
  orderRef: text("order_ref").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  reviewedAt: integer("reviewed_at", { mode: "timestamp_ms" }),
  // مدة التفعيل التي قررتها الإدارة عند اعتماد دفعة حساب غير موثّق البريد:
  // يُحفظ الاعتماد ويؤجَّل بدء الاشتراك حتى تأكيد البريد دون فقدان المدة.
  activationDurationDays: integer("activation_duration_days"),
});

export const subscriptions = sqliteTable("subscriptions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  level: text("level").notNull(),
  status: text("status", { enum: ["active", "expired", "suspended", "completed"] }).notNull().default("active"),
  startsAt: integer("starts_at", { mode: "timestamp_ms" }).notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  graceUntil: integer("grace_until", { mode: "timestamp_ms" }).notNull(),
  durationDays: integer("duration_days"),
  paymentId: text("payment_id").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// --- الاختبارات والشهادات ---
export const examResults = sqliteTable("exam_results", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  level: text("level").notNull(),
  examType: text("exam_type").notNull(),
  score: integer("score").notNull(),
  total: integer("total").notNull(),
  passed: integer("passed").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// شهادات إكمال المستويات: كل شهادة مرتبطة بطالب واحد (user_id) ومستوى
// أكمله فعلًا، وبياناتها لقطة ثابتة وقت الإصدار (الاسم/الأكاديمية/الكورس/
// المستوى/النتيجة) لا تتغير بتغيّر الحساب لاحقًا؛ التصحيح بإعادة إصدار
// موثقة تلغي القديمة (superseded) وتحتفظ بسجلها. الحالة: valid / revoked /
// superseded. النوع: level (مستوى واحد) أو academy (أكاديمية كاملة).
export const certificates = sqliteTable("certificates", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  level: text("level").notNull(),
  code: text("code").notNull(),
  issuedAt: integer("issued_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  kind: text("kind").notNull().default("level"),
  status: text("status").notNull().default("valid"),
  studentName: text("student_name").notNull().default(""),
  academyAr: text("academy_ar").notNull().default(""),
  academyEn: text("academy_en").notNull().default(""),
  courseAr: text("course_ar").notNull().default(""),
  courseEn: text("course_en").notNull().default(""),
  levelAr: text("level_ar").notNull().default(""),
  levelEn: text("level_en").notNull().default(""),
  score: integer("score"),
  startedAt: integer("started_at", { mode: "timestamp_ms" }),
  completedAt: integer("completed_at", { mode: "timestamp_ms" }),
  // auto / manual / reissue
  issueSource: text("issue_source").notNull().default("auto"),
  issuedBy: text("issued_by").notNull().default("system"),
  issueReason: text("issue_reason").notNull().default(""),
  templateVersion: integer("template_version").notNull().default(1),
  revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
  revokedBy: text("revoked_by").notNull().default(""),
  revokeReason: text("revoke_reason").notNull().default(""),
  supersedesId: text("supersedes_id").notNull().default(""),
  supersededById: text("superseded_by_id").notNull().default(""),
});

// متطلبات استحقاق الشهادة لكل مستوى، تخصّصها الإدارة دون تعديل كود.
// غياب الصف = الافتراضي الآمن في certificates.ts (دروس+واجبات+امتحان نهائي
// للأساسيات، دروس لتساهيل/العميقة).
export const certificateRequirements = sqliteTable("certificate_requirements", {
  level: text("level").primaryKey(),
  enabled: integer("enabled").notNull().default(1),
  requireLessons: integer("require_lessons").notNull().default(1),
  lessonsPercent: integer("lessons_percent").notNull().default(100),
  requireHomework: integer("require_homework").notNull().default(1),
  homeworkPercent: integer("homework_percent").notNull().default(100),
  requireFinalExam: integer("require_final_exam").notNull().default(1),
  minScore: integer("min_score"),
  requireProject: integer("require_project").notNull().default(0),
  projectMinScore: integer("project_min_score").notNull().default(60),
  updatedBy: text("updated_by").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// سجل أحداث الشهادات الإلحاقي: إصدار/يدوي/إلغاء/إعادة إصدار/عرض/تنزيل/
// فشل PDF/تحقق عام — بلا حذف، وكل إجراء إداري بمسؤوله وسببه.
export const certificateEvents = sqliteTable("certificate_events", {
  id: text("id").primaryKey(),
  certificateId: text("certificate_id").notNull().default(""),
  code: text("code").notNull().default(""),
  userId: text("user_id").notNull().default(""),
  // issued / manual_issue / revoked / reissued / superseded / viewed /
  // downloaded / pdf_failed / verified / verify_not_found / requirement_saved /
  // template_saved
  event: text("event").notNull(),
  actor: text("actor").notNull().default("system"),
  reason: text("reason").notNull().default(""),
  details: text("details").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// --- المصطلحات المهنية ---
export const termFavorites = sqliteTable("term_favorites", {
  userId: text("user_id").notNull(),
  termId: text("term_id").notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.termId] })]);

export const customTerms = sqliteTable("custom_terms", {
  id: text("id").primaryKey(),
  field: text("field").notNull(),
  subfield: text("subfield").notNull().default(""),
  term: text("term").notNull(),
  ar: text("ar").notNull(),
  ipa: text("ipa").notNull().default(""),
  definition: text("definition").notNull().default(""),
  explanation: text("explanation").notNull().default(""),
  example: text("example").notNull().default(""),
  exampleAr: text("example_ar").notNull().default(""),
  context: text("context").notNull().default(""),
  related: text("related").notNull().default(""),
  level: text("level").notNull().default("B1"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// --- الفصول والحضور والواجبات ---
export const classes = sqliteTable("classes", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  level: text("level").notNull().default("A1"),
  teacherId: text("teacher_id").notNull(),
  teacherName: text("teacher_name").notNull().default(""),
  schedule: text("schedule").notNull().default(""),
  meetingLink: text("meeting_link").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const classMembers = sqliteTable("class_members", {
  classId: text("class_id").notNull(),
  userId: text("user_id").notNull(),
}, (t) => [primaryKey({ columns: [t.classId, t.userId] })]);

export const attendance = sqliteTable("attendance", {
  id: text("id").primaryKey(),
  classId: text("class_id").notNull(),
  userId: text("user_id").notNull(),
  day: text("day").notNull(),
  status: text("status", { enum: ["present", "absent", "late"] }).notNull().default("present"),
  note: text("note").notNull().default(""),
});

export const assignments = sqliteTable("assignments", {
  id: text("id").primaryKey(),
  classId: text("class_id").notNull().default(""),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  dueDay: text("due_day").notNull().default(""),
  createdBy: text("created_by").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const submissions = sqliteTable("submissions", {
  id: text("id").primaryKey(),
  assignmentId: text("assignment_id").notNull().default(""),
  title: text("title").notNull().default(""),
  userId: text("user_id").notNull(),
  textBody: text("text_body").notNull(),
  grade: integer("grade"),
  feedback: text("feedback").notNull().default(""),
  status: text("status", { enum: ["submitted", "graded"] }).notNull().default("submitted"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// --- الإشعارات وسجل العمليات ---
export const notifications = sqliteTable("notifications", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  kind: text("kind").notNull().default("info"),
  category: text("category").notNull().default(""),
  isRead: integer("is_read").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const auditLog = sqliteTable("audit_log", {
  id: text("id").primaryKey(),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  details: text("details").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// --- ترقية 2026-12-27: دفع عالمي، مكافآت، إشعارات، تصحيح آلي ---
// أعمدة إضافية على جداول قائمة (تُضاف بالترحيل دون حذف أي بيانات):
// users: email_opt_in, sms_opt_in, whatsapp_opt_in
// payments: method_id, method_name, currency, amount, coupon_code,
//           discount_percent, discount_amount, gateway_reference, verification_status

export const paymentMethods = sqliteTable("payment_methods", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  provider: text("provider").notNull().default("custom"),
  scope: text("scope", { enum: ["sudan", "international"] }).notNull().default("sudan"),
  accountName: text("account_name").notNull().default(""),
  accountNumber: text("account_number").notNull().default(""),
  instructions: text("instructions").notNull().default(""),
  qrBlobKey: text("qr_blob_key"),
  currency: text("currency").notNull().default("SDG"),
  countryScope: text("country_scope").notNull().default(""),
  verificationMode: text("verification_mode", { enum: ["manual", "gateway"] }).notNull().default("manual"),
  gatewayStatus: text("gateway_status", { enum: ["not_configured", "configured_unverified", "active"] }).notNull().default("not_configured"),
  isActive: integer("is_active").notNull().default(0),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const levelPrices = sqliteTable("level_prices", {
  id: text("id").primaryKey(),
  level: text("level").notNull(),
  currency: text("currency").notNull().default("SDG"),
  country: text("country").notNull().default(""),
  amount: integer("amount").notNull(),
});

export const coupons = sqliteTable("coupons", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  userId: text("user_id").notNull(),
  percent: integer("percent").notNull(),
  maxDiscountAmount: integer("max_discount_amount"),
  currency: text("currency").notNull().default("SDG"),
  eligibleLevels: text("eligible_levels").notNull().default(""),
  sourceLevel: text("source_level").notNull().default(""),
  combinable: integer("combinable").notNull().default(0),
  status: text("status", { enum: ["active", "reserved", "used", "expired"] }).notNull().default("active"),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  usedPaymentId: text("used_payment_id").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const platformSettings = sqliteTable("platform_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull().default(""),
});

export const notificationTemplates = sqliteTable("notification_templates", {
  eventKey: text("event_key").primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  channels: text("channels").notNull().default("in_app"),
  category: text("category").notNull().default(""),
  whatsappTemplateName: text("whatsapp_template_name").notNull().default(""),
  enabled: integer("enabled").notNull().default(1),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const notificationDeliveries = sqliteTable("notification_deliveries", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  eventKey: text("event_key").notNull().default("info"),
  channel: text("channel").notNull().default("in_app"),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  status: text("status").notNull().default("delivered"),
  attempts: integer("attempts").notNull().default(1),
  dedupeKey: text("dedupe_key").notNull().default(""),
  category: text("category").notNull().default(""),
  campaignId: text("campaign_id").notNull().default(""),
  recipientName: text("recipient_name").notNull().default(""),
  recipientContact: text("recipient_contact").notNull().default(""),
  scheduledAt: integer("scheduled_at", { mode: "timestamp_ms" }),
  nextRetryAt: integer("next_retry_at", { mode: "timestamp_ms" }),
  providerRef: text("provider_ref").notNull().default(""),
  error: text("error").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  lastAttemptAt: integer("last_attempt_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const assessments = sqliteTable("assessments", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  level: text("level").notNull().default("A1"),
  kind: text("kind", { enum: ["writing", "speaking"] }).notNull(),
  prompt: text("prompt").notNull().default(""),
  answerText: text("answer_text").notNull().default(""),
  rubricJson: text("rubric_json").notNull().default("{}"),
  feedback: text("feedback").notNull().default(""),
  overallScore: integer("overall_score"),
  basis: text("basis").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const examAttemptDetails = sqliteTable("exam_attempt_details", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  level: text("level").notNull(),
  score: integer("score").notNull(),
  total: integer("total").notNull(),
  passed: integer("passed").notNull().default(0),
  breakdownJson: text("breakdown_json").notNull().default("{}"),
  answersJson: text("answers_json").notNull().default("[]"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const gatewayEvents = sqliteTable("gateway_events", {
  id: text("id").primaryKey(),
  provider: text("provider").notNull(),
  reference: text("reference").notNull().default(""),
  status: text("status").notNull().default("received"),
  verified: integer("verified").notNull().default(0),
  summary: text("summary").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// --- ترقية النظام الأكاديمي وغرفة الإدارة الخاصة 2026-12-27 ---
export const homeworkSubmissions = sqliteTable("homework_submissions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  lessonId: text("lesson_id").notNull(),
  level: text("level").notNull(),
  status: text("status", { enum: ["in_progress", "submitted", "under_review", "approved", "needs_improvement"] }).notNull().default("in_progress"),
  score: integer("score"),
  objectiveScore: integer("objective_score"),
  writingScore: integer("writing_score"),
  speakingScore: integer("speaking_score"),
  answersJson: text("answers_json").notNull().default("{}"),
  skillScoresJson: text("skill_scores_json").notNull().default("{}"),
  feedback: text("feedback").notNull().default(""),
  writingText: text("writing_text").notNull().default(""),
  speakingTranscript: text("speaking_transcript").notNull().default(""),
  fileBlobKey: text("file_blob_key"),
  fileName: text("file_name").notNull().default(""),
  attempts: integer("attempts").notNull().default(0),
  reviewedBy: text("reviewed_by").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const levelEnrollments = sqliteTable("level_enrollments", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  level: text("level").notNull(),
  subscriptionId: text("subscription_id").notNull().default(""),
  status: text("status", { enum: ["studying", "prep", "exam_open", "missed", "failed", "passed", "completed"] }).notNull().default("studying"),
  startsAt: integer("starts_at", { mode: "timestamp_ms" }).notNull(),
  academicDays: integer("academic_days").notNull().default(30),
  expectedFinishAt: integer("expected_finish_at", { mode: "timestamp_ms" }).notNull(),
  prepStartsAt: integer("prep_starts_at", { mode: "timestamp_ms" }),
  examOpensAt: integer("exam_opens_at", { mode: "timestamp_ms" }),
  examDeadlineAt: integer("exam_deadline_at", { mode: "timestamp_ms" }),
  supplementaryUntil: integer("supplementary_until", { mode: "timestamp_ms" }),
  supplementaryWaived: integer("supplementary_waived").notNull().default(0),
  examAttempts: integer("exam_attempts").notNull().default(0),
  lastExamAt: integer("last_exam_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const examSessions = sqliteTable("exam_sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  level: text("level").notNull(),
  seed: text("seed").notNull(),
  attemptType: text("attempt_type").notNull().default("first"),
  status: text("status", { enum: ["in_progress", "submitted", "under_review", "passed", "failed", "missed"] }).notNull().default("in_progress"),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  deadlineAt: integer("deadline_at", { mode: "timestamp_ms" }).notNull(),
  submittedAt: integer("submitted_at", { mode: "timestamp_ms" }),
  answersJson: text("answers_json").notNull().default("{}"),
  sectionScoresJson: text("section_scores_json").notNull().default("{}"),
  reportJson: text("report_json").notNull().default("{}"),
  totalScore: integer("total_score"),
  passed: integer("passed").notNull().default(0),
});

export const adminRoomMessages = sqliteTable("admin_room_messages", {
  id: text("id").primaryKey(),
  category: text("category", { enum: ["urgent", "financial", "academic", "admin", "technical", "info"] }).notNull().default("info"),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  relatedUserId: text("related_user_id").notNull().default(""),
  relatedPaymentId: text("related_payment_id").notNull().default(""),
  relatedLevel: text("related_level").notNull().default(""),
  isRead: integer("is_read").notNull().default(0),
  isNote: integer("is_note").notNull().default(0),
  parentId: text("parent_id").notNull().default(""),
  dedupeKey: text("dedupe_key").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const lessonOverrides = sqliteTable("lesson_overrides", {
  lessonId: text("lesson_id").primaryKey(),
  enabled: integer("enabled").notNull().default(1),
  minutesOverride: integer("minutes_override"),
  titleArOverride: text("title_ar_override").notNull().default(""),
  goalOverride: text("goal_override").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// --- سجل استخدام خدمات التصحيح الذكي/القواعدي (حدود استخدام ومراقبة أعطال) ---
export const aiUsageLogs = sqliteTable("ai_usage_logs", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  kind: text("kind").notNull(),
  level: text("level").notNull().default(""),
  mode: text("mode").notNull().default("rules"),
  status: text("status").notNull().default("ok"),
  error: text("error").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// --- أكاديمية تساهيل العلمي (2026-12-27) ---
export const tasahilItems = sqliteTable("tasahil_items", {
  id: text("id").primaryKey(),
  kind: text("kind", { enum: ["category", "faculty", "department", "spec", "subfield", "course", "unit", "lesson", "term", "file", "exam"] }).notNull(),
  parentId: text("parent_id").notNull().default(""),
  titleEn: text("title_en").notNull(),
  titleAr: text("title_ar").notNull().default(""),
  bodyJson: text("body_json").notNull().default("{}"),
  status: text("status", { enum: ["published", "draft"] }).notNull().default("draft"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const tasahilProgress = sqliteTable("tasahil_progress", {
  userId: text("user_id").notNull(),
  lessonId: text("lesson_id").notNull(),
  completed: integer("completed").notNull().default(0),
  bestScore: integer("best_score").notNull().default(0),
  totalQuestions: integer("total_questions").notNull().default(0),
  attempts: integer("attempts").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [primaryKey({ columns: [t.userId, t.lessonId] })]);

export const tasahilWords = sqliteTable("tasahil_words", {
  userId: text("user_id").notNull(),
  wordKey: text("word_key").notNull(),
  word: text("word").notNull(),
  ar: text("ar").notNull().default(""),
  status: text("status", { enum: ["saved", "difficult", "known"] }).notNull().default("saved"),
  ease: integer("ease").notNull().default(250),
  intervalDays: integer("interval_days").notNull().default(1),
  reviews: integer("reviews").notNull().default(0),
  dueAt: integer("due_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [primaryKey({ columns: [t.userId, t.wordKey] })]);

// --- نظام العروض الدائمة (2026-12-27): عرض ترحيبي مرة واحدة + خصم دائم ---
// سجل أهلية لكل طالب يمنع تكرار العرض الترحيبي لنفس الشخص (بريد/هاتف مطبّعان)،
// ويحفظ حالة العرض وفتح الخصم الدائم بعد انتهائه دون حذف أي تقدم أو اشتراك سابق.
export const offerClaims = sqliteTable("offer_claims", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().unique(),
  emailNorm: text("email_norm").notNull().default(""),
  phoneNorm: text("phone_norm").notNull().default(""),
  welcomeStatus: text("welcome_status", { enum: ["eligible", "pending", "active", "used", "ineligible"] }).notNull().default("eligible"),
  welcomePaymentId: text("welcome_payment_id").notNull().default(""),
  welcomeSubscriptionId: text("welcome_subscription_id").notNull().default(""),
  welcomeStartsAt: integer("welcome_starts_at", { mode: "timestamp_ms" }),
  welcomeExpiresAt: integer("welcome_expires_at", { mode: "timestamp_ms" }),
  postDiscountEligible: integer("post_discount_eligible").notNull().default(0),
  reason: text("reason").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// --- أكاديمية الإنجليزية العميقة + نظام الإحالات والمكافآت (2026-12-27) ---
export const referralProfiles = sqliteTable("referral_profiles", {
  userId: text("user_id").primaryKey(),
  code: text("code").notNull().unique(),
  status: text("status", { enum: ["active", "disabled"] }).notNull().default("active"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const referralVisits = sqliteTable("referral_visits", {
  id: text("id").primaryKey(),
  code: text("code").notNull(),
  referrerId: text("referrer_id").notNull(),
  visitorKey: text("visitor_key").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const referrals = sqliteTable("referrals", {
  id: text("id").primaryKey(),
  referrerId: text("referrer_id").notNull(),
  referredUserId: text("referred_user_id").notNull().unique(),
  code: text("code").notNull(),
  source: text("source").notNull().default("manual"),
  // registered / payment_pending / approved / rejected / under_review
  status: text("status").notNull().default("registered"),
  // قرار إدارة: none / approved / rejected / suspicious
  adminStatus: text("admin_status").notNull().default("none"),
  paymentId: text("payment_id").notNull().default(""),
  reviewNote: text("review_note").notNull().default(""),
  approvedAt: integer("approved_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const referralRewards = sqliteTable("referral_rewards", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  round: integer("round").notNull(),
  // available / redeemed / refund_requested / refund_approved / refund_paid
  status: text("status").notNull().default("available"),
  chosenLevel: text("chosen_level").notNull().default(""),
  subscriptionId: text("subscription_id").notNull().default(""),
  paymentId: text("payment_id").notNull().default(""),
  refundAmount: integer("refund_amount"),
  currency: text("currency").notNull().default("SDG"),
  adminNote: text("admin_note").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  redeemedAt: integer("redeemed_at", { mode: "timestamp_ms" }),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const pointsLedger = sqliteTable("points_ledger", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  points: integer("points").notNull(),
  reason: text("reason").notNull(),
  refId: text("ref_id").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const deepProgress = sqliteTable("deep_progress", {
  userId: text("user_id").notNull(),
  lessonId: text("lesson_id").notNull(),
  completed: integer("completed").notNull().default(0),
  bestScore: integer("best_score").notNull().default(0),
  totalQuestions: integer("total_questions").notNull().default(0),
  attempts: integer("attempts").notNull().default(0),
  projectText: text("project_text").notNull().default(""),
  projectScore: integer("project_score"),
  // not_submitted / awaiting_review / approved / needs_improvement
  projectReviewStatus: text("project_review_status").notNull().default("not_submitted"),
  projectSubmittedAt: integer("project_submitted_at", { mode: "timestamp_ms" }),
  projectReviewedAt: integer("project_reviewed_at", { mode: "timestamp_ms" }),
  projectReviewer: text("project_reviewer").notNull().default(""),
  projectFeedback: text("project_feedback").notNull().default(""),
  projectHumanScore: integer("project_human_score"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [primaryKey({ columns: [t.userId, t.lessonId] })]);

// --- مركز الإشعارات الذكي (2026-12-27): تفضيلات، حملات، جدولة، استعادة كلمة المرور ---
export const notificationPreferences = sqliteTable("notification_preferences", {
  userId: text("user_id").primaryKey(),
  educational: integer("educational").notNull().default(1),
  subscriptionPayment: integer("subscription_payment").notNull().default(1),
  announcementsOffers: integer("announcements_offers").notNull().default(1),
  // التسويق موافقة مستقلة: مغلق افتراضيًا حتى يفعّله الطالب بنفسه
  marketing: integer("marketing").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const notificationCampaigns = sqliteTable("notification_campaigns", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  category: text("category").notNull().default("announcement"),
  channels: text("channels").notNull().default("in_app"),
  // all / student / academy / subscription_status / level / channel
  targetType: text("target_type").notNull().default("all"),
  targetValue: text("target_value").notNull().default(""),
  // draft / scheduled / sending / sent / partially_failed / stopped / cancelled
  status: text("status").notNull().default("draft"),
  scheduledAt: integer("scheduled_at", { mode: "timestamp_ms" }),
  totalRecipients: integer("total_recipients").notNull().default(0),
  createdBy: text("created_by").notNull().default("admin"),
  dedupeKey: text("dedupe_key").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  sentAt: integer("sent_at", { mode: "timestamp_ms" }),
  stoppedAt: integer("stopped_at", { mode: "timestamp_ms" }),
});

export const passwordResets = sqliteTable("password_resets", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  tokenHash: text("token_hash").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  usedAt: integer("used_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// --- نظام واتساب الذكي (2026-12-27): قناة رسمية + BAASHMOHANDIS AI ASSISTANT ---
// ربط رقم واتساب الطالب بحسابه مع التحقق (رمز يُرسل للرقم عند ربط Cloud API،
// أو يرسله الطالب من رقمه إلى رقم المنصة، أو اعتماد إداري موثق).
export const whatsappLinks = sqliteTable("whatsapp_links", {
  userId: text("user_id").primaryKey(),
  phoneNorm: text("phone_norm").notNull().default(""),
  phoneDisplay: text("phone_display").notNull().default(""),
  // pending / verified / unlinked
  status: text("status").notNull().default("pending"),
  verifyCodeHash: text("verify_code_hash").notNull().default(""),
  codeExpiresAt: integer("code_expires_at", { mode: "timestamp_ms" }),
  attempts: integer("attempts").notNull().default(0),
  verifiedAt: integer("verified_at", { mode: "timestamp_ms" }),
  // whatsapp_code / inbound_message / admin
  verifiedVia: text("verified_via").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const assistantConversations = sqliteTable("assistant_conversations", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().default(""),
  phoneNorm: text("phone_norm").notNull().default(""),
  // in_app / whatsapp
  channel: text("channel").notNull().default("in_app"),
  // open / human_handoff / closed
  status: text("status").notNull().default("open"),
  handoffReason: text("handoff_reason").notNull().default(""),
  lastMessageAt: integer("last_message_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const assistantMessages = sqliteTable("assistant_messages", {
  id: text("id").primaryKey(),
  conversationId: text("conversation_id").notNull(),
  // in / out
  direction: text("direction").notNull().default("in"),
  // student / assistant / admin / system
  sender: text("sender").notNull().default("student"),
  body: text("body").notNull().default(""),
  topic: text("topic").notNull().default("general"),
  answered: integer("answered").notNull().default(1),
  // kb / ai / rules / handoff / admin / greeting
  source: text("source").notNull().default(""),
  providerMessageId: text("provider_message_id").notNull().default(""),
  // received / sent / delivered / read / failed / queued_not_configured / unknown
  deliveryStatus: text("delivery_status").notNull().default("received"),
  error: text("error").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// أسئلة وأجوبة تضيفها الإدارة لقاعدة معرفة المساعد (تكمل قاعدة المعرفة الحية
// المستمدة من بيانات المنصة نفسها: أسعار وخصومات ودروس ومصطلحات).
export const assistantKb = sqliteTable("assistant_kb", {
  id: text("id").primaryKey(),
  topic: text("topic").notNull().default("faq"),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  keywords: text("keywords").notNull().default(""),
  autoAnswer: integer("auto_answer").notNull().default(1),
  enabled: integer("enabled").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// سجل أحداث ربط واتساب: اختبارات اتصال، استقبال Webhook، إرسال وأخطاء —
// بلا أي رموز سرية في السجل أبدًا.
export const whatsappEvents = sqliteTable("whatsapp_events", {
  id: text("id").primaryKey(),
  // connection_test / webhook_inbound / webhook_status / send / config / error
  kind: text("kind").notNull().default("info"),
  status: text("status").notNull().default(""),
  summary: text("summary").notNull().default(""),
  error: text("error").notNull().default(""),
  providerRef: text("provider_ref").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// --- موافقة واتساب + إقرار المحتوى التعليمي + الدعم والشكاوى (2026-12-27) ---
// سجل موافقات واتساب إلحاقي: كل قرار (سماح/رفض/تغيير تفضيلات) صف جديد بتاريخه
// ونطاقه (essential/educational/marketing) وإصدار النص، ولا يُحذف أي سجل سابق.
// الحالة الحالية = أحدث صف؛ وبلا صف يُحترم whatsapp_opt_in القديم من التسجيل.
export const whatsappConsents = sqliteTable("whatsapp_consents", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  // granted / refused
  status: text("status").notNull().default("refused"),
  // نطاق الموافقة مفصول بفواصل: essential,educational,marketing (فارغ عند الرفض)
  scope: text("scope").notNull().default(""),
  phoneNorm: text("phone_norm").notNull().default(""),
  phoneDisplay: text("phone_display").notNull().default(""),
  phoneVerified: integer("phone_verified").notNull().default(0),
  // post_registration / preferences / registration_form
  source: text("source").notNull().default("preferences"),
  textVersion: text("text_version").notNull().default("1"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// إقرار طبيعة المحتوى التعليمي: نسخة النص وإصداره وتاريخ موافقة كل طالب.
// لا تنازل عن حقوق ولا إعفاء من مسؤولية جودة المحتوى — تعريف وتوضيح فقط.
export const disclaimerAcknowledgements = sqliteTable("disclaimer_acknowledgements", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  version: text("version").notNull(),
  textSnapshot: text("text_snapshot").notNull().default(""),
  acknowledgedAt: integer("acknowledged_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const supportTicketTypes = sqliteTable("support_ticket_types", {
  id: text("id").primaryKey(),
  labelAr: text("label_ar").notNull(),
  labelEn: text("label_en").notNull().default(""),
  enabled: integer("enabled").notNull().default(1),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// طلبات الدعم والشكاوى: تُحفظ في المنصة برقم مرجعي فريد، وإرسالها للبريد
// الرسمي يبقى في الانتظار بصدق حتى تُدخل الإدارة البريد ويُربط مزود بريد مختبر.
export const supportTickets = sqliteTable("support_tickets", {
  id: text("id").primaryKey(),
  reference: text("reference").notNull().unique(),
  userId: text("user_id").notNull(),
  studentName: text("student_name").notNull().default(""),
  studentEmail: text("student_email").notNull().default(""),
  accountRef: text("account_ref").notNull().default(""),
  typeId: text("type_id").notNull().default(""),
  typeLabel: text("type_label").notNull().default(""),
  subject: text("subject").notNull().default(""),
  details: text("details").notNull().default(""),
  attachmentBlobKey: text("attachment_blob_key"),
  attachmentName: text("attachment_name").notNull().default(""),
  attachmentMime: text("attachment_mime").notNull().default(""),
  // new / under_review / in_progress / awaiting_student / resolved / closed
  status: text("status").notNull().default("new"),
  // queued_no_official_email / queued_provider_unverified / sent / failed
  emailStatus: text("email_status").notNull().default("queued_no_official_email"),
  emailTo: text("email_to").notNull().default(""),
  assignedTo: text("assigned_to").notNull().default(""),
  priority: text("priority").notNull().default("normal"),
  ackEmailStatus: text("ack_email_status").notNull().default("queued_provider_unverified"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  lastReplyAt: integer("last_reply_at", { mode: "timestamp_ms" }),
});

export const supportTicketMessages = sqliteTable("support_ticket_messages", {
  id: text("id").primaryKey(),
  ticketId: text("ticket_id").notNull(),
  // student / admin / system
  sender: text("sender").notNull().default("student"),
  authorName: text("author_name").notNull().default(""),
  body: text("body").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// --- رحلة المصادقة والتسجيل الكاملة (2026-12-27) ---
// رموز OTP لا تُخزن مكشوفة أبدًا: hash مملّح فقط، صلاحية قصيرة، محاولات
// محدودة، استهلاك مرة واحدة، وسجل حالة تسليم صادق (queued حتى ربط مزود بريد).
export const authOtps = sqliteTable("auth_otps", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  // email_verify / password_reset
  purpose: text("purpose").notNull(),
  codeHash: text("code_hash").notNull(),
  salt: text("salt").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  attempts: integer("attempts").notNull().default(0),
  maxAttempts: integer("max_attempts").notNull().default(5),
  consumedAt: integer("consumed_at", { mode: "timestamp_ms" }),
  deliveryStatus: text("delivery_status").notNull().default("queued_not_configured"),
  deliveryError: text("delivery_error").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  lastSentAt: integer("last_sent_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// حدود محاولات الدخول/التسجيل/الاستعادة/فحص البريد (مفتاح مهشّم، بلا بيانات مكشوفة)
export const authAttempts = sqliteTable("auth_attempts", {
  id: text("id").primaryKey(),
  keyHash: text("key_hash").notNull(),
  kind: text("kind").notNull(),
  count: integer("count").notNull().default(0),
  windowStartedAt: integer("window_started_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  lastAttemptAt: integer("last_attempt_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// بيانات الطالب المستكملة بعد توثيق البريد (كلية ← قسم ← تخصص مترابطة)
export const studentProfiles = sqliteTable("student_profiles", {
  userId: text("user_id").primaryKey(),
  country: text("country").notNull().default(""),
  whatsapp: text("whatsapp").notNull().default(""),
  field: text("field").notNull().default(""),
  facultyId: text("faculty_id").notNull().default(""),
  facultyName: text("faculty_name").notNull().default(""),
  departmentId: text("department_id").notNull().default(""),
  departmentName: text("department_name").notNull().default(""),
  specializationId: text("specialization_id").notNull().default(""),
  specializationName: text("specialization_name").notNull().default(""),
  studyLevel: text("study_level").notNull().default(""),
  completedAt: integer("completed_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// حالة رحلة التسجيل المحفوظة: العودة تكمل من نفس الخطوة دون حساب مكرر
export const registrationJourneys = sqliteTable("registration_journeys", {
  userId: text("user_id").primaryKey(),
  // verify_email / profile / choose_course / review / payment / under_review / success / complete
  step: text("step").notNull().default("verify_email"),
  academy: text("academy").notNull().default(""),
  level: text("level").notNull().default(""),
  currency: text("currency").notNull().default("SDG"),
  paymentId: text("payment_id").notNull().default(""),
  subscriptionId: text("subscription_id").notNull().default(""),
  // الرقم المرجعي لطلب الاشتراك الحالي، يصدر عند تأكيد مراجعة الطلب
  // ويُربط بالدفعة عند إرسال إثباتها
  orderRef: text("order_ref").notNull().default(""),
  manualVerificationRequestedAt: integer("manual_verification_requested_at", { mode: "timestamp_ms" }),
  completedAt: integer("completed_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// ---------- نظام الأمان والخصوصية وحماية البيانات ----------
// سجل أحداث الأمان: دخول ناجح/فاشل، تغيير كلمة مرور/بريد/هاتف، عمليات
// مالية وإدارية حساسة، محاولات وصول مرفوضة. بلا كلمات مرور أو رموز أبدًا.
export const securityEvents = sqliteTable("security_events", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().default(""),
  actor: text("actor").notNull().default(""),
  kind: text("kind").notNull(),
  severity: text("severity").notNull().default("info"),
  summary: text("summary").notNull().default(""),
  details: text("details").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// أدوار الموظفين الدقيقة: كل دور يرى ويعمل في نطاقه فقط، تُفرض على الخادم.
// super_admin / admin / finance / academic / support / content
export const staffRoles = sqliteTable("staff_roles", {
  userId: text("user_id").primaryKey(),
  role: text("role").notNull(),
  active: integer("active").notNull().default(1),
  grantedBy: text("granted_by").notNull().default(""),
  reason: text("reason").notNull().default(""),
  // صلاحيات دقيقة مخصصة JSON؛ فارغ = صلاحيات الدور الافتراضية
  permissionsJson: text("permissions_json").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// طلبات استرداد المبلغ الزائد المحوَّل بالخطأ فوق السعر المستحق وقت الشراء.
// الفرق يُحسب في الخادم من الدفعة المعتمدة، ولا يُسترد المبلغ نفسه مرتين.
export const overpaymentRefunds = sqliteTable("overpayment_refunds", {
  id: text("id").primaryKey(),
  paymentId: text("payment_id").notNull(),
  userId: text("user_id").notNull(),
  // new / under_review / verified / processing / refunded / rejected
  status: text("status").notNull().default("new"),
  currency: text("currency").notNull().default("SDG"),
  dueAmount: integer("due_amount").notNull(),
  claimedTransferred: integer("claimed_transferred").notNull(),
  verifiedTransferred: integer("verified_transferred"),
  excessAmount: integer("excess_amount").notNull(),
  refundedAmount: integer("refunded_amount"),
  transferReference: text("transfer_reference").notNull().default(""),
  proofBlobKey: text("proof_blob_key"),
  proofName: text("proof_name").notNull().default(""),
  adminProofBlobKey: text("admin_proof_blob_key"),
  contactInfo: text("contact_info").notNull().default(""),
  rejectReason: text("reject_reason").notNull().default(""),
  adminNote: text("admin_note").notNull().default(""),
  reviewedBy: text("reviewed_by").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  completedAt: integer("completed_at", { mode: "timestamp_ms" }),
});

// وثائق سياسات المنصة القابلة للإدارة من لوحة الإدارة دون تعديل الكود
export const policyDocuments = sqliteTable("policy_documents", {
  key: text("key").primaryKey(),
  titleAr: text("title_ar").notNull(),
  summaryAr: text("summary_ar").notNull().default(""),
  bodyAr: text("body_ar").notNull(),
  version: text("version").notNull().default("1"),
  requiresAck: integer("requires_ack").notNull().default(0),
  ackLabelAr: text("ack_label_ar").notNull().default(""),
  updatedBy: text("updated_by").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// إقرارات الطالب بكل وثيقة: المستخدم والنوع والإصدار والتاريخ والحالة
export const policyAcknowledgements = sqliteTable("policy_acknowledgements", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  policyKey: text("policy_key").notNull(),
  version: text("version").notNull(),
  status: text("status").notNull().default("accepted"),
  ackAt: integer("ack_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// طلبات حقوق البيانات: تصحيح أو حذف (النسخة تُصدَّر فورًا من حساب الطالب)
export const dataRequests = sqliteTable("data_requests", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  kind: text("kind").notNull(),
  status: text("status").notNull().default("new"),
  details: text("details").notNull().default(""),
  adminNote: text("admin_note").notNull().default(""),
  handledBy: text("handled_by").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// قياسات أداء مجمعة ومجهولة الهوية: زمن ظهور واجهة الدخول وزمن تحميل
// بيانات المنصة كما يقيسهما متصفح الزائر/الطالب. لا تُحفظ أي بيانات
// شخصية هنا (لا حساب ولا بريد ولا رقم)، وتُحذف العينات الأقدم من 30 يومًا.
export const perfSamples = sqliteTable("perf_samples", {
  id: text("id").primaryKey(),
  kind: text("kind").notNull().default("entry"),
  entryMs: integer("entry_ms").notNull().default(0),
  platformMs: integer("platform_ms"),
  guest: integer("guest").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// سجل النسخ الاحتياطية المصدَّرة واختبارات التحقق من سلامتها
export const backupLogs = sqliteTable("backup_logs", {
  id: text("id").primaryKey(),
  actor: text("actor").notNull().default(""),
  kind: text("kind").notNull().default("export"),
  sizeBytes: integer("size_bytes").notNull().default(0),
  checksum: text("checksum").notNull().default(""),
  tablesCount: integer("tables_count").notNull().default(0),
  rowsCount: integer("rows_count").notNull().default(0),
  note: text("note").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// ---------- بوابة الإدارة المنفصلة: امتحانات مخصصة وبنك أسئلة ----------
// امتحان تنشئه الإدارة لأكاديمية/كورس/مستوى؛ الأسئلة وإجاباتها الصحيحة
// على الخادم فقط ولا تصل الطالب أبدًا قبل التسليم.
export const customExams = sqliteTable("custom_exams", {
  id: text("id").primaryKey(),
  titleAr: text("title_ar").notNull(),
  titleEn: text("title_en").notNull().default(""),
  academy: text("academy").notNull().default("basic"),
  level: text("level").notNull().default("A1"),
  description: text("description").notNull().default(""),
  durationMinutes: integer("duration_minutes").notNull().default(30),
  passMark: integer("pass_mark").notNull().default(60),
  maxAttempts: integer("max_attempts").notNull().default(1),
  startsAt: integer("starts_at", { mode: "timestamp_ms" }),
  endsAt: integer("ends_at", { mode: "timestamp_ms" }),
  status: text("status").notNull().default("draft"), // draft / published / hidden
  createdBy: text("created_by").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const customExamQuestions = sqliteTable("custom_exam_questions", {
  id: text("id").primaryKey(),
  examId: text("exam_id").notNull(),
  kind: text("kind").notNull().default("mcq"), // mcq / true_false / essay
  prompt: text("prompt").notNull(),
  optionsJson: text("options_json").notNull().default("[]"),
  correctIndex: integer("correct_index").notNull().default(0),
  points: integer("points").notNull().default(1),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const customExamAttempts = sqliteTable("custom_exam_attempts", {
  id: text("id").primaryKey(),
  examId: text("exam_id").notNull(),
  userId: text("user_id").notNull(),
  answersJson: text("answers_json").notNull().default("{}"),
  score: integer("score").notNull().default(0),
  totalPoints: integer("total_points").notNull().default(0),
  passed: integer("passed").notNull().default(0),
  // graded / awaiting_review (فيه مقالي) / reviewed
  status: text("status").notNull().default("graded"),
  essayScore: integer("essay_score"),
  reviewNote: text("review_note").notNull().default(""),
  reviewedBy: text("reviewed_by").notNull().default(""),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  submittedAt: integer("submitted_at", { mode: "timestamp_ms" }),
});


// سجل فحوص جاهزية الإطلاق الداخلية المنفذة فعليًا من بوابة الإدارة:
// نتيجة كل فحص وتفاصيله ووقته ومن شغّله، دون ادعاء فحص خارجي لم يحدث.
export const launchVerifications = sqliteTable("launch_verifications", {
  id: text("id").primaryKey(),
  actor: text("actor").notNull().default(""),
  kind: text("kind").notNull().default("internal"),
  status: text("status").notNull().default("passed"),
  summary: text("summary").notNull().default(""),
  detailsJson: text("details_json").notNull().default("[]"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
