-- 014: the website's registration form now asks for the student's email (Gmail);
-- payment is agreed on WhatsApp after contact, so the form no longer asks for it.
-- Run once in Supabase: SQL Editor -> New snippet -> paste -> Run. Safe to run again.

alter table public.site_requests add column if not exists email text;

create or replace function public.site_submit(p jsonb) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare
  v_name text := left(btrim(coalesce(p->>'name', '')), 80);
  v_phone text := regexp_replace(coalesce(p->>'phone', ''), '[^0-9]', '', 'g');
  v_email text := lower(btrim(coalesce(p->>'email', '')));
  v_age int;
  v_plan int;
  v_id bigint;
begin
  if char_length(v_name) < 2 then raise exception 'اكتب اسم الطالب'; end if;
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[a-z]{2,}$' or char_length(v_email) > 120 then raise exception 'تأكد من البريد الإلكتروني'; end if;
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

  insert into public.site_requests (name, age, gender, phone, country, program, plan, pref_time, pay_method, notes, lang, email)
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
    case when p->>'lang' = 'en' then 'en' else 'ar' end,
    v_email
  ) returning id into v_id;
  return v_id;
end $$;

revoke all on function public.site_submit(jsonb) from public;
grant execute on function public.site_submit(jsonb) to anon, authenticated;

select 'تم: إضافة البريد الإلكتروني لطلبات التسجيل' as "النتيجة";
