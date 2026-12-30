-- علومك fix-7: سجل محاولات دخول المالك (Hidden Owner Access)
-- يُشغَّل مرة واحدة في Supabase SQL Editor. آمن للتكرار (idempotent).
-- البصمة وحدها لا تفتح شيئاً: اللوحة تُفتح فقط بعد تحقق الخادم أن دور
-- الحساب المسجل admin. هذا الملف يضيف سجل المحاولات فقط.

create table if not exists public.owner_access_log (
  id bigint generated always as identity primary key,
  user_id uuid,
  email text,
  result text not null check (result in
    ('opened','denied_not_admin','denied_biometric','login_required',
     'idle_timeout','revoked_others')),
  method text,
  created_at timestamptz not null default now()
);

alter table public.owner_access_log enable row level security;

-- القراءة للمدير فقط. لا إدخال مباشر من العميل: الإدخال عبر الدالة أدناه.
drop policy if exists "owner log admin read" on public.owner_access_log;
create policy "owner log admin read" on public.owner_access_log
  for select using (public.is_admin());

create or replace function public.log_owner_attempt(p_result text, p_method text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
begin
  if p_result not in ('opened','denied_not_admin','denied_biometric',
                      'login_required','idle_timeout','revoked_others') then
    return;
  end if;
  select email into v_email from auth.users where id = auth.uid();
  insert into public.owner_access_log (user_id, email, result, method)
  values (auth.uid(), v_email, p_result, left(coalesce(p_method,''), 40));
end;
$$;

revoke all on function public.log_owner_attempt(text, text) from public;
grant execute on function public.log_owner_attempt(text, text) to anon, authenticated;
