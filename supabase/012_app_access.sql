-- 012: only the accounts you create may open the apps.
-- Each account gets a list of apps it may open (academy, hisabati, talaqa, rafiq, matjari).
-- The founder opens every app. Anyone else (for example a stranger who signs in with Google) is refused,
-- by the apps and by the server: their backup functions refuse them too.
-- Safe to run more than once.

create table if not exists public.app_access (
  user_id uuid not null references public.profiles(id) on delete cascade,
  app text not null check (app in ('academy', 'hisabati', 'talaqa', 'rafiq', 'matjari')),
  primary key (user_id, app)
);
alter table public.app_access enable row level security;
revoke all on public.app_access from anon, authenticated;

-- who may open which app
create or replace function public.app_allowed(p_app text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles p
    where p.id = auth.uid() and p.active
      and (p.is_founder or exists (select 1 from app_access a where a.user_id = p.id and a.app = p_app))
  );
$$;

-- what an app asks when it opens: may this account open me?
create or replace function public.my_access(p_app text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'ok', public.app_allowed(p_app),
    'name', coalesce((select nullif(full_name, '') from profiles where id = auth.uid()),
                     (select username from profiles where id = auth.uid()), ''));
$$;

-- the manager chooses the apps of each account
create or replace function public.admin_set_apps(p_user uuid, p_apps text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'غير مسموح: للمدير فقط'; end if;
  delete from app_access where user_id = p_user;
  insert into app_access (user_id, app) select p_user, a from unnest(coalesce(p_apps, '{}')) a on conflict do nothing;
  insert into audit_log (actor, action, target, details) values (auth.uid(), 'set_apps', p_user, jsonb_build_object('apps', p_apps));
end $$;

create or replace function public.admin_app_access()
returns table (user_id uuid, app text) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'غير مسموح: للمدير فقط'; end if;
  return query select a.user_id, a.app from app_access a;
end $$;

-- the accounts that already work keep working:
--   school staff → academy + rafiq · students → rafiq · whoever already saved a backup → that app
insert into app_access (user_id, app)
  select distinct r.user_id, x.app from user_roles r
  cross join lateral (values ('academy'), ('rafiq')) x(app)
  where r.role <> 'student' or x.app = 'rafiq'
on conflict do nothing;
insert into app_access (user_id, app) select distinct b.user_id, 'hisabati' from hisabati_backups b join profiles p on p.id = b.user_id on conflict do nothing;
insert into app_access (user_id, app) select distinct b.user_id, b.app from app_backups b join profiles p on p.id = b.user_id where b.app in ('talaqa', 'rafiq', 'matjari') on conflict do nothing;

-- the backups refuse accounts that may not open the app
create or replace function public.hisabati_backup_put(p_data text, p_keep_old boolean default false)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t timestamptz := now();
begin
  if uid is null then raise exception 'سجّل الدخول أولاً' using errcode = '42501'; end if;
  if not public.app_allowed('hisabati') then raise exception 'هذا الحساب غير مصرّح له بتطبيق حساباتي' using errcode = '42501'; end if;
  if p_keep_old then
    insert into hisabati_backups (user_id, slot, data, updated_at)
      select user_id, 'old', data, updated_at from hisabati_backups where user_id = uid and slot = 'latest'
    on conflict (user_id, slot) do update set data = excluded.data, updated_at = excluded.updated_at;
  end if;
  insert into hisabati_backups (user_id, slot, data, updated_at)
    select user_id, 'daily', data, updated_at from hisabati_backups
     where user_id = uid and slot = 'latest' and updated_at::date < t::date
  on conflict (user_id, slot) do update set data = excluded.data, updated_at = excluded.updated_at;
  insert into hisabati_backups (user_id, slot, data, updated_at) values (uid, 'latest', p_data, t)
  on conflict (user_id, slot) do update set data = excluded.data, updated_at = excluded.updated_at;
  return t;
end $$;

create or replace function public.hisabati_backup_get(p_slot text default 'latest')
returns table (data text, updated_at timestamptz) language sql stable security definer set search_path = public as $$
  select b.data, b.updated_at from hisabati_backups b where b.user_id = auth.uid() and b.slot = p_slot and public.app_allowed('hisabati');
$$;

create or replace function public.hisabati_backup_list()
returns table (slot text, updated_at timestamptz, size int) language sql stable security definer set search_path = public as $$
  select b.slot, b.updated_at, length(b.data) from hisabati_backups b where b.user_id = auth.uid() and public.app_allowed('hisabati') order by b.updated_at desc;
$$;

create or replace function public.app_backup_put(p_app text, p_data text)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t timestamptz := now();
begin
  if uid is null then raise exception 'سجّل الدخول أولاً' using errcode = '42501'; end if;
  if not public.app_allowed(p_app) then raise exception 'هذا الحساب غير مصرّح له بهذا التطبيق' using errcode = '42501'; end if;
  insert into app_backups (user_id, app, data, updated_at) values (uid, p_app, p_data, t)
  on conflict (user_id, app) do update set data = excluded.data, updated_at = excluded.updated_at;
  return t;
end $$;

create or replace function public.app_backup_get(p_app text)
returns table (data text, updated_at timestamptz) language sql stable security definer set search_path = public as $$
  select b.data, b.updated_at from app_backups b where b.user_id = auth.uid() and b.app = p_app and public.app_allowed(p_app);
$$;

revoke all on function public.app_allowed(text) from public, anon;
revoke all on function public.my_access(text) from public, anon;
revoke all on function public.admin_set_apps(uuid, text[]) from public, anon;
revoke all on function public.admin_app_access() from public, anon;
grant execute on function public.app_allowed(text) to authenticated;
grant execute on function public.my_access(text) to authenticated;
grant execute on function public.admin_set_apps(uuid, text[]) to authenticated;
grant execute on function public.admin_app_access() to authenticated;

-- who may open what now (check that your own account is here as the founder)
select coalesce(nullif(p.full_name, ''), p.username, u.email) as "الحساب",
       case when p.is_founder then 'كل التطبيقات (المؤسس)'
            else coalesce((select string_agg(a.app, ' · ' order by a.app) from app_access a where a.user_id = p.id), '— لا شيء —') end as "التطبيقات",
       case when p.active then 'فعّال' else 'موقوف' end as "الحالة"
from profiles p join auth.users u on u.id = p.id
order by p.is_founder desc, p.created_at;
