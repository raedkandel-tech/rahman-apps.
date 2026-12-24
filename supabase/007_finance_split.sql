-- =====================================================================
--  أكاديمية الرحمن — فصل المالية عن أجهزة الإداريين
--  الصق هذا الملف كاملاً في Supabase > SQL Editor ثم اضغط Run
--  آمن للتشغيل أكثر من مرة. يحتاج الملفين 004 و006 قبله.
--
--  الفكرة: كل دفعة تعديلات تُحفظ بجزأين مشفّرين:
--    d = بيانات الإدارة (الطلاب، الحلقات، التقارير…) بلا أي أرقام مالية
--    f = المالية (الفواتير، المقبوضات، المصروفات، الرسوم، الرواتب)
--  الجزء المالي لا يخرج من الخادم إلا للمدير وللمحاسب في مركزه.
--  وتُحفظ نسختان كاملتان: نسخة كاملة، ونسخة «بلا مالية» للإداريين.
-- =====================================================================

-- ---------- دور «محاسب» ----------
alter table public.user_roles drop constraint if exists user_roles_role_check;
alter table public.user_roles add constraint user_roles_role_check
  check (role in ('manager','admin','examiner','teacher','student','accountant'));

-- ---------- الجزء المالي من كل دفعة ----------
alter table public.academy_log add column if not exists f text;

-- ---------- نوع النسخة الكاملة: fin = true (فيها المالية) أو false (بلا مالية) ----------
alter table public.academy_snaps add column if not exists fin boolean not null default true;
do $$ begin
  if exists (select 1 from pg_constraint where conname = 'academy_snaps_pkey'
             and pg_get_constraintdef(oid) not like '%fin%') then
    alter table public.academy_snaps drop constraint academy_snaps_pkey;
    alter table public.academy_snaps add constraint academy_snaps_pkey primary key (space_id, n, fin);
  end if;
end $$;

-- ---------- من يصل إلى المركز، ومن يرى ماليته ----------
create or replace function public.academy_can(p_space uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_manager() or (
    (public.has_role('admin') or public.has_role('examiner') or public.has_role('accountant')) and exists (
      select 1 from academy_spaces s
        join user_scopes us on us.center_id = s.center_id and us.user_id = auth.uid()
       where s.id = p_space));
$$;

create or replace function public.academy_fin(p_space uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_manager() or (
    public.has_role('accountant') and exists (
      select 1 from academy_spaces s
        join user_scopes us on us.center_id = s.center_id and us.user_id = auth.uid()
       where s.id = p_space));
$$;

-- القراءة المباشرة من الجداول: السجلّ والنسخ للمدير فقط (الباقون عبر الدوال التي تحذف المالية)
drop policy if exists academy_log_read on public.academy_log;
create policy academy_log_read on public.academy_log for select using (public.is_manager());
drop policy if exists academy_snaps_read on public.academy_snaps;
create policy academy_snaps_read on public.academy_snaps for select using (public.is_manager());

-- ---------- المراكز التي يصل إليها المستخدم (مع: هل يرى المالية) ----------
drop function if exists public.academy_mine();
create or replace function public.academy_mine()
returns table (id uuid, name text, secret text, created_at timestamptz, head bigint, center_id int, fin boolean)
language sql stable security definer set search_path = public as $$
  select s.id, coalesce(c.name, s.name), s.secret, s.created_at, public.academy_head(s.id), s.center_id, public.academy_fin(s.id)
    from academy_spaces s left join centers c on c.id = s.center_id
   where public.academy_can(s.id)
   order by c.id nulls last, s.created_at;
$$;

-- ---------- القراءة: الجزء المالي لمن يحق له فقط ----------
create or replace function public.academy_pull(p_space uuid, p_since bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_head bigint; v_fin boolean; v_snap bigint; v_lite bigint; v_entries jsonb; v_last bigint;
begin
  if not public.academy_can(p_space) then raise exception 'لا تملك صلاحية الوصول إلى بيانات هذا المركز'; end if;
  v_fin := public.academy_fin(p_space);
  v_head := public.academy_head(p_space);
  v_snap := coalesce((select max(n) from academy_snaps where space_id = p_space and fin = v_fin), -1);
  v_lite := coalesce((select max(n) from academy_snaps where space_id = p_space and not fin), -1);
  select coalesce(jsonb_agg(case when v_fin and f is not null then jsonb_build_object('n', n, 'd', d, 'f', f)
                                 else jsonb_build_object('n', n, 'd', d) end order by n), '[]'::jsonb), max(n)
    into v_entries, v_last
    from (select n, d, f from academy_log where space_id = p_space and n > p_since order by n limit 100) x;
  return jsonb_build_object('entries', v_entries, 'head', v_head, 'snap', v_snap, 'lite', v_lite, 'fin', v_fin,
                            'more', coalesce(v_last, p_since) < v_head);
end $$;

-- ---------- الكتابة: الجزء المالي من المدير/المحاسب فقط ----------
drop function if exists public.academy_push(uuid, bigint, text);
create or replace function public.academy_push(p_space uuid, p_since bigint, p_d text, p_f text default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_head bigint;
begin
  if not public.academy_can(p_space) then raise exception 'لا تملك صلاحية الوصول إلى بيانات هذا المركز'; end if;
  if p_f is not null and not public.academy_fin(p_space) then raise exception 'المالية للمدير والمحاسب فقط'; end if;
  perform pg_advisory_xact_lock(hashtext('academy:' || p_space::text));
  v_head := public.academy_head(p_space);
  if p_since <> v_head then return -1; end if;
  insert into academy_log (space_id, n, d, f) values (p_space, v_head + 1, p_d, nullif(p_f, ''));
  return v_head + 1;
end $$;

drop function if exists public.academy_snap_put(uuid, bigint, text);
create or replace function public.academy_snap_put(p_space uuid, p_n bigint, p_d text, p_fin boolean default true) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.academy_can(p_space) then raise exception 'لا تملك صلاحية الوصول إلى بيانات هذا المركز'; end if;
  if p_fin and not public.academy_fin(p_space) then raise exception 'النسخة الكاملة للمدير والمحاسب فقط'; end if;
  perform pg_advisory_xact_lock(hashtext('academy:' || p_space::text));
  if p_n < coalesce((select max(n) from academy_snaps where space_id = p_space and fin = p_fin), 0) then return; end if;
  insert into academy_snaps (space_id, n, d, size, fin) values (p_space, p_n, p_d, length(p_d), p_fin)
    on conflict (space_id, n, fin) do update set d = excluded.d, size = excluded.size, at = now(), by_user = auth.uid();
  delete from academy_snaps where space_id = p_space and fin = p_fin and n not in
    (select n from academy_snaps where space_id = p_space and fin = p_fin order by n desc limit 30);
end $$;

-- النسخة التي تُعطى: الكاملة لمن يرى المالية، و«بلا مالية» لغيره
create or replace function public.academy_snap_get(p_space uuid, p_n bigint default null)
returns table (n bigint, d text, at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_fin boolean;
begin
  if not public.academy_can(p_space) then raise exception 'لا تملك صلاحية الوصول إلى بيانات هذا المركز'; end if;
  v_fin := public.academy_fin(p_space);
  return query select s.n, s.d, s.at from academy_snaps s
    where s.space_id = p_space and s.fin = v_fin and (p_n is null or s.n = p_n) order by s.n desc limit 1;
end $$;

create or replace function public.academy_snap_list(p_space uuid)
returns table (n bigint, size int, at timestamptz, by_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'للمدير فقط'; end if;
  return query select s.n, s.size, s.at, p.full_name from academy_snaps s left join profiles p on p.id = s.by_user
    where s.space_id = p_space and s.fin order by s.n desc;
end $$;

-- ---------- الملخّص: كل جهاز يرسل ما يعرفه، ولا يمسح أرقام غيره ----------
create or replace function public.academy_stats_put(p_space uuid, p_stats jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.academy_can(p_space) then raise exception 'لا تملك صلاحية الوصول إلى بيانات هذا المركز'; end if;
  insert into academy_stats (space_id, stats, by_user, at) values (p_space, coalesce(p_stats, '{}'::jsonb), auth.uid(), now())
    on conflict (space_id) do update set stats = academy_stats.stats || excluded.stats, by_user = excluded.by_user, at = now();
end $$;

-- ---------- الصلاحيات ----------
revoke execute on function public.academy_can(uuid) from public, anon;
revoke execute on function public.academy_fin(uuid) from public, anon;
revoke execute on function public.academy_mine() from public, anon;
revoke execute on function public.academy_pull(uuid, bigint) from public, anon;
revoke execute on function public.academy_push(uuid, bigint, text, text) from public, anon;
revoke execute on function public.academy_snap_put(uuid, bigint, text, boolean) from public, anon;
revoke execute on function public.academy_snap_get(uuid, bigint) from public, anon;
revoke execute on function public.academy_snap_list(uuid) from public, anon;
revoke execute on function public.academy_stats_put(uuid, jsonb) from public, anon;
grant execute on function public.academy_can(uuid) to authenticated;
grant execute on function public.academy_fin(uuid) to authenticated;
grant execute on function public.academy_mine() to authenticated;
grant execute on function public.academy_pull(uuid, bigint) to authenticated;
grant execute on function public.academy_push(uuid, bigint, text, text) to authenticated;
grant execute on function public.academy_snap_put(uuid, bigint, text, boolean) to authenticated;
grant execute on function public.academy_snap_get(uuid, bigint) to authenticated;
grant execute on function public.academy_snap_list(uuid) to authenticated;
grant execute on function public.academy_stats_put(uuid, jsonb) to authenticated;

select 'تم فصل المالية ✅' as result;
