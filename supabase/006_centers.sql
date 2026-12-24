-- =====================================================================
--  أكاديمية الرحمن — فصل المراكز على الخادم
--  الصق هذا الملف كاملاً في Supabase > SQL Editor ثم اضغط Run
--  آمن للتشغيل أكثر من مرة. يحتاج الملف 004 قبله.
--
--  الفكرة: لكل مركز مخزن بيانات مستقل على الخادم.
--  - المدير/المؤسس يصل إلى كل المراكز.
--  - الإداري والمختبر يصلان فقط إلى المراكز المحددة لهما في «حسابات المدرسة».
--  - فلا تصل بيانات مركز إلى جهاز موظف لا يعمل فيه أصلاً.
--  - ملخّص أرقام كل مركز يُحفظ ليرى المدير تقريراً مجمّعاً.
-- =====================================================================

-- ---------- كل مخزن يتبع مركزاً ----------
alter table public.academy_spaces add column if not exists center_id int references public.centers(id) on delete restrict;
create unique index if not exists academy_spaces_center on public.academy_spaces(center_id) where center_id is not null;

-- مخزن قديم بلا مركز (إن وُجد) يُنسب إلى «أكاديمية الرحمن القرآنية أونلاين»
update public.academy_spaces s set center_id = c.id
  from public.centers c
 where s.center_id is null and c.name = 'أكاديمية الرحمن القرآنية أونلاين'
   and not exists (select 1 from public.academy_spaces x where x.center_id = c.id);

-- ---------- من يصل إلى مخزن معيّن ----------
create or replace function public.academy_can(p_space uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_manager() or (
    (public.has_role('admin') or public.has_role('examiner')) and exists (
      select 1 from academy_spaces s
        join user_scopes us on us.center_id = s.center_id and us.user_id = auth.uid()
       where s.id = p_space));
$$;

-- القراءة المباشرة من الجداول: حسب المخزن
drop policy if exists academy_spaces_read on public.academy_spaces;
create policy academy_spaces_read on public.academy_spaces for select using (public.academy_can(id));
drop policy if exists academy_log_read on public.academy_log;
create policy academy_log_read on public.academy_log for select using (public.academy_can(space_id));
drop policy if exists academy_snaps_read on public.academy_snaps;
create policy academy_snaps_read on public.academy_snaps for select using (public.academy_can(space_id));

-- ---------- إنشاء مخزن لمركز (للمدير، مرة واحدة لكل مركز) ----------
drop function if exists public.academy_create(text, text);
create or replace function public.academy_create(p_center int, p_secret text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid; v_name text;
begin
  if not public.is_manager() then raise exception 'هذه العملية للمدير فقط'; end if;
  if length(coalesce(p_secret, '')) < 16 then raise exception 'مفتاح غير صالح'; end if;
  select name into v_name from centers where id = p_center;
  if v_name is null then raise exception 'المركز غير موجود'; end if;
  if exists (select 1 from academy_spaces where center_id = p_center) then
    raise exception 'بيانات هذا المركز موجودة على الخادم مسبقاً';
  end if;
  insert into academy_spaces (name, secret, center_id) values (v_name, p_secret, p_center) returning id into v;
  insert into audit_log (actor, action, details) values (auth.uid(), 'academy_create', jsonb_build_object('space', v, 'center', p_center));
  return v;
end $$;

-- ---------- المراكز التي يصل إليها المستخدم ----------
drop function if exists public.academy_mine();
create or replace function public.academy_mine()
returns table (id uuid, name text, secret text, created_at timestamptz, head bigint, center_id int)
language sql stable security definer set search_path = public as $$
  select s.id, coalesce(c.name, s.name), s.secret, s.created_at, public.academy_head(s.id), s.center_id
    from academy_spaces s left join centers c on c.id = s.center_id
   where public.academy_can(s.id)
   order by c.id nulls last, s.created_at;
$$;

-- المراكز التي ليس لها بيانات على الخادم بعد (ليُنشئها المدير)
create or replace function public.academy_free_centers()
returns table (id int, name text)
language sql stable security definer set search_path = public as $$
  select c.id, c.name from centers c
   where public.is_manager() and c.active
     and not exists (select 1 from academy_spaces s where s.center_id = c.id)
   order by c.id;
$$;

-- ---------- الدوال السابقة تستعمل الصلاحية الجديدة ----------
create or replace function public.academy_pull(p_space uuid, p_since bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_head bigint; v_snap bigint; v_entries jsonb; v_last bigint;
begin
  if not public.academy_can(p_space) then raise exception 'لا تملك صلاحية الوصول إلى بيانات هذا المركز'; end if;
  v_head := public.academy_head(p_space);
  v_snap := coalesce((select max(n) from academy_snaps where space_id = p_space), -1);
  select coalesce(jsonb_agg(jsonb_build_object('n', n, 'd', d) order by n), '[]'::jsonb), max(n)
    into v_entries, v_last
    from (select n, d from academy_log where space_id = p_space and n > p_since order by n limit 100) x;
  return jsonb_build_object('entries', v_entries, 'head', v_head, 'snap', v_snap,
                            'more', coalesce(v_last, p_since) < v_head);
end $$;

create or replace function public.academy_push(p_space uuid, p_since bigint, p_d text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_head bigint;
begin
  if not public.academy_can(p_space) then raise exception 'لا تملك صلاحية الوصول إلى بيانات هذا المركز'; end if;
  perform pg_advisory_xact_lock(hashtext('academy:' || p_space::text));
  v_head := public.academy_head(p_space);
  if p_since <> v_head then return -1; end if;
  insert into academy_log (space_id, n, d) values (p_space, v_head + 1, p_d);
  return v_head + 1;
end $$;

create or replace function public.academy_snap_put(p_space uuid, p_n bigint, p_d text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.academy_can(p_space) then raise exception 'لا تملك صلاحية الوصول إلى بيانات هذا المركز'; end if;
  perform pg_advisory_xact_lock(hashtext('academy:' || p_space::text));
  if p_n < coalesce((select max(n) from academy_snaps where space_id = p_space), 0) then return; end if;
  insert into academy_snaps (space_id, n, d, size) values (p_space, p_n, p_d, length(p_d))
    on conflict (space_id, n) do update set d = excluded.d, size = excluded.size, at = now(), by_user = auth.uid();
  delete from academy_snaps where space_id = p_space and n not in
    (select n from academy_snaps where space_id = p_space order by n desc limit 30);
end $$;

create or replace function public.academy_snap_get(p_space uuid, p_n bigint default null)
returns table (n bigint, d text, at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.academy_can(p_space) then raise exception 'لا تملك صلاحية الوصول إلى بيانات هذا المركز'; end if;
  return query select s.n, s.d, s.at from academy_snaps s
    where s.space_id = p_space and (p_n is null or s.n = p_n) order by s.n desc limit 1;
end $$;

-- قائمة النسخ: للمدير فقط
create or replace function public.academy_snap_list(p_space uuid)
returns table (n bigint, size int, at timestamptz, by_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'للمدير فقط'; end if;
  return query select s.n, s.size, s.at, p.full_name from academy_snaps s left join profiles p on p.id = s.by_user
    where s.space_id = p_space order by s.n desc;
end $$;

-- ---------- ملخّص أرقام كل مركز (للتقرير المجمّع) ----------
create table if not exists public.academy_stats (
  space_id  uuid primary key references public.academy_spaces(id) on delete cascade,
  stats     jsonb not null default '{}'::jsonb,
  by_user   uuid default auth.uid(),
  at        timestamptz not null default now()
);
alter table public.academy_stats enable row level security;
drop policy if exists academy_stats_read on public.academy_stats;
create policy academy_stats_read on public.academy_stats for select using (public.is_manager());

create or replace function public.academy_stats_put(p_space uuid, p_stats jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.academy_can(p_space) then raise exception 'لا تملك صلاحية الوصول إلى بيانات هذا المركز'; end if;
  insert into academy_stats (space_id, stats, by_user, at) values (p_space, coalesce(p_stats, '{}'::jsonb), auth.uid(), now())
    on conflict (space_id) do update set stats = excluded.stats, by_user = excluded.by_user, at = now();
end $$;

create or replace function public.academy_stats_all()
returns table (space_id uuid, center_id int, name text, stats jsonb, at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'للمدير فقط'; end if;
  return query select s.id, s.center_id, coalesce(c.name, s.name), coalesce(t.stats, '{}'::jsonb), t.at
    from academy_spaces s left join centers c on c.id = s.center_id left join academy_stats t on t.space_id = s.id
   order by c.id nulls last;
end $$;

-- ---------- الصلاحيات ----------
revoke execute on function public.academy_can(uuid) from public, anon;
revoke execute on function public.academy_create(int, text) from public, anon;
revoke execute on function public.academy_mine() from public, anon;
revoke execute on function public.academy_free_centers() from public, anon;
revoke execute on function public.academy_pull(uuid, bigint) from public, anon;
revoke execute on function public.academy_push(uuid, bigint, text) from public, anon;
revoke execute on function public.academy_snap_put(uuid, bigint, text) from public, anon;
revoke execute on function public.academy_snap_get(uuid, bigint) from public, anon;
revoke execute on function public.academy_snap_list(uuid) from public, anon;
revoke execute on function public.academy_stats_put(uuid, jsonb) from public, anon;
revoke execute on function public.academy_stats_all() from public, anon;
grant execute on function public.academy_can(uuid) to authenticated;
grant execute on function public.academy_create(int, text) to authenticated;
grant execute on function public.academy_mine() to authenticated;
grant execute on function public.academy_free_centers() to authenticated;
grant execute on function public.academy_pull(uuid, bigint) to authenticated;
grant execute on function public.academy_push(uuid, bigint, text) to authenticated;
grant execute on function public.academy_snap_put(uuid, bigint, text) to authenticated;
grant execute on function public.academy_snap_get(uuid, bigint) to authenticated;
grant execute on function public.academy_snap_list(uuid) to authenticated;
grant execute on function public.academy_stats_put(uuid, jsonb) to authenticated;
grant execute on function public.academy_stats_all() to authenticated;
revoke all on public.academy_stats from anon;
grant select on public.academy_stats to authenticated;

select 'تم فصل المراكز على الخادم ✅' as result;
