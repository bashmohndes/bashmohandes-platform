-- علومك — إصلاح ٢ (آمن للتشغيل أكثر من مرة)
-- الصقه كاملاً في Supabase SQL Editor ثم Run
-- الغرض: تاريخ إرسال طلب الاشتراك يظهر للمدير في بطاقة المراجعة
-- (الاسم / التاريخ / المبلغ المحول / رقم العملية)،
-- وضمان صلاحيات قراءة المدير للملفات والإشعارات.

-- 1) عمود تاريخ الإرسال في طلبات الاشتراك + تعبئة الصفوف القديمة الفارغة
alter table public.subscriptions
  add column if not exists created_at timestamptz default now();
update public.subscriptions set created_at = now() where created_at is null;
alter table public.subscriptions
  alter column created_at set default now();

-- 2) المدير يقرأ أسماء الطلاب لبطاقة مراجعة الدفع (RLS يبقى مفعلاً)
alter table public.profiles enable row level security;
drop policy if exists "admin profiles read" on public.profiles;
create policy "admin profiles read" on public.profiles
  for select using (public.is_admin());

-- 3) المدير يقرأ صور الإشعارات من الحاوية الخاصة (رابط موقّع مؤقت من التطبيق)
insert into storage.buckets(id,name,public) values('receipts','receipts',false)
on conflict(id) do nothing;
drop policy if exists "own receipt read" on storage.objects;
create policy "own receipt read" on storage.objects for select to authenticated
  using (bucket_id='receipts' and ((storage.foldername(name))[1]=auth.uid()::text
    or public.is_admin()));

-- 4) تأكيد: لا تُقبل تحويلة ناقصة عن سعر الاشتراك من الخادم أيضاً
-- (submit_subscription الحالية ترفض أي مبلغ لا يساوي السعر بالضبط؛
--  هذا التعليق توثيق فقط ولا يغيّر الدالة.)
