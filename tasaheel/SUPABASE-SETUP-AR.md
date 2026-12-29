# ربط Supabase بمنصة تساهيل — خطوات المالك بالضبط

الرابط الحي: https://yaserwd65-ctrl.github.io/bashmohandes-platform/
المستودع: https://github.com/yaserwd65-ctrl/bashmohandes-platform

> ما ترسل أي مفتاح في المحادثة. مفتاح `service_role` ما يتحط في GitHub ولا في التطبيق نهائياً؛ البنحطو بس `SUPABASE_URL` و`SUPABASE_ANON_KEY` (anon العام) في GitHub Variables.

## 1) أنشئ مشروع Supabase المجاني (خطوتك الأولى)
1. افتح: https://supabase.com/dashboard
2. ادوس **Sign in with GitHub** وسجّل بحسابك.
3. ادوس **New project**.
4. الاسم: `bashmohandes-tasaheel`
5. كلمة مرور قاعدة البيانات: ادوس **Generate a password** واحفظها عندك في مكان آمن (ما ترسلها هنا).
6. المنطقة Region: اختار الأقرب ليك المتاحة مجاناً.
7. الخطة: **Free**. بعدين ادوس **Create new project** وانتظر يجهز.

## 2) شغّل الجداول والحماية
1. من الشمال ادوس **SQL Editor** ← **New query**.
2. افتح ملف `schema.sql` من المستودع (فرع `tasaheel-final` ← مجلد `tasaheel/supabase/`)، انسخ محتواه كاملاً والصقو، وادوس **Run**. لازم تظهر رسالة نجاح.
3. **New query** تاني، والصق محتوى `seed-exams.sql` بنفس الطريقة وادوس **Run**.
   - الامتحانات بتنزل مسودة `draft`، وما بتظهر للطلاب إلا بعد اعتمادك.
   - `schema.sql` بينشئ كمان bucket خاص `receipts` لإشعارات التحويل، وملف الطالب بيتنشئ تلقائياً عند إنشاء الحساب.

## 3) انشر الدالتين
من الشمال **Edge Functions** ← **Deploy a new function** ← **Via Editor**:
1. الاسم بالضبط: `grade-exam` — الصق محتوى `supabase/functions/grade-exam/index.ts` — ادوس **Deploy function**.
2. كرر بالاسم بالضبط: `approve-payment` — الصق محتوى `supabase/functions/approve-payment/index.ts` — ادوس **Deploy function**.
- خلي **Verify JWT** مفعّلة زي ما هي. الدالتان بتقرآن `SUPABASE_URL` و`SUPABASE_ANON_KEY` من بيئة Supabase تلقائياً، ما محتاج تضيف أسرار.

## 4) اضبط روابط الدخول
**Authentication** ← **URL Configuration**:
- **Site URL**: `https://yaserwd65-ctrl.github.io/bashmohandes-platform/`
- **Redirect URLs** ← **Add URL**: نفس الرابط فوق. بعدين **Save**.

## 5) حط القيم العامة في GitHub Variables
1. في Supabase: **Project Settings** ← **API** — انسخ **Project URL** ومفتاح **anon public**.
2. في GitHub افتح المستودع ← **Settings** ← **Secrets and variables** ← **Actions** ← تبويب **Variables**.
3. ادوس **New repository variable** مرتين:
   - الاسم `SUPABASE_URL` والقيمة Project URL.
   - الاسم `SUPABASE_ANON_KEY` والقيمة مفتاح anon public.
4. ما تحط `service_role` هنا نهائياً.

## 6) فعّل النشر من Variables
النشر الحالي من فرع `gh-pages` ما بيقرأ Variables؛ عشان القيم توصل الموقع:
1. في المستودع (فرع `tasaheel-final`) انسخ محتوى `tasaheel/pages-tasaheel.yml.example` إلى ملف جديد `.github/workflows/pages-tasaheel.yml` (زر **Add file** ← **Create new file** واكتب المسار كاملاً).
2. **Settings** ← **Pages** ← Source: **GitHub Actions**.
3. تبويب **Actions** ← **Deploy Tasaheel to GitHub Pages** ← **Run workflow** ← **Run workflow**.
4. بعد النجاح افتح الرابط الحي؛ رسالة «قاعدة البيانات غير مربوطة» لازم تختفي.

## 7) عيّن نفسك مديراً
1. افتح المنصة وأنشئ حسابك من «حسابي ← إنشاء حساب» (وأكّد بريدك لو وصلتك رسالة).
2. ارجع Supabase ← **SQL Editor** ← **New query**، والصق محتوى `supabase/make-admin.sql` بعد تبديل البريد ببريدك، وادوس **Run**.
3. للتحقق الصق محتوى `supabase/verify.sql` وادوس **Run**؛ لازم تشوف حسابك `admin` والسعر 35000 والامتحانات مسودة.

## 8) اختبار أخير قبل الطلاب
- سجّل طالب تجريبي: المحتوى المدفوع مقفل، ورفع إشعار التحويل بيوصلك في «المدير ← المدفوعات».
- اقبل الدفع: الاشتراك يفتح 30 يوماً. الامتحان ما بيظهر إلا بعد إكمال المستوى واعتمادك للامتحان، والإجابات ما بتظهر قبل التسليم.
