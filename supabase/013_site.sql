-- 013: the academy's public website (site/) — its settings and its registration requests.
--   * site_config()          anyone (the website): prices, programs, WhatsApp, payment accounts
--   * site_submit(jsonb)     anyone (the website's form): saves one registration request
--   * admin_site_*           the manager only (the academy's «الموقع وطلبات التسجيل» page)
-- The tables have no grants at all: everything goes through these functions.
-- Safe to run more than once.

create table if not exists public.site_settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.site_settings enable row level security;
revoke all on public.site_settings from anon, authenticated;

create table if not exists public.site_requests (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  name text not null,
  age int,
  gender text,
  phone text not null,
  country text,
  program text,
  plan int,
  pref_time text,
  pay_method text,
  notes text,
  lang text,
  status text not null default 'new' check (status in ('new', 'contacted', 'enrolled', 'cancelled')),
  staff_note text
);
create index if not exists site_requests_created on public.site_requests (created_at desc);
alter table public.site_requests enable row level security;
revoke all on public.site_requests from anon, authenticated;
revoke all on sequence public.site_requests_id_seq from anon, authenticated;

-- ---------- public ----------
create or replace function public.site_config() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select data from public.site_settings where id = 1), '{}'::jsonb);
$$;

create or replace function public.site_submit(p jsonb) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare
  v_name text := left(btrim(coalesce(p->>'name', '')), 80);
  v_phone text := regexp_replace(coalesce(p->>'phone', ''), '[^0-9]', '', 'g');
  v_age int;
  v_plan int;
  v_id bigint;
begin
  if char_length(v_name) < 2 then raise exception 'اكتب اسم الطالب'; end if;
  if char_length(v_phone) < 7 or char_length(v_phone) > 16 then raise exception 'رقم واتساب غير صحيح'; end if;
  begin v_age := nullif(p->>'age', '')::int; exception when others then v_age := null; end;
  if v_age is not null and (v_age < 3 or v_age > 99) then v_age := null; end if;
  begin v_plan := nullif(p->>'plan', '')::int; exception when others then v_plan := null; end;
  if v_plan is not null and (v_plan < 1 or v_plan > 60) then v_plan := null; end if;

  -- the same number again within 10 minutes: keep the first request (double clicks, retries)
  select id into v_id from public.site_requests where phone = v_phone and created_at > now() - interval '10 minutes' order by id desc limit 1;
  if v_id is not null then return v_id; end if;
  -- a flood guard: the form is public
  if (select count(*) from public.site_requests where created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'طلبات كثيرة الآن، حاول بعد قليل أو راسلنا على واتساب';
  end if;

  insert into public.site_requests (name, age, gender, phone, country, program, plan, pref_time, pay_method, notes, lang)
  values (
    v_name, v_age,
    case when p->>'gender' in ('m', 'f') then p->>'gender' end,
    v_phone,
    nullif(left(btrim(coalesce(p->>'country', '')), 40), ''),
    nullif(left(btrim(coalesce(p->>'program', '')), 40), ''),
    v_plan,
    nullif(left(btrim(coalesce(p->>'time', '')), 40), ''),
    case when p->>'pay' in ('shamcash', 'paypal', 'later') then p->>'pay' end,
    nullif(left(btrim(coalesce(p->>'notes', '')), 400), ''),
    case when p->>'lang' = 'en' then 'en' else 'ar' end
  ) returning id into v_id;
  return v_id;
end $$;

-- ---------- the manager ----------
create or replace function public.admin_site_save(p jsonb) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'غير مسموح: للمدير فقط'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'إعدادات غير صالحة'; end if;
  if octet_length(p::text) > 60000 then raise exception 'الإعدادات أكبر من المسموح'; end if;
  insert into public.site_settings (id, data, updated_at) values (1, p, now())
  on conflict (id) do update set data = excluded.data, updated_at = now();
end $$;

create or replace function public.admin_site_requests() returns setof public.site_requests
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'غير مسموح: للمدير فقط'; end if;
  return query select * from public.site_requests order by created_at desc limit 1000;
end $$;

create or replace function public.admin_site_request_set(p_id bigint, p_status text, p_note text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'غير مسموح: للمدير فقط'; end if;
  update public.site_requests
     set status = case when p_status in ('new', 'contacted', 'enrolled', 'cancelled') then p_status else status end,
         staff_note = left(p_note, 400)
   where id = p_id;
end $$;

create or replace function public.admin_site_request_delete(p_id bigint) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'غير مسموح: للمدير فقط'; end if;
  delete from public.site_requests where id = p_id;
end $$;

revoke all on function public.site_config() from public;
revoke all on function public.site_submit(jsonb) from public;
revoke all on function public.admin_site_save(jsonb) from public;
revoke all on function public.admin_site_requests() from public;
revoke all on function public.admin_site_request_set(bigint, text, text) from public;
revoke all on function public.admin_site_request_delete(bigint) from public;
grant execute on function public.site_config() to anon, authenticated;
grant execute on function public.site_submit(jsonb) to anon, authenticated;
grant execute on function public.admin_site_save(jsonb) to authenticated;
grant execute on function public.admin_site_requests() to authenticated;
grant execute on function public.admin_site_request_set(bigint, text, text) to authenticated;
grant execute on function public.admin_site_request_delete(bigint) to authenticated;

select 'تم: إعدادات الموقع وطلبات التسجيل' as "النتيجة", (select count(*) from public.site_requests) as "عدد الطلبات";
