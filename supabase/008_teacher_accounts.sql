-- =====================================================================
--  أكاديمية الرحمن — حسابات المعلمين على الخادم
--  الصق هذا الملف كاملاً في Supabase > SQL Editor ثم اضغط Run
--  آمن للتشغيل أكثر من مرة. يحتاج الملفات 004 و006 و007 قبله.
--
--  المدير يربط «المعلم» في مركز بحساب على الخادم. فيدخل المعلم باسمه
--  وكلمة مروره (أو بجيميل) من أي جهاز، فتنزل حلقاته وطلابه فقط.
--  مفتاح جهاز المعلم يُحفظ هنا ولا يقرؤه إلا المعلم نفسه ومن يدير مركزه.
-- =====================================================================

create table if not exists public.academy_teachers (
  space_id   uuid not null references public.academy_spaces(id) on delete cascade,
  teacher_id int  not null,                       -- رقم المعلم داخل بيانات المركز
  user_id    uuid not null references auth.users(id) on delete cascade,
  code       text not null,                       -- مفتاح جهاز المعلم (يُشفَّر به ما يصله)
  name       text,                                -- اسم المعلم كما في بيانات المركز
  created_at timestamptz not null default now(),
  primary key (space_id, teacher_id)
);
create unique index if not exists academy_teachers_user on public.academy_teachers (space_id, user_id);
alter table public.academy_teachers enable row level security;
-- لا قراءة مباشرة لأحد: كل شيء عبر الدوال التالية
drop policy if exists academy_teachers_none on public.academy_teachers;

-- ربط معلم بحساب (أو فك الربط إذا كان p_user فارغاً)
create or replace function public.academy_teacher_set(p_space uuid, p_teacher int, p_user uuid, p_code text, p_name text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.academy_can(p_space) then raise exception 'لا تملك صلاحية الوصول إلى بيانات هذا المركز'; end if;
  if p_user is null then
    delete from academy_teachers where space_id = p_space and teacher_id = p_teacher;
    return;
  end if;
  if not exists (select 1 from profiles where id = p_user) then raise exception 'هذا الحساب لم يعد موجوداً، حدّث الصفحة'; end if;
  if length(coalesce(p_code, '')) < 16 then raise exception 'مفتاح غير صالح'; end if;
  delete from academy_teachers where space_id = p_space and user_id = p_user and teacher_id <> p_teacher;
  insert into academy_teachers (space_id, teacher_id, user_id, code, name) values (p_space, p_teacher, p_user, p_code, p_name)
    on conflict (space_id, teacher_id) do update set user_id = excluded.user_id, code = excluded.code, name = excluded.name, created_at = now();
  insert into user_roles (user_id, role) values (p_user, 'teacher') on conflict do nothing;
  insert into audit_log (actor, action, target) values (auth.uid(), 'link_teacher', p_user);
end $$;

-- المعلمون المربوطون في مركز (لمن يدير المركز)
create or replace function public.academy_teacher_list(p_space uuid)
returns table (teacher_id int, user_id uuid, full_name text, username text, active boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.academy_can(p_space) then raise exception 'لا تملك صلاحية الوصول إلى بيانات هذا المركز'; end if;
  return query select t.teacher_id, t.user_id, p.full_name, p.username, p.active
    from academy_teachers t join profiles p on p.id = t.user_id where t.space_id = p_space;
end $$;

-- حسابات المعلمين التي يمكن ربطها (للمدير)
create or replace function public.academy_teacher_accounts()
returns table (user_id uuid, full_name text, username text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'للمدير فقط'; end if;
  return query select p.id, p.full_name, p.username from profiles p
    where p.active and exists (select 1 from user_roles r where r.user_id = p.id and r.role = 'teacher')
    order by p.full_name;
end $$;

-- ما يدرّسه صاحب الحساب الآن (يُسأل عنه جهاز المعلم)
create or replace function public.academy_my_teaching()
returns table (space_id uuid, center text, teacher_id int, code text, name text)
language sql stable security definer set search_path = public as $$
  select t.space_id, coalesce(c.name, s.name), t.teacher_id, t.code, t.name
    from academy_teachers t
    join academy_spaces s on s.id = t.space_id
    left join centers c on c.id = s.center_id
    join profiles p on p.id = t.user_id and p.active
   where t.user_id = auth.uid()
   order by c.id nulls last;
$$;

revoke all on public.academy_teachers from public, anon, authenticated;
revoke execute on function public.academy_teacher_set(uuid, int, uuid, text, text) from public, anon;
revoke execute on function public.academy_teacher_list(uuid) from public, anon;
revoke execute on function public.academy_teacher_accounts() from public, anon;
revoke execute on function public.academy_my_teaching() from public, anon;
grant execute on function public.academy_teacher_set(uuid, int, uuid, text, text) to authenticated;
grant execute on function public.academy_teacher_list(uuid) to authenticated;
grant execute on function public.academy_teacher_accounts() to authenticated;
grant execute on function public.academy_my_teaching() to authenticated;

select 'تم تفعيل حسابات المعلمين ✅' as result;
