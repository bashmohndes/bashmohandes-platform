-- تحقق بعد الربط: المدير، السعر، الامتحانات، وbucket الإيصالات.
select 'admins' as check_name, count(*)::text as result from public.profiles where role='admin'
union all select 'price', (value->>'monthly_price') from public.settings where key='subscription'
union all select 'exams_draft', count(*)::text from public.exams where status='draft'
union all select 'exams_published', count(*)::text from public.exams where status='published'
union all select 'receipts_bucket', count(*)::text from storage.buckets where id='receipts' and public=false
union all select 'profiles', count(*)::text from public.profiles;
