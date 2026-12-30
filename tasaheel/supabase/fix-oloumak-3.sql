-- علومك — إصلاح ٣: محادثة داخل البرنامج بين الطالب والمدير (آمن للتشغيل أكثر من مرة)
-- الصقه كاملاً في Supabase SQL Editor ثم Run
-- الغرض: صورة إشعار التحويل تصل المدير في رسالة محادثة داخل البرنامج،
-- مع الاسم / التاريخ / المبلغ المحول / رقم العملية، ويرد المدير من نفس المحادثة.
-- الطالب يرى محادثته فقط، والمدير يرى كل المحادثات (RLS + دوال خادم).

-- 1) الجداول: محادثة واحدة لكل طالب، ورسائلها
create table if not exists public.conversations(
  id bigint generated always as identity primary key,
  student_id uuid not null unique references public.profiles(id) on delete cascade,
  subscription_id int references public.subscriptions(id) on delete set null,
  admin_unread int not null default 0,
  student_unread int not null default 0,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now());
create table if not exists public.messages(
  id bigint generated always as identity primary key,
  conversation_id bigint not null references public.conversations(id) on delete cascade,
  sender_id uuid not null,
  sender_role text not null check(sender_role in ('student','admin')),
  body text,
  receipt_path text,
  subscription_id int references public.subscriptions(id) on delete set null,
  created_at timestamptz not null default now());
create index if not exists messages_conversation_idx
  on public.messages(conversation_id, created_at);
create index if not exists conversations_last_message_idx
  on public.conversations(last_message_at desc);

-- 2) الحماية: قراءة فقط لصاحب المحادثة أو المدير، والكتابة عبر الدوال أدناه فقط
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
drop policy if exists "own conversation read" on public.conversations;
create policy "own conversation read" on public.conversations
  for select using (auth.uid()=student_id or public.is_admin());
drop policy if exists "own messages read" on public.messages;
create policy "own messages read" on public.messages
  for select using (public.is_admin() or exists(
    select 1 from public.conversations c
    where c.id=conversation_id and c.student_id=auth.uid()));

-- 3) إنشاء/تحديث محادثة الدفع: تُستدعى من التطبيق بعد رفع الإشعار بنجاح
create or replace function public.start_payment_chat(
  p_subscription_id int, p_body text, p_receipt_path text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_conv bigint; v_msg bigint; v_sub record;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into v_sub from public.subscriptions where id=p_subscription_id;
  if not found or v_sub.user_id<>auth.uid() then
    raise exception 'payment not found';
  end if;
  insert into public.conversations(student_id, subscription_id, admin_unread)
    values(auth.uid(), p_subscription_id, 1)
  on conflict(student_id) do update
    set subscription_id=excluded.subscription_id, last_message_at=now(),
        admin_unread=public.conversations.admin_unread+1
  returning id into v_conv;
  insert into public.messages(conversation_id, sender_id, sender_role, body,
      receipt_path, subscription_id)
    values(v_conv, auth.uid(), 'student', p_body, p_receipt_path, p_subscription_id)
  returning id into v_msg;
  return jsonb_build_object('conversation_id',v_conv,'message_id',v_msg);
end $$;

-- 4) محادثة الطالب (تُنشأ عند أول فتح لقسم «رسائلي» إن لم توجد)
create or replace function public.ensure_my_conversation()
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_conv bigint;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if public.is_admin() then raise exception 'admin only'; end if;
  insert into public.conversations(student_id) values(auth.uid())
  on conflict(student_id) do update set student_id=excluded.student_id
  returning id into v_conv;
  return jsonb_build_object('conversation_id',v_conv);
end $$;

-- 5) إرسال رسالة نصية (طالب في محادثته، أو المدير في أي محادثة)
create or replace function public.send_chat_message(
  p_conversation_id bigint, p_body text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_conv record; v_msg bigint; v_admin boolean;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if coalesce(trim(p_body),'')='' then raise exception 'empty message'; end if;
  select * into v_conv from public.conversations where id=p_conversation_id;
  if not found then raise exception 'conversation not found'; end if;
  v_admin := public.is_admin();
  if not v_admin and v_conv.student_id<>auth.uid() then
    raise exception 'permission denied';
  end if;
  insert into public.messages(conversation_id, sender_id, sender_role, body)
    values(p_conversation_id, auth.uid(),
           case when v_admin then 'admin' else 'student' end, trim(p_body))
  returning id into v_msg;
  update public.conversations set last_message_at=now(),
    admin_unread = admin_unread + case when v_admin then 0 else 1 end,
    student_unread = student_unread + case when v_admin then 1 else 0 end
  where id=p_conversation_id;
  return jsonb_build_object('message_id',v_msg);
end $$;

-- 6) قائمة المحادثات: المدير يرى الكل، الطالب يرى محادثته فقط
create or replace function public.list_conversations()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_admin boolean; v_rows jsonb;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  v_admin := public.is_admin();
  select coalesce(jsonb_agg(row_to_json(t) order by t.last_message_at desc),'[]'::jsonb)
  into v_rows from (
    select c.id, c.student_id, c.subscription_id, c.created_at, c.last_message_at,
      c.admin_unread, c.student_unread,
      p.name as student_name, p.college, p.department,
      s.status as subscription_status, s.amount, s.reference, s.receipt_url,
      (select m.body from public.messages m where m.conversation_id=c.id
        order by m.created_at desc, m.id desc limit 1) as last_body,
      (select m.sender_role from public.messages m where m.conversation_id=c.id
        order by m.created_at desc, m.id desc limit 1) as last_sender_role
    from public.conversations c
    left join public.profiles p on p.id=c.student_id
    left join public.subscriptions s on s.id=c.subscription_id
    where v_admin or c.student_id=auth.uid()
  ) t;
  return v_rows;
end $$;

-- 7) رسائل محادثة + تعليمها مقروءة لمن فتحها
create or replace function public.get_conversation_messages(p_conversation_id bigint)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_conv record; v_admin boolean; v_rows jsonb;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into v_conv from public.conversations where id=p_conversation_id;
  if not found then raise exception 'conversation not found'; end if;
  v_admin := public.is_admin();
  if not v_admin and v_conv.student_id<>auth.uid() then
    raise exception 'permission denied';
  end if;
  update public.conversations
    set admin_unread = case when v_admin then 0 else admin_unread end,
        student_unread = case when v_admin then student_unread else 0 end
  where id=p_conversation_id;
  select coalesce(jsonb_agg(row_to_json(t) order by t.created_at, t.id),'[]'::jsonb)
  into v_rows from (
    select m.id, m.conversation_id, m.sender_id, m.sender_role, m.body,
      m.receipt_path, m.subscription_id, m.created_at,
      s.amount, s.reference, s.status as subscription_status
    from public.messages m
    left join public.subscriptions s on s.id=m.subscription_id
    where m.conversation_id=p_conversation_id
  ) t;
  return v_rows;
end $$;

-- 8) عدد الرسائل غير المقروءة (شارة التنبيه)
create or replace function public.chat_unread_count()
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_count int;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if public.is_admin() then
    select coalesce(sum(admin_unread),0) into v_count from public.conversations;
  else
    select coalesce(sum(student_unread),0) into v_count
      from public.conversations where student_id=auth.uid();
  end if;
  return jsonb_build_object('unread', v_count);
end $$;

grant execute on function public.start_payment_chat(int,text,text) to authenticated;
grant execute on function public.ensure_my_conversation() to authenticated;
grant execute on function public.send_chat_message(bigint,text) to authenticated;
grant execute on function public.list_conversations() to authenticated;
grant execute on function public.get_conversation_messages(bigint) to authenticated;
grant execute on function public.chat_unread_count() to authenticated;
