-- بذور آمنة: أسعار وبنوك موثقة من إعدادات المالك السابقة فقط.
-- لا تلمس أي قيمة ضبطها المالك؛ تملأ الفارغ فقط.
UPDATE level_configs SET fee_sdg = 45000 WHERE level = 'KIDS' AND fee_sdg IS NULL;
--> statement-breakpoint
UPDATE level_configs SET fee_sdg = 40000 WHERE level = 'A1' AND fee_sdg IS NULL;
--> statement-breakpoint
UPDATE level_configs SET fee_sdg = 47000 WHERE level = 'A2' AND fee_sdg IS NULL;
--> statement-breakpoint
UPDATE level_configs SET fee_sdg = 52000 WHERE level = 'B1' AND fee_sdg IS NULL;
--> statement-breakpoint
UPDATE level_configs SET fee_sdg = 100000 WHERE level = 'DEEP' AND fee_sdg IS NULL;
--> statement-breakpoint
UPDATE level_configs SET bankak_name = 'عمار عبدالحليم الشاذلي', bankak_account = '9843209' WHERE bankak_account = '';
--> statement-breakpoint
INSERT INTO payment_methods (id, name, provider, scope, account_name, account_number, instructions, currency, country_scope, verification_mode, gateway_status, is_active, sort_order, created_at)
SELECT 'seed-bankak', 'بنكك Bankak', 'bankak', 'sudan', 'عمار عبدالحليم الشاذلي', '9843209', 'حوّل المبلغ المطلوب تمامًا ثم اكتب آخر 4 أرقام من الرقم المرجعي وارفع صورة الإشعار.', 'SDG', 'السودان', 'manual', 'not_configured', 1, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM payment_methods WHERE provider = 'bankak');
--> statement-breakpoint
INSERT INTO payment_methods (id, name, provider, scope, account_name, account_number, instructions, currency, country_scope, verification_mode, gateway_status, is_active, sort_order, created_at)
SELECT 'seed-fawry', 'فوري Fawry', 'fawry', 'sudan', 'عمار عبدالحليم الشاذلي', '52099405', 'حوّل المبلغ المطلوب تمامًا ثم اكتب آخر 4 أرقام من الرقم المرجعي وارفع صورة الإشعار.', 'SDG', 'السودان', 'manual', 'not_configured', 1, 2, 0
WHERE NOT EXISTS (SELECT 1 FROM payment_methods WHERE provider = 'fawry');
--> statement-breakpoint
INSERT INTO payment_methods (id, name, provider, scope, account_name, account_number, instructions, currency, country_scope, verification_mode, gateway_status, is_active, sort_order, created_at)
SELECT 'seed-ocash', 'أوكاش OCash', 'ocash', 'sudan', 'عمار عبدالحليم الشاذلي', '1513710', 'حوّل المبلغ المطلوب تمامًا ثم اكتب آخر 4 أرقام من الرقم المرجعي وارفع صورة الإشعار.', 'SDG', 'السودان', 'manual', 'not_configured', 1, 3, 0
WHERE NOT EXISTS (SELECT 1 FROM payment_methods WHERE provider = 'ocash');
--> statement-breakpoint
INSERT INTO payment_methods (id, name, provider, scope, account_name, account_number, instructions, currency, country_scope, verification_mode, gateway_status, is_active, sort_order, created_at)
SELECT 'seed-mazare', 'مصرف المزارع Al-Mazare', 'mazare', 'sudan', 'عمار عبدالحليم الشاذلي', '01000553796', 'حوّل المبلغ المطلوب تمامًا ثم اكتب آخر 4 أرقام من الرقم المرجعي وارفع صورة الإشعار.', 'SDG', 'السودان', 'manual', 'not_configured', 1, 5, 0
WHERE NOT EXISTS (SELECT 1 FROM payment_methods WHERE provider = 'mazare');
--> statement-breakpoint
INSERT INTO payment_methods (id, name, provider, scope, account_name, account_number, instructions, currency, country_scope, verification_mode, gateway_status, is_active, sort_order, created_at)
SELECT 'seed-aminplus', 'أمين بلس Amin Plus', 'aminplus', 'sudan', 'عمار عبدالحليم الشاذلي', '309042', 'حوّل المبلغ المطلوب تمامًا ثم اكتب آخر 4 أرقام من الرقم المرجعي وارفع صورة الإشعار.', 'SDG', 'السودان', 'manual', 'not_configured', 1, 6, 0
WHERE NOT EXISTS (SELECT 1 FROM payment_methods WHERE provider = 'aminplus');
