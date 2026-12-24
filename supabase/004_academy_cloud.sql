-- =====================================================================
--  أكاديمية الرحمن — حفظ بيانات الأكاديمية على الخادم (المرحلة الأولى)
--  الصق هذا الملف كاملاً في Supabase > SQL Editor ثم اضغط Run
--  آمن للتشغيل أكثر من مرة.
--
--  الفكرة: كل تعديل في الأكاديمية يُحفظ هنا كسجلّ مرقّم لا يُغيَّر أبداً،
--  ومعه نسخ كاملة دورية (تبقى عدة نسخ قديمة للرجوع إليها).
--  البيانات مشفّرة بمفتاح لا يقرؤه إلا أعضاء الأكاديمية (المدير والإداريون).
-- =====================================================================

-- ---------- الأكاديمية (مساحة البيانات) ----------
create table if not exists public.academy_spaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'أكاديمية الرحمن',
  secret      text not null,                 -- مفتاح التشفير (يقرؤه الأعضاء فقط)
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);

-- السجلّ المرقّم: كل دفعة تعديلات برقم، لا تُعدَّل ولا تُحذف
create table if not exists public.academy_log (
  space_id  uuid   not null references public.academy_spaces(id) on delete cascade,
  n         bigint not null,
  d         text   not null,                 -- base64 (مشفّر ومضغوط)
  by_user   uuid   default auth.uid(),
  at        timestamptz not null default now(),
  primary key (space_id, n)
);

-- النسخ الكاملة: تبقى آخر 30 نسخة (يمكن الرجوع إلى أي منها)
create table if not exists public.academy_snaps (
  space_id  uuid   not null references public.academy_spaces(id) on delete cascade,
  n         bigint not null,
  d         text   not null,
  size      int    not null default 0,
  by_user   uuid   default auth.uid(),
  at        timestamptz not null default now(),
  primary key (space_id, n)
);

-- ---------- من يصل إلى بيانات الأكاديمية ----------
-- المرحلة الأولى: المدير/المؤسس والإداريون فقط
create or replace function public.academy_member() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_manager() or public.has_role('admin');
$$;

alter table public.academy_spaces enable row level security;
alter table public.academy_log    enable row level security;
alter table public.academy_snaps  enable row level security;

drop policy if exists academy_spaces_read on public.academy_spaces;
create policy academy_spaces_read on public.academy_spaces for select using (public.academy_member());
drop policy if exists academy_log_read on public.academy_log;
create policy academy_log_read on public.academy_log for select using (public.academy_member());
drop policy if exists academy_snaps_read on public.academy_snaps;
create policy academy_snaps_read on public.academy_snaps for select using (public.academy_member());
-- لا كتابة مباشرة: الكتابة عبر الدوال أدناه فقط

-- ---------- الدوال ----------
-- آخر رقم في السجلّ (أو في آخر نسخة كاملة)
create or replace function public.academy_head(p_space uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select greatest(
    coalesce((select max(n) from academy_log where space_id = p_space), 0),
    coalesce((select max(n) from academy_snaps where space_id = p_space), 0));
$$;

-- إنشاء مساحة الأكاديمية (مرة واحدة، للمدير)
create or replace function public.academy_create(p_name text, p_secret text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not public.is_manager() then raise exception 'هذه العملية للمدير فقط'; end if;
  if length(coalesce(p_secret, '')) < 16 then raise exception 'مفتاح غير صالح'; end if;
  insert into academy_spaces (name, secret) values (coalesce(nullif(p_name, ''), 'أكاديمية الرحمن'), p_secret) returning id into v;
  insert into audit_log (actor, action, details) values (auth.uid(), 'academy_create', jsonb_build_object('space', v));
  return v;
end $$;

-- مساحات الأكاديمية التي يصل إليها المستخدم
create or replace function public.academy_mine()
returns table (id uuid, name text, secret text, created_at timestamptz, head bigint)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.secret, s.created_at, public.academy_head(s.id)
  from academy_spaces s where public.academy_member() order by s.created_at;
$$;

-- قراءة ما بعد رقم معيّن
create or replace function public.academy_pull(p_space uuid, p_since bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_head bigint; v_snap bigint; v_entries jsonb; v_last bigint;
begin
  if not public.academy_member() then raise exception 'لا تملك صلاحية الوصول إلى بيانات الأكاديمية'; end if;
  v_head := public.academy_head(p_space);
  v_snap := coalesce((select max(n) from academy_snaps where space_id = p_space), -1);
  select coalesce(jsonb_agg(jsonb_build_object('n', n, 'd', d) order by n), '[]'::jsonb), max(n)
    into v_entries, v_last
    from (select n, d from academy_log where space_id = p_space and n > p_since order by n limit 100) x;
  return jsonb_build_object('entries', v_entries, 'head', v_head, 'snap', v_snap,
                            'more', coalesce(v_last, p_since) < v_head);
end $$;

-- إضافة دفعة جديدة: تُقبل فقط إن كان الجهاز قد قرأ آخر رقم (وإلا يرجع -1 فيقرأ ثم يعيد)
create or replace function public.academy_push(p_space uuid, p_since bigint, p_d text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_head bigint;
begin
  if not public.academy_member() then raise exception 'لا تملك صلاحية الوصول إلى بيانات الأكاديمية'; end if;
  perform pg_advisory_xact_lock(hashtext('academy:' || p_space::text));
  v_head := public.academy_head(p_space);
  if p_since <> v_head then return -1; end if;
  insert into academy_log (space_id, n, d) values (p_space, v_head + 1, p_d);
  return v_head + 1;
end $$;

-- حفظ نسخة كاملة (تبقى آخر 30 نسخة)
create or replace function public.academy_snap_put(p_space uuid, p_n bigint, p_d text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.academy_member() then raise exception 'لا تملك صلاحية الوصول إلى بيانات الأكاديمية'; end if;
  perform pg_advisory_xact_lock(hashtext('academy:' || p_space::text));
  if p_n < coalesce((select max(n) from academy_snaps where space_id = p_space), 0) then return; end if;
  insert into academy_snaps (space_id, n, d, size) values (p_space, p_n, p_d, length(p_d))
    on conflict (space_id, n) do update set d = excluded.d, size = excluded.size, at = now(), by_user = auth.uid();
  delete from academy_snaps where space_id = p_space and n not in
    (select n from academy_snaps where space_id = p_space order by n desc limit 30);
end $$;

-- آخر نسخة كاملة (أو نسخة معيّنة برقمها)
create or replace function public.academy_snap_get(p_space uuid, p_n bigint default null)
returns table (n bigint, d text, at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.academy_member() then raise exception 'لا تملك صلاحية الوصول إلى بيانات الأكاديمية'; end if;
  return query select s.n, s.d, s.at from academy_snaps s
    where s.space_id = p_space and (p_n is null or s.n = p_n) order by s.n desc limit 1;
end $$;

-- قائمة النسخ المحفوظة (للعرض والتحميل)
create or replace function public.academy_snap_list(p_space uuid)
returns table (n bigint, size int, at timestamptz, by_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.academy_member() then raise exception 'لا تملك صلاحية الوصول إلى بيانات الأكاديمية'; end if;
  return query select s.n, s.size, s.at, p.full_name from academy_snaps s left join profiles p on p.id = s.by_user
    where s.space_id = p_space order by s.n desc;
end $$;

-- ---------- الصلاحيات (للحسابات المسجّلة فقط) ----------
revoke execute on function public.academy_member() from public, anon;
revoke execute on function public.academy_head(uuid) from public, anon;
revoke execute on function public.academy_create(text, text) from public, anon;
revoke execute on function public.academy_mine() from public, anon;
revoke execute on function public.academy_pull(uuid, bigint) from public, anon;
revoke execute on function public.academy_push(uuid, bigint, text) from public, anon;
revoke execute on function public.academy_snap_put(uuid, bigint, text) from public, anon;
revoke execute on function public.academy_snap_get(uuid, bigint) from public, anon;
revoke execute on function public.academy_snap_list(uuid) from public, anon;
grant execute on function public.academy_member() to authenticated;
grant execute on function public.academy_head(uuid) to authenticated;
grant execute on function public.academy_create(text, text) to authenticated;
grant execute on function public.academy_mine() to authenticated;
grant execute on function public.academy_pull(uuid, bigint) to authenticated;
grant execute on function public.academy_push(uuid, bigint, text) to authenticated;
grant execute on function public.academy_snap_put(uuid, bigint, text) to authenticated;
grant execute on function public.academy_snap_get(uuid, bigint) to authenticated;
grant execute on function public.academy_snap_list(uuid) to authenticated;
revoke all on public.academy_spaces, public.academy_log, public.academy_snaps from anon;
grant select on public.academy_spaces, public.academy_log, public.academy_snaps to authenticated;

select 'تم تجهيز حفظ الأكاديمية على الخادم ✅' as result;
