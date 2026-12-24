-- =====================================================================
--  أكاديمية الرحمن — فصل قسم الذكور عن قسم الإناث داخل المركز
--  الصق هذا الملف كاملاً في Supabase > SQL Editor ثم اضغط Run
--  آمن للتشغيل أكثر من مرة. يحتاج الملفات 004 و006 و007 و008 قبله.
--
--  بيانات المركز إما «للمركز كله» (كما هي الآن)، أو مقسومة: مخزن للذكور ومخزن للإناث.
--  من له صلاحية «ذكور» في المركز لا يصله مخزن الإناث، والعكس.
--  المدير يقرر ذلك من الإعدادات: «خصّص بيانات هذا المركز لقسم» ثم يُنشئ القسم الآخر.
-- =====================================================================

alter table public.academy_spaces add column if not exists section text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'academy_spaces_section_check') then
    alter table public.academy_spaces add constraint academy_spaces_section_check check (section in ('male','female'));
  end if;
end $$;
drop index if exists public.academy_spaces_center;
create unique index if not exists academy_spaces_center_section
  on public.academy_spaces (center_id, coalesce(section, 'all')) where center_id is not null;

-- اسم المخزن كما يظهر: اسم المركز، ومعه القسم إن كان مقسوماً
create or replace function public.academy_space_name(p_space uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(c.name, s.name) || case s.section when 'male' then ' — ذكور' when 'female' then ' — إناث' else '' end
    from academy_spaces s left join centers c on c.id = s.center_id where s.id = p_space;
$$;

-- ---------- الصلاحية: القسم يُحترم ----------
create or replace function public.academy_can(p_space uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_manager() or (
    (public.has_role('admin') or public.has_role('examiner') or public.has_role('accountant')) and exists (
      select 1 from academy_spaces s
        join user_scopes us on us.center_id = s.center_id and us.user_id = auth.uid()
       where s.id = p_space and (s.section is null or us.section = s.section)));
$$;

create or replace function public.academy_fin(p_space uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_manager() or (
    public.has_role('accountant') and exists (
      select 1 from academy_spaces s
        join user_scopes us on us.center_id = s.center_id and us.user_id = auth.uid()
       where s.id = p_space and (s.section is null or us.section = s.section)));
$$;

-- ---------- المخازن التي يصل إليها المستخدم ----------
drop function if exists public.academy_mine();
create or replace function public.academy_mine()
returns table (id uuid, name text, secret text, created_at timestamptz, head bigint, center_id int, fin boolean, section text)
language sql stable security definer set search_path = public as $$
  select s.id, public.academy_space_name(s.id), s.secret, s.created_at, public.academy_head(s.id), s.center_id, public.academy_fin(s.id), s.section
    from academy_spaces s
   where public.academy_can(s.id)
   order by s.center_id nulls last, s.section nulls first, s.created_at;
$$;

-- ---------- ما يمكن للمدير إنشاؤه: المركز كله، أو قسم منه ----------
drop function if exists public.academy_free_centers();
create or replace function public.academy_free_centers()
returns table (id int, name text, section text)
language sql stable security definer set search_path = public as $$
  select x.id, x.name || case x.section when 'male' then ' — ذكور' when 'female' then ' — إناث' else '' end, x.section
    from (
      select c.id, c.name, null::text as section from centers c
       where c.active and not exists (select 1 from academy_spaces s where s.center_id = c.id)
      union all
      select c.id, c.name, sec from centers c cross join (values ('male'), ('female')) v(sec)
       where c.active
         and not exists (select 1 from academy_spaces s where s.center_id = c.id and s.section is null)
         and not exists (select 1 from academy_spaces s where s.center_id = c.id and s.section = v.sec)
    ) x
   where public.is_manager()
   order by x.id, x.section nulls first;
$$;

drop function if exists public.academy_create(int, text);
create or replace function public.academy_create(p_center int, p_secret text, p_section text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid; v_name text;
begin
  if not public.is_manager() then raise exception 'هذه العملية للمدير فقط'; end if;
  if length(coalesce(p_secret, '')) < 16 then raise exception 'مفتاح غير صالح'; end if;
  if p_section is not null and p_section not in ('male','female') then raise exception 'قسم غير صحيح'; end if;
  select name into v_name from centers where id = p_center;
  if v_name is null then raise exception 'المركز غير موجود'; end if;
  if exists (select 1 from academy_spaces where center_id = p_center and (section is null or p_section is null or section = p_section)) then
    raise exception 'بيانات هذا المركز (أو هذا القسم) موجودة على الخادم مسبقاً';
  end if;
  insert into academy_spaces (name, secret, center_id, section) values (v_name, p_secret, p_center, p_section) returning id into v;
  insert into audit_log (actor, action, details) values (auth.uid(), 'academy_create', jsonb_build_object('space', v, 'center', p_center, 'section', p_section));
  return v;
end $$;

-- تخصيص بيانات مركز موجودة لقسم واحد (قبل إنشاء القسم الآخر)
create or replace function public.academy_set_section(p_space uuid, p_section text) returns text
language plpgsql security definer set search_path = public as $$
declare v_center int;
begin
  if not public.is_manager() then raise exception 'هذه العملية للمدير فقط'; end if;
  if p_section is not null and p_section not in ('male','female') then raise exception 'قسم غير صحيح'; end if;
  select center_id into v_center from academy_spaces where id = p_space;
  if v_center is null then raise exception 'المركز غير موجود'; end if;
  if exists (select 1 from academy_spaces where center_id = v_center and id <> p_space) then
    raise exception 'للمركز مخزن آخر على الخادم، لا يمكن تغيير قسم هذا المخزن';
  end if;
  update academy_spaces set section = p_section where id = p_space;
  insert into audit_log (actor, action, details) values (auth.uid(), 'academy_section', jsonb_build_object('space', p_space, 'section', p_section));
  return public.academy_space_name(p_space);
end $$;

-- ---------- الأسماء في التقرير المجمّع وعند المعلم ----------
create or replace function public.academy_stats_all()
returns table (space_id uuid, center_id int, name text, stats jsonb, at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'للمدير فقط'; end if;
  return query select s.id, s.center_id, public.academy_space_name(s.id), coalesce(t.stats, '{}'::jsonb), t.at
    from academy_spaces s left join academy_stats t on t.space_id = s.id
   order by s.center_id nulls last, s.section nulls first;
end $$;

create or replace function public.academy_my_teaching()
returns table (space_id uuid, center text, teacher_id int, code text, name text)
language sql stable security definer set search_path = public as $$
  select t.space_id, public.academy_space_name(t.space_id), t.teacher_id, t.code, t.name
    from academy_teachers t
    join academy_spaces s on s.id = t.space_id
    join profiles p on p.id = t.user_id and p.active
   where t.user_id = auth.uid()
   order by s.center_id nulls last, s.section nulls first;
$$;

-- ---------- الصلاحيات ----------
revoke execute on function public.academy_space_name(uuid) from public, anon;
revoke execute on function public.academy_mine() from public, anon;
revoke execute on function public.academy_free_centers() from public, anon;
revoke execute on function public.academy_create(int, text, text) from public, anon;
revoke execute on function public.academy_set_section(uuid, text) from public, anon;
revoke execute on function public.academy_stats_all() from public, anon;
revoke execute on function public.academy_my_teaching() from public, anon;
grant execute on function public.academy_space_name(uuid) to authenticated;
grant execute on function public.academy_mine() to authenticated;
grant execute on function public.academy_free_centers() to authenticated;
grant execute on function public.academy_create(int, text, text) to authenticated;
grant execute on function public.academy_set_section(uuid, text) to authenticated;
grant execute on function public.academy_stats_all() to authenticated;
grant execute on function public.academy_my_teaching() to authenticated;

select 'تم فصل الأقسام ✅' as result;
