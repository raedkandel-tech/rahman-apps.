-- ============================================================================
-- رفيق الحفظ مع الشيخ: الطلاب، إرسال التسميع للشيخ، تصحيح الشيخ، لوحة الصدارة
-- يُشغَّل مرة واحدة في Supabase → SQL Editor بعد 001 و 002
-- ============================================================================

-- 1) دور "طالب"
alter table public.user_roles drop constraint if exists user_roles_role_check;
alter table public.user_roles add constraint user_roles_role_check
  check (role in ('manager','admin','examiner','teacher','student'));

-- هل يستطيع المستخدم الحالي مراجعة تسميع هذا الطالب؟ (المدير، أو معلم/مختبر/إداري في مركز الطالب وقسمه)
create or replace function public.can_review(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_manager() or exists (
    select 1 from user_scopes s
    where s.user_id = u
      and exists (select 1 from user_roles r where r.user_id = auth.uid() and r.role in ('teacher','examiner','admin'))
      and exists (select 1 from user_scopes m where m.user_id = auth.uid() and m.center_id = s.center_id and m.section = s.section)
  );
$$;

-- 2) التسميعات المرسلة للشيخ
create table if not exists public.recitations (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null default auth.uid() references auth.users on delete cascade,
  a0          int  not null check (a0 between 0 and 6235),   -- أول آية (ترقيم متسلسل ٠..٦٢٣٥)
  a1          int  not null check (a1 between 0 and 6235),   -- آخر آية
  title       text not null,
  audio_path  text,
  secs        int,
  auto_pct    int,
  auto_marks  jsonb not null default '[]',                    -- أخطاء الحفظ التي اكتشفها التطبيق
  note        text,                                           -- ملاحظة الطالب
  status      text not null default 'new' check (status in ('new','reviewed')),
  grade       int check (grade between 0 and 100),
  comment     text,                                           -- كلمة الشيخ
  reviewer    uuid references auth.users on delete set null,
  reviewed_at timestamptz,
  created_at  timestamptz not null default now(),
  check (a1 >= a0)
);
create index if not exists recitations_student on public.recitations (student_id, created_at desc);

-- 3) تصحيحات الشيخ على الكلمات
create table if not exists public.recitation_marks (
  id             bigserial primary key,
  recitation_id  uuid not null references public.recitations on delete cascade,
  ayah           int  not null check (ayah between 0 and 6235),
  word           int  not null check (word >= 0),
  kind           text not null check (kind in ('hifz','tajweed')),
  rule           text,
  comment        text,
  created_by     uuid default auth.uid() references auth.users on delete set null,
  created_at     timestamptz not null default now()
);
create index if not exists marks_rec on public.recitation_marks (recitation_id);

-- 4) إحصاء يومي لكل طالب (للوحة الصدارة)
create table if not exists public.rafiq_daily (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day     date not null,
  ayat    int  not null default 0,
  secs    int  not null default 0,
  pages   int  not null default 0,
  primary key (user_id, day)
);

alter table public.recitations      enable row level security;
alter table public.recitation_marks enable row level security;
alter table public.rafiq_daily      enable row level security;

drop policy if exists rec_select on public.recitations;
drop policy if exists rec_insert on public.recitations;
drop policy if exists rec_update on public.recitations;
drop policy if exists rec_delete on public.recitations;
create policy rec_select on public.recitations for select to authenticated using (student_id = auth.uid() or public.can_review(student_id));
create policy rec_insert on public.recitations for insert to authenticated with check (student_id = auth.uid() and status = 'new' and reviewer is null and grade is null);
create policy rec_update on public.recitations for update to authenticated using (public.can_review(student_id)) with check (public.can_review(student_id));
create policy rec_delete on public.recitations for delete to authenticated using (student_id = auth.uid() or public.is_manager());

drop policy if exists mark_select on public.recitation_marks;
drop policy if exists mark_write on public.recitation_marks;
create policy mark_select on public.recitation_marks for select to authenticated
  using (exists (select 1 from recitations r where r.id = recitation_id and (r.student_id = auth.uid() or public.can_review(r.student_id))));
create policy mark_write on public.recitation_marks for all to authenticated
  using (exists (select 1 from recitations r where r.id = recitation_id and public.can_review(r.student_id)))
  with check (exists (select 1 from recitations r where r.id = recitation_id and public.can_review(r.student_id)));

drop policy if exists daily_own on public.rafiq_daily;
drop policy if exists daily_review on public.rafiq_daily;
create policy daily_own on public.rafiq_daily for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy daily_review on public.rafiq_daily for select to authenticated using (public.can_review(user_id));

grant select, insert, update, delete on public.recitations, public.recitation_marks, public.rafiq_daily to authenticated;
grant usage, select on sequence public.recitation_marks_id_seq to authenticated;
grant execute on function public.can_review(uuid) to authenticated;
revoke all on public.recitations, public.recitation_marks, public.rafiq_daily from anon;

-- 5) قائمة التسميعات مع اسم الطالب (للشيخ ولطالب نفسه)
create or replace function public.recitation_list(p_status text default null)
returns table (id uuid, student_id uuid, student_name text, a0 int, a1 int, title text, audio_path text, secs int,
               auto_pct int, note text, status text, grade int, comment text, reviewed_at timestamptz, created_at timestamptz, marks int)
language sql stable security definer set search_path = public as $$
  select r.id, r.student_id, coalesce(nullif(p.full_name,''), p.username), r.a0, r.a1, r.title, r.audio_path, r.secs,
         r.auto_pct, r.note, r.status, r.grade, r.comment, r.reviewed_at, r.created_at,
         (select count(*)::int from recitation_marks m where m.recitation_id = r.id)
  from recitations r join profiles p on p.id = r.student_id
  where (r.student_id = auth.uid() or public.can_review(r.student_id))
    and (p_status is null or r.status = p_status)
  order by r.created_at desc
  limit 200;
$$;
grant execute on function public.recitation_list(text) to authenticated;

-- 6) لوحة الصدارة: طلاب المركز والقسم نفسه (الاسم الأول فقط)
create or replace function public.rafiq_leaderboard(p_days int default 7)
returns table (name text, ayat int, secs int, pages int, me boolean)
language sql stable security definer set search_path = public as $$
  with mine as (select center_id, section from user_scopes where user_id = auth.uid()),
  peers as (
    select distinct s.user_id from user_scopes s join mine m on m.center_id = s.center_id and m.section = s.section
    where exists (select 1 from user_roles r where r.user_id = s.user_id and r.role = 'student')
    union select auth.uid()
  )
  select split_part(coalesce(nullif(p.full_name,''), p.username), ' ', 1) || coalesce(' ' || nullif(split_part(p.full_name, ' ', 2), ''), ''),
         coalesce(sum(d.ayat),0)::int, coalesce(sum(d.secs),0)::int, coalesce(sum(d.pages),0)::int, p.id = auth.uid()
  from peers x join profiles p on p.id = x.user_id and p.active
  left join rafiq_daily d on d.user_id = x.user_id and d.day > current_date - greatest(1, least(p_days, 365))
  group by p.id, p.full_name, p.username
  order by 2 desc, 3 desc
  limit 30;
$$;
grant execute on function public.rafiq_leaderboard(int) to authenticated;

-- 7) مخزن التسجيلات (خاص): كل طالب في مجلد باسم معرّفه، ويقرؤه شيخه
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recitations', 'recitations', false, 20971520, array['audio/wav','audio/x-wav','audio/webm','audio/mp4','audio/mpeg','audio/ogg'])
on conflict (id) do nothing;

drop policy if exists rec_files_insert on storage.objects;
drop policy if exists rec_files_select on storage.objects;
drop policy if exists rec_files_delete on storage.objects;
create policy rec_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'recitations' and (storage.foldername(name))[1] = auth.uid()::text);
create policy rec_files_select on storage.objects for select to authenticated
  using (bucket_id = 'recitations' and ((storage.foldername(name))[1] = auth.uid()::text
         or public.can_review(((storage.foldername(name))[1])::uuid)));
create policy rec_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'recitations' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_manager()));

select 'تم بنجاح ✅' as result;
