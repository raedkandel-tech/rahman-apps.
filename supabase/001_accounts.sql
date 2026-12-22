-- =====================================================================
--  مدرسة الرحمن القرآنية — الحسابات المركزية والمراكز (الخطوة 1)
--  الصق هذا الملف كاملاً في Supabase > SQL Editor ثم اضغط Run
--  آمن للتشغيل أكثر من مرة.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- المراكز وأقسامها ----------
create table if not exists public.centers (
  id          serial primary key,
  name        text not null unique,
  has_male    boolean not null default true,
  has_female  boolean not null default false,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

insert into public.centers (name, has_male, has_female) values
  ('مركز الرحمن',                     true, true),
  ('أكاديمية الرحمن القرآنية أونلاين', true, true),
  ('مركز الطائي',                     true, false),
  ('مركز فاطمة',                      true, false)
on conflict (name) do nothing;

-- ---------- الملف الشخصي لكل حساب ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  username    text unique,
  phone       text,
  gender      text check (gender in ('male','female')),
  is_founder  boolean not null default false,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  created_by  uuid
);

-- الأدوار: manager = المدير والمالي، admin = إداري، examiner = مختبر، teacher = معلم
-- الحساب الواحد يمكن أن يحمل أكثر من دور (مثلاً معلم + مختبر)
create table if not exists public.user_roles (
  user_id  uuid not null references public.profiles(id) on delete cascade,
  role     text not null check (role in ('manager','admin','examiner','teacher')),
  primary key (user_id, role)
);

-- نطاق العمل: أي مركز وأي قسم (ذكور/إناث). المدير يرى كل شيء دون نطاق.
create table if not exists public.user_scopes (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  center_id  int  not null references public.centers(id) on delete cascade,
  section    text not null check (section in ('male','female')),
  primary key (user_id, center_id, section)
);

create table if not exists public.audit_log (
  id         bigserial primary key,
  at         timestamptz not null default now(),
  actor      uuid,
  action     text not null,
  target     uuid,
  details    jsonb
);

-- ---------- دوال الصلاحيات ----------
create or replace function public.is_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles p
    where p.id = auth.uid() and p.active
      and (p.is_founder or exists (select 1 from user_roles r where r.user_id = p.id and r.role = 'manager'))
  );
$$;

create or replace function public.has_role(r text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles p join user_roles ur on ur.user_id = p.id
    where p.id = auth.uid() and p.active and ur.role = r
  );
$$;

create or replace function public.can_access(c int, s text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_manager() or exists (
    select 1 from profiles p join user_scopes us on us.user_id = p.id
    where p.id = auth.uid() and p.active and us.center_id = c and us.section = s
  );
$$;

-- ---------- أول حساب يُنشأ يصبح المؤسس تلقائياً ----------
create or replace function public.on_auth_user_created() returns trigger
language plpgsql security definer set search_path = public as $$
declare first_user boolean;
begin
  select not exists (select 1 from profiles where is_founder) into first_user;
  insert into profiles (id, full_name, is_founder)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), first_user)
  on conflict (id) do nothing;
  if first_user then
    insert into user_roles (user_id, role) values (new.id, 'manager') on conflict do nothing;
  end if;
  return new;
end $$;

drop trigger if exists trg_on_auth_user_created on auth.users;
create trigger trg_on_auth_user_created
  after insert on auth.users
  for each row execute function public.on_auth_user_created();

-- ---------- إدارة الحسابات (للمدير/المؤسس فقط) ----------
-- اسم الدخول بدون @ يتحول إلى بريد داخلي: name@rahman.app
create or replace function public.admin_create_user(
  p_login     text,
  p_password  text,
  p_full_name text,
  p_roles     text[],
  p_scopes    jsonb default '[]'::jsonb,   -- مثال: [{"center_id":1,"section":"male"}]
  p_phone     text default null,
  p_gender    text default null
) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare
  uid uuid := gen_random_uuid();
  em  text;
  sc  jsonb;
begin
  if not public.is_manager() then raise exception 'غير مسموح: للمدير فقط'; end if;
  if length(coalesce(p_password,'')) < 6 then raise exception 'كلمة السر 6 أحرف على الأقل'; end if;
  if 'manager' = any(p_roles) and not exists (select 1 from profiles where id = auth.uid() and is_founder) then
    raise exception 'إنشاء حساب مدير للمؤسس فقط';
  end if;

  em := lower(trim(p_login));
  if position('@' in em) = 0 then em := em || '@rahman.app'; end if;
  if exists (select 1 from auth.users where email = em) then raise exception 'اسم الدخول مستخدم مسبقاً'; end if;

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, email_change, email_change_token_new, recovery_token)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', em,
          crypt(p_password, gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}'::jsonb,
          jsonb_build_object('full_name', p_full_name), now(), now(), '', '', '', '');

  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text,
          jsonb_build_object('sub', uid::text, 'email', em, 'email_verified', true),
          'email', now(), now(), now());

  update profiles set full_name = p_full_name, username = split_part(em,'@',1),
         phone = p_phone, gender = p_gender, created_by = auth.uid()
   where id = uid;

  insert into user_roles (user_id, role) select uid, unnest(p_roles) on conflict do nothing;

  for sc in select * from jsonb_array_elements(coalesce(p_scopes,'[]'::jsonb)) loop
    insert into user_scopes (user_id, center_id, section)
    values (uid, (sc->>'center_id')::int, sc->>'section') on conflict do nothing;
  end loop;

  insert into audit_log (actor, action, target, details)
  values (auth.uid(), 'create_user', uid, jsonb_build_object('login', em, 'roles', p_roles));
  return uid;
end $$;

-- تعطيل / تفعيل حساب
create or replace function public.admin_set_active(p_user uuid, p_active boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'غير مسموح: للمدير فقط'; end if;
  if exists (select 1 from profiles where id = p_user and is_founder) then raise exception 'لا يمكن تعطيل حساب المؤسس'; end if;
  update profiles set active = p_active where id = p_user;
  update auth.users set banned_until = case when p_active then null else 'infinity'::timestamptz end where id = p_user;
  insert into audit_log (actor, action, target) values (auth.uid(), case when p_active then 'enable_user' else 'disable_user' end, p_user);
end $$;

-- حذف حساب نهائياً
create or replace function public.admin_delete_user(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'غير مسموح: للمدير فقط'; end if;
  if exists (select 1 from profiles where id = p_user and is_founder) then raise exception 'لا يمكن حذف حساب المؤسس'; end if;
  insert into audit_log (actor, action, target) values (auth.uid(), 'delete_user', p_user);
  delete from auth.users where id = p_user;
end $$;

-- تغيير كلمة سر حساب
create or replace function public.admin_set_password(p_user uuid, p_password text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_manager() then raise exception 'غير مسموح: للمدير فقط'; end if;
  if length(coalesce(p_password,'')) < 6 then raise exception 'كلمة السر 6 أحرف على الأقل'; end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now() where id = p_user;
  insert into audit_log (actor, action, target) values (auth.uid(), 'set_password', p_user);
end $$;

-- تعديل الأدوار والنطاق
create or replace function public.admin_update_user(p_user uuid, p_full_name text, p_roles text[], p_scopes jsonb,
                                                    p_phone text default null, p_gender text default null) returns void
language plpgsql security definer set search_path = public as $$
declare sc jsonb;
begin
  if not public.is_manager() then raise exception 'غير مسموح: للمدير فقط'; end if;
  if 'manager' = any(p_roles) and not exists (select 1 from profiles where id = auth.uid() and is_founder) then
    raise exception 'منح دور المدير للمؤسس فقط';
  end if;
  update profiles set full_name = p_full_name, phone = p_phone, gender = p_gender where id = p_user;
  if not exists (select 1 from profiles where id = p_user and is_founder) then
    delete from user_roles where user_id = p_user;
    insert into user_roles (user_id, role) select p_user, unnest(p_roles) on conflict do nothing;
  end if;
  delete from user_scopes where user_id = p_user;
  for sc in select * from jsonb_array_elements(coalesce(p_scopes,'[]'::jsonb)) loop
    insert into user_scopes (user_id, center_id, section)
    values (p_user, (sc->>'center_id')::int, sc->>'section') on conflict do nothing;
  end loop;
  insert into audit_log (actor, action, target, details) values (auth.uid(), 'update_user', p_user, jsonb_build_object('roles', p_roles));
end $$;

-- ---------- حماية الجداول (RLS) ----------
alter table public.centers     enable row level security;
alter table public.profiles    enable row level security;
alter table public.user_roles  enable row level security;
alter table public.user_scopes enable row level security;
alter table public.audit_log   enable row level security;

drop policy if exists centers_read  on public.centers;
drop policy if exists centers_write on public.centers;
create policy centers_read  on public.centers for select to authenticated using (true);
create policy centers_write on public.centers for all    to authenticated using (public.is_manager()) with check (public.is_manager());

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (id = auth.uid() or public.is_manager());

drop policy if exists roles_read on public.user_roles;
create policy roles_read on public.user_roles for select to authenticated using (user_id = auth.uid() or public.is_manager());

drop policy if exists scopes_read on public.user_scopes;
create policy scopes_read on public.user_scopes for select to authenticated using (user_id = auth.uid() or public.is_manager());

drop policy if exists audit_read on public.audit_log;
create policy audit_read on public.audit_log for select to authenticated using (public.is_manager());

-- الكتابة على الحسابات تتم فقط عبر الدوال أعلاه
revoke insert, update, delete on public.profiles, public.user_roles, public.user_scopes, public.audit_log from anon, authenticated;
revoke all on public.centers, public.profiles, public.user_roles, public.user_scopes, public.audit_log from anon;

revoke execute on function public.admin_create_user(text,text,text,text[],jsonb,text,text) from public, anon;
revoke execute on function public.admin_set_active(uuid,boolean)       from public, anon;
revoke execute on function public.admin_delete_user(uuid)              from public, anon;
revoke execute on function public.admin_set_password(uuid,text)        from public, anon;
revoke execute on function public.admin_update_user(uuid,text,text[],jsonb,text,text) from public, anon;
grant  execute on function public.admin_create_user(text,text,text,text[],jsonb,text,text) to authenticated;
grant  execute on function public.admin_set_active(uuid,boolean)       to authenticated;
grant  execute on function public.admin_delete_user(uuid)              to authenticated;
grant  execute on function public.admin_set_password(uuid,text)        to authenticated;
grant  execute on function public.admin_update_user(uuid,text,text[],jsonb,text,text) to authenticated;

grant usage on schema public to authenticated;
grant select on public.centers, public.profiles, public.user_roles, public.user_scopes, public.audit_log to authenticated;
grant execute on function public.is_manager()            to authenticated;
grant execute on function public.has_role(text)          to authenticated;
grant execute on function public.can_access(int, text)   to authenticated;

select 'تم بنجاح ✅' as result, (select count(*) from public.centers) as centers;
