-- =====================================================================
--  إصلاح: «violates foreign key constraint user_roles_user_id_fkey»
--  يحدث عندما يوجد حساب دخول بلا ملف شخصي (profiles).
--  الصق هذا الملف كاملاً في Supabase > SQL Editor ثم اضغط Run. آمن للتكرار.
-- =====================================================================

-- 1) أنشئ ملفاً شخصياً لكل حساب دخول ليس له ملف
insert into public.profiles (id, full_name, username)
select u.id,
       coalesce(u.raw_user_meta_data->>'full_name', ''),
       case when u.email like '%@rahman.app' then split_part(u.email, '@', 1) end
  from auth.users u
 where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict do nothing;

-- 2) التعديل: ينشئ الملف إن لم يكن موجوداً
create or replace function public.admin_update_user(p_user uuid, p_full_name text, p_roles text[], p_scopes jsonb,
                                                    p_phone text default null, p_gender text default null) returns void
language plpgsql security definer set search_path = public as $$
declare sc jsonb;
begin
  if not public.is_manager() then raise exception 'غير مسموح: للمدير فقط'; end if;
  if 'manager' = any(p_roles) and not exists (select 1 from profiles where id = auth.uid() and is_founder) then
    raise exception 'منح دور المدير للمؤسس فقط';
  end if;
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'هذا الحساب لم يعد موجوداً، حدّث الصفحة';
  end if;
  insert into profiles (id, full_name) values (p_user, p_full_name) on conflict (id) do nothing;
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

-- 3) الإنشاء: لا يعتمد على المُشغِّل (trigger) لإنشاء الملف
create or replace function public.admin_create_user(
  p_login text, p_password text, p_full_name text, p_roles text[],
  p_scopes jsonb default '[]'::jsonb, p_phone text default null, p_gender text default null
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
  if exists (select 1 from auth.users where email = em) then raise exception 'اسم الدخول مستخدم مسبقاً، اختر اسماً آخر'; end if;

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

  insert into profiles (id, full_name) values (uid, p_full_name) on conflict (id) do nothing;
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

revoke execute on function public.admin_update_user(uuid, text, text[], jsonb, text, text) from public, anon;
revoke execute on function public.admin_create_user(text, text, text, text[], jsonb, text, text) from public, anon;
grant  execute on function public.admin_update_user(uuid, text, text[], jsonb, text, text) to authenticated;
grant  execute on function public.admin_create_user(text, text, text, text[], jsonb, text, text) to authenticated;

select 'تم إصلاح الحسابات ✅' as result;
