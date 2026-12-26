-- 015: error watch — when something breaks on a user's phone, the app sends a short note here,
--      and the manager sees it in the academy («أخطاء التطبيقات»), before anyone complains.
--   * log_app_error(...)        any app (signed in or not): saves one error; the same error again only adds to its count
--   * admin_app_errors(days)    the manager only: the errors of the last days
--   * admin_clear_app_errors()  the manager only: empties the list
-- No passwords or data are sent: only the app, the page, the error text and the phone type.
-- Safe to run more than once.

create table if not exists public.app_errors (
  id bigserial primary key,
  app text not null,
  user_id uuid,
  page text,
  message text not null,
  stack text,
  ua text,
  version text,
  count int not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);
create index if not exists app_errors_last on public.app_errors (last_at desc);
create index if not exists app_errors_same on public.app_errors (app, message, last_at desc);
alter table public.app_errors enable row level security;
revoke all on public.app_errors from anon, authenticated;

create or replace function public.log_app_error(p_app text, p_message text, p_stack text default null,
  p_page text default null, p_ua text default null, p_version text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if p_app not in ('academy', 'rafiq', 'talaqa', 'hisabati', 'matjari', 'site') or coalesce(p_message, '') = '' then return; end if;
  -- the same error in the last day: count it
  select id into v_id from app_errors
    where app = p_app and message = left(p_message, 500) and last_at > now() - interval '1 day'
    order by last_at desc limit 1;
  if v_id is not null then
    update app_errors set count = count + 1, last_at = now(),
      user_id = coalesce(auth.uid(), user_id), page = left(coalesce(p_page, page), 300) where id = v_id;
    return;
  end if;
  -- a flood (a broken version, or someone sending on purpose): keep the list small
  if (select count(*) from app_errors where first_at > now() - interval '1 hour') >= 300 then return; end if;
  insert into app_errors (app, user_id, page, message, stack, ua, version)
    values (p_app, auth.uid(), left(p_page, 300), left(p_message, 500), left(p_stack, 3000), left(p_ua, 300), left(p_version, 40));
  delete from app_errors where last_at < now() - interval '60 days';
end $$;

create or replace function public.admin_app_errors(p_days int default 30)
returns table (id bigint, app text, who text, page text, message text, stack text, ua text, version text, count int, first_at timestamptz, last_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'غير مسموح: للمدير فقط'; end if;
  return query
    select e.id, e.app, coalesce(nullif(p.full_name, ''), p.username, ''), e.page, e.message, e.stack, e.ua, e.version, e.count, e.first_at, e.last_at
    from app_errors e left join profiles p on p.id = e.user_id
    where e.last_at > now() - make_interval(days => greatest(1, least(p_days, 60)))
    order by e.last_at desc limit 500;
end $$;

create or replace function public.admin_clear_app_errors() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'غير مسموح: للمدير فقط'; end if;
  delete from app_errors;
end $$;

revoke all on function public.log_app_error(text, text, text, text, text, text) from public;
revoke all on function public.admin_app_errors(int) from public;
revoke all on function public.admin_clear_app_errors() from public;
grant execute on function public.log_app_error(text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.admin_app_errors(int) to authenticated;
grant execute on function public.admin_clear_app_errors() to authenticated;
