# نشر تساهيل على GitHub Pages والربط بـ Supabase

## الحالة بصدق
- الكود مرفوع في فرع `tasaheel-final` داخل مجلد `tasaheel/` حتى لا يمس منصة Railway الحالية على `main`.
- المستودع خاص. GitHub Pages المجاني للمستودعات الخاصة غير متاح في الخطة المجانية؛ التفعيل يحتاج جعل المستودع عاماً أو خطة مدفوعة. لا تجعل المستودع عاماً قبل مراجعة كل ملفاته القديمة.
- البديل المجاني بلا بطاقة: اربط نفس المستودع/الفرع بـ Cloudflare Pages أو Netlify أو Vercel واختر مجلد النشر بعد تجهيز الواجهة، أو فعّل Pages بعد قرارك بشأن خصوصية المستودع.

## خطوات المالك
1. أنشئ مشروع Supabase مجانياً بحسابك.
2. في SQL Editor شغّل `supabase/schema.sql` ثم `supabase/seed-exams.sql`.
3. انشر الدالتين: `supabase functions deploy grade-exam` و`supabase functions deploy approve-payment` (من مجلد المشروع بعد نسخ `server/` إلى `supabase/functions/` إن طلبت الأداة ذلك).
4. في GitHub: Settings ← Secrets and variables ← Actions ← Variables أضف `SUPABASE_URL` و`SUPABASE_ANON_KEY` (مفتاح anon العام فقط؛ لا تضع service_role أبداً في الواجهة أو المستودع).
5. عيّن حسابك `role=admin` من Table Editor مرة واحدة، واعتمد المحتوى والامتحانات من لوحة المدير.
6. ملف الـworkflow جاهز في `tasaheel/pages-tasaheel.yml.example`؛ انسخه إلى `.github/workflows/pages-tasaheel.yml` في المستودع (صلاحية التكامل الحالي لا تسمح برفع ملفات workflows). ثم Settings ← Pages ← Source: GitHub Actions، وActions ← Deploy Tasaheel to GitHub Pages ← Run workflow. الرابط المتوقع بعد النجاح: https://yaserwd65-ctrl.github.io/bashmohandes-platform/

## ما لم يُرفع عمداً
مفتاح التوقيع وكلمة مروره، ملفات APK، `node_modules`، و`data/english_data.json` (مرجع خادم فقط). احفظ مفتاح التوقيع من الحزمة الأصلية بأمان خارج المستودع.
