-- 011: automatic backup for «طلاقة» (and later apps): each person's own copy, under their Google account.
-- Safe to run more than once.

create table if not exists public.app_backups (
  user_id uuid not null references auth.users(id) on delete cascade,
  app text not null check (app ~ '^[a-z]{2,20}$'),
  data text not null check (length(data) < 20000000),
  updated_at timestamptz not null default now(),
  primary key (user_id, app)
);
alter table public.app_backups enable row level security;
revoke all on public.app_backups from anon, authenticated;

create or replace function public.app_backup_put(p_app text, p_data text)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t timestamptz := now();
begin
  if uid is null then raise exception 'سجّل الدخول أولاً' using errcode = '42501'; end if;
  insert into app_backups (user_id, app, data, updated_at) values (uid, p_app, p_data, t)
  on conflict (user_id, app) do update set data = excluded.data, updated_at = excluded.updated_at;
  return t;
end $$;

create or replace function public.app_backup_get(p_app text)
returns table (data text, updated_at timestamptz) language sql stable security definer set search_path = public as $$
  select b.data, b.updated_at from app_backups b where b.user_id = auth.uid() and b.app = p_app;
$$;

revoke all on function public.app_backup_put(text, text) from public, anon;
revoke all on function public.app_backup_get(text) from public, anon;
grant execute on function public.app_backup_put(text, text) to authenticated;
grant execute on function public.app_backup_get(text) to authenticated;

select 'تم تفعيل النسخ التلقائي لطلاقة ✅' as result;
