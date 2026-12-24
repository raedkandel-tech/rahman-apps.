-- 010: automatic backup of «حساباتي» (personal accounts) for whoever signs in with Google.
-- Each person sees only their own copies. Three copies are kept:
--   latest = the last backup · daily = the copy of the day before · old = what was on the server
--   before another phone was linked (so nothing is lost by mistake).
-- Safe to run more than once.

create table if not exists public.hisabati_backups (
  user_id uuid not null references auth.users(id) on delete cascade,
  slot text not null check (slot in ('latest', 'daily', 'old')),
  data text not null check (length(data) < 40000000),
  updated_at timestamptz not null default now(),
  primary key (user_id, slot)
);
alter table public.hisabati_backups enable row level security;
revoke all on public.hisabati_backups from anon, authenticated;

-- save a new copy (the previous one becomes «daily» once a day)
create or replace function public.hisabati_backup_put(p_data text, p_keep_old boolean default false)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t timestamptz := now();
begin
  if uid is null then raise exception 'سجّل الدخول أولاً' using errcode = '42501'; end if;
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
  select b.data, b.updated_at from hisabati_backups b where b.user_id = auth.uid() and b.slot = p_slot;
$$;

create or replace function public.hisabati_backup_list()
returns table (slot text, updated_at timestamptz, size int) language sql stable security definer set search_path = public as $$
  select b.slot, b.updated_at, length(b.data) from hisabati_backups b where b.user_id = auth.uid() order by b.updated_at desc;
$$;

revoke all on function public.hisabati_backup_put(text, boolean) from public, anon;
revoke all on function public.hisabati_backup_get(text) from public, anon;
revoke all on function public.hisabati_backup_list() from public, anon;
grant execute on function public.hisabati_backup_put(text, boolean) to authenticated;
grant execute on function public.hisabati_backup_get(text) to authenticated;
grant execute on function public.hisabati_backup_list() to authenticated;

select 'تم تفعيل النسخ التلقائي لحساباتي ✅' as result;
