-- ELVARIN OS: run once in Supabase SQL Editor after taking a backup.
-- Preserves existing students/attendance rows; requires their id/student_id to be UUID-compatible.
-- Replaces RLS policies on students/attendance deliberately, to remove legacy permissive access.
-- If legacy columns/types or duplicate attendance records conflict, the transaction rolls back.
begin;
create extension if not exists pgcrypto;
create table if not exists public.students (
  id uuid primary key default gen_random_uuid(), student_id text not null unique,
  full_name text not null, class_name text, section text, roll_number text,
  admission_date date, created_at timestamptz default now()
);
alter table public.students add column if not exists guardian_name text;
alter table public.students add column if not exists guardian_phone text;
alter table public.students add column if not exists email text;
alter table public.students add column if not exists status text not null default 'active';
create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(), student_id uuid not null references public.students(id) on delete restrict,
  attendance_date date not null, status text not null, created_at timestamptz default now()
);
create unique index if not exists ea_attendance_unique on public.attendance(student_id,attendance_date);
create unique index if not exists ea_student_code_unique on public.students(student_id);
-- Replace legacy status-only CHECKs (present/absent) with the four-status model.
do $$
declare c record;
begin
  for c in select conname from pg_constraint where conrelid='public.attendance'::regclass and contype='c' and pg_get_constraintdef(oid) ~* '\mstatus\M'
  loop execute format('alter table public.attendance drop constraint %I',c.conname); end loop;
end $$;
alter table public.attendance add constraint ea_attendance_status check(status in ('present','absent','late','excused')) not valid;

create table if not exists public.ea_profiles(
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null, role text not null check(role in ('admin','teacher','student','guardian'))
);
create table if not exists public.ea_student_links(
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.ea_profiles(user_id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade, unique(user_id,student_id)
);
create table if not exists public.ea_teacher_classes(
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.ea_profiles(user_id) on delete cascade,
  class_name text not null, unique(user_id,class_name)
);
create table if not exists public.ea_applications(
  id uuid primary key default gen_random_uuid(), student_name text not null, class_name text not null,
  guardian_name text not null, guardian_phone text not null, email text, course text,
  status text not null default 'pending' check(status in ('pending','approved','rejected')),
  student_uuid uuid references public.students(id), created_at timestamptz not null default now()
);
create index if not exists ea_applications_phone_created on public.ea_applications(guardian_phone,created_at desc);
create table if not exists public.ea_notices(id uuid primary key default gen_random_uuid(), title text not null, body text, published boolean not null default false, created_at timestamptz not null default now());
create table if not exists public.ea_teachers(id uuid primary key default gen_random_uuid(), full_name text not null, subject text not null, phone text, status text not null default 'active' check(status in ('active','inactive')), created_at timestamptz default now());
create table if not exists public.ea_batches(id uuid primary key default gen_random_uuid(), name text not null, section text, created_at timestamptz default now());
create table if not exists public.ea_exams(id uuid primary key default gen_random_uuid(), title text not null, class_name text not null, exam_date date not null, max_marks numeric not null check(max_marks>0), created_at timestamptz default now());
create table if not exists public.ea_results(id uuid primary key default gen_random_uuid(), exam_id uuid not null references public.ea_exams(id) on delete restrict, student_id uuid not null references public.students(id) on delete restrict, marks numeric not null check(marks>=0), remarks text, unique(exam_id,student_id));
create table if not exists public.ea_homework(id uuid primary key default gen_random_uuid(), title text not null,class_name text not null,due_date date not null,instructions text,created_at timestamptz default now());
create table if not exists public.ea_fees(id uuid primary key default gen_random_uuid(), student_id uuid not null references public.students(id) on delete restrict,title text not null,amount numeric(12,2) not null check(amount>0),due_date date not null,paid boolean not null default false,paid_on date,created_at timestamptz default now(),check((paid and paid_on is not null) or (not paid and paid_on is null)));
create table if not exists public.ea_routines(id uuid primary key default gen_random_uuid(), class_name text not null,weekday text not null check(weekday in ('Saturday','Sunday','Monday','Tuesday','Wednesday','Thursday','Friday')),start_time time not null,subject text not null);
create table if not exists public.ea_site_public(id int primary key check(id=1),config jsonb not null,updated_at timestamptz not null default now());
create table if not exists public.ea_site_draft(id int primary key check(id=1),config jsonb not null,updated_at timestamptz not null default now());
create table if not exists public.ea_site_versions(id uuid primary key default gen_random_uuid(),config jsonb not null,created_at timestamptz not null default now(),published_by uuid references auth.users(id) on delete set null);
insert into public.ea_site_public(id,config) values (1,'{"name":"ELVARIN Academy","logoText":"E","logoImage":"","theme":"#104638","values":["Education","Life & Learning","Values","Awareness","Righteousness","Integrity","Najah"],"showValues":true,"showNotices":true,"admissionOpen":true,"contact":"","nav":[{"slug":"courses","label":"Courses","labelBn":"কোর্স","enabled":true},{"slug":"admissions","label":"Admissions","labelBn":"ভর্তি","enabled":true},{"slug":"notices","label":"Notices","labelBn":"নোটিশ","enabled":true},{"slug":"portal","label":"Portal login","labelBn":"পোর্টাল লগইন","enabled":true}],"courses":[]}'::jsonb) on conflict(id) do nothing;
insert into public.ea_site_draft(id,config) select id,config from public.ea_site_public on conflict(id) do nothing;

-- SECURITY DEFINER helpers use only the authenticated user's identity; no role is trusted from client input.
create or replace function public.ea_role() returns text language sql stable security definer set search_path=public,pg_temp as $$select role from public.ea_profiles where user_id=auth.uid()$$;
create or replace function public.ea_is_admin() returns boolean language sql stable security definer set search_path=public,pg_temp as $$select coalesce(public.ea_role()='admin',false)$$;
create or replace function public.ea_manages_class(p_class text) returns boolean language sql stable security definer set search_path=public,pg_temp as $$select public.ea_is_admin() or (public.ea_role()='teacher' and exists(select 1 from public.ea_teacher_classes where user_id=auth.uid() and class_name=p_class))$$;
create or replace function public.ea_linked_student(p_student uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$select coalesce(public.ea_role() in ('student','guardian') and exists(select 1 from public.ea_student_links where user_id=auth.uid() and student_id=p_student),false)$$;
create or replace function public.ea_manages_student(p_student uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$select public.ea_is_admin() or exists(select 1 from public.students s where s.id=p_student and public.ea_manages_class(s.class_name))$$;
create or replace function public.ea_views_student(p_student uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$select public.ea_manages_student(p_student) or public.ea_linked_student(p_student)$$;
create or replace function public.ea_views_class(p_class text) returns boolean language sql stable security definer set search_path=public,pg_temp as $$select public.ea_manages_class(p_class) or exists(select 1 from public.students s where s.class_name=p_class and public.ea_linked_student(s.id))$$;
revoke all on function public.ea_role(),public.ea_is_admin(),public.ea_manages_class(text),public.ea_linked_student(uuid),public.ea_manages_student(uuid),public.ea_views_student(uuid),public.ea_views_class(text) from public,anon;
grant execute on function public.ea_role(),public.ea_is_admin(),public.ea_manages_class(text),public.ea_linked_student(uuid),public.ea_manages_student(uuid),public.ea_views_student(uuid),public.ea_views_class(text) to authenticated;

-- Dedicated public submission endpoint; anonymous visitors cannot read applications.
create or replace function public.ea_submit_application(p_name text,p_class text,p_guardian text,p_phone text,p_email text,p_course text)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare new_id uuid; cfg jsonb; normalized_phone text;
begin
  select config into cfg from public.ea_site_public where id=1;
  if not coalesce((cfg->>'admissionOpen')::boolean,false) or not exists(select 1 from jsonb_array_elements(coalesce(cfg->'nav','[]'::jsonb)) x where x->>'slug'='admissions' and x->>'enabled'='true') then raise exception 'Admissions are closed'; end if;
  normalized_phone:=regexp_replace(coalesce(p_phone,''),'[^0-9+]','','g');
  if length(trim(coalesce(p_name,''))) not between 1 and 120 or length(trim(coalesce(p_class,''))) not between 1 and 60 or length(trim(coalesce(p_guardian,''))) not between 1 and 120 or length(normalized_phone) not between 7 and 20 or length(coalesce(p_email,''))>150 or length(coalesce(p_course,''))>120 then raise exception 'Invalid application fields'; end if;
  perform pg_advisory_xact_lock(hashtext(normalized_phone));
  if (select count(*) from public.ea_applications where guardian_phone=normalized_phone and created_at>now()-interval '1 hour')>=5 then raise exception 'Too many applications. Please try later.'; end if;
  insert into public.ea_applications(student_name,class_name,guardian_name,guardian_phone,email,course) values(trim(p_name),trim(p_class),trim(p_guardian),normalized_phone,nullif(trim(p_email),''),nullif(trim(p_course),'')) returning id into new_id;
  return new_id;
end $$;
revoke all on function public.ea_submit_application(text,text,text,text,text,text) from public;
grant execute on function public.ea_submit_application(text,text,text,text,text,text) to anon,authenticated;

create or replace function public.ea_approve_application(p_id uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare app public.ea_applications%rowtype; new_id uuid:=gen_random_uuid();
begin
  if not public.ea_is_admin() then raise exception 'Administrator access required'; end if;
  select * into app from public.ea_applications where id=p_id for update;
  if not found or app.status<>'pending' then raise exception 'Application is not pending'; end if;
  insert into public.students(id,student_id,full_name,class_name,guardian_name,guardian_phone,email,admission_date,status)
    values(new_id,'ELV-'||upper(substr(replace(new_id::text,'-',''),1,16)),app.student_name,app.class_name,app.guardian_name,app.guardian_phone,app.email,(now() at time zone 'Asia/Dhaka')::date,'active');
  update public.ea_applications set status='approved',student_uuid=new_id where id=p_id;
  return new_id;
end $$;
revoke all on function public.ea_approve_application(uuid) from public,anon;
grant execute on function public.ea_approve_application(uuid) to authenticated;

create or replace function public.ea_publish_site(p_config jsonb)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not public.ea_is_admin() then raise exception 'Administrator access required'; end if;
  if p_config is null or jsonb_typeof(p_config)<>'object' or length(p_config::text)>800000 or jsonb_typeof(p_config->'nav') is distinct from 'array' or jsonb_typeof(p_config->'courses') is distinct from 'array' or jsonb_typeof(p_config->'values') is distinct from 'array' or length(trim(coalesce(p_config->>'name',''))) not between 1 and 80 or coalesce(p_config->>'theme','') !~ '^#[0-9a-fA-F]{6}$' then raise exception 'Invalid site configuration'; end if;
  insert into public.ea_site_versions(config,published_by) select config,auth.uid() from public.ea_site_public where id=1;
  insert into public.ea_site_public(id,config,updated_at) values(1,p_config,now()) on conflict(id) do update set config=excluded.config,updated_at=excluded.updated_at;
  insert into public.ea_site_draft(id,config,updated_at) values(1,p_config,now()) on conflict(id) do update set config=excluded.config,updated_at=excluded.updated_at;
end $$;
revoke all on function public.ea_publish_site(jsonb) from public,anon;
grant execute on function public.ea_publish_site(jsonb) to authenticated;

create or replace function public.ea_validate_result() returns trigger language plpgsql set search_path=public,pg_temp as $$
declare exam_max numeric; exam_class text; student_class text;
begin
  select max_marks,class_name into exam_max,exam_class from public.ea_exams where id=new.exam_id;
  select class_name into student_class from public.students where id=new.student_id;
  if exam_max is null or student_class is distinct from exam_class or new.marks>exam_max then raise exception 'Result must match the class and maximum marks'; end if;
  return new;
end $$;
drop trigger if exists ea_check_result on public.ea_results;
create trigger ea_check_result before insert or update on public.ea_results for each row execute function public.ea_validate_result();
create or replace function public.ea_validate_exam_update() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if new.class_name is distinct from old.class_name and exists(select 1 from public.ea_results where exam_id=old.id) then raise exception 'Cannot change the class of an exam with results'; end if;
  if exists(select 1 from public.ea_results where exam_id=old.id and marks>new.max_marks) then raise exception 'Maximum marks cannot be below saved results'; end if;
  return new;
end $$;
drop trigger if exists ea_check_exam on public.ea_exams;
create trigger ea_check_exam before update on public.ea_exams for each row execute function public.ea_validate_exam_update();

-- RLS: explicitly remove previous policies on the managed tables so no permissive old policy bypasses restrictions.
do $$
declare t text; p record;
begin
 foreach t in array array['students','attendance','ea_profiles','ea_student_links','ea_teacher_classes','ea_applications','ea_notices','ea_teachers','ea_batches','ea_exams','ea_results','ea_homework','ea_fees','ea_routines','ea_site_public','ea_site_draft','ea_site_versions']
 loop
   execute format('alter table public.%I enable row level security',t);
   for p in select policyname from pg_policies where schemaname='public' and tablename=t loop
     execute format('drop policy %I on public.%I',p.policyname,t);
   end loop;
   execute format('revoke all on table public.%I from anon, authenticated',t);
   execute format('grant select,insert,update,delete on table public.%I to authenticated',t);
 end loop;
end $$;
grant select on public.ea_site_public,public.ea_notices to anon;
revoke insert,update,delete on public.ea_site_public from authenticated;
revoke insert,update,delete on public.ea_site_versions from authenticated;
create policy ea_read_public on public.ea_site_public for select to anon,authenticated using(true);
create policy ea_public_notices on public.ea_notices for select to anon,authenticated using(published);
create policy ea_read_own_profile on public.ea_profiles for select to authenticated using(user_id=auth.uid());
create policy ea_students_scope on public.students for select to authenticated using(public.ea_views_student(id));
create policy ea_attendance_scope on public.attendance for select to authenticated using(public.ea_views_student(student_id));
create policy ea_attendance_insert on public.attendance for insert to authenticated with check(public.ea_manages_student(student_id));
create policy ea_attendance_update on public.attendance for update to authenticated using(public.ea_manages_student(student_id)) with check(public.ea_manages_student(student_id));
create policy ea_attendance_delete on public.attendance for delete to authenticated using(public.ea_is_admin());
create policy ea_exam_scope on public.ea_exams for select to authenticated using(public.ea_views_class(class_name));
create policy ea_exam_write on public.ea_exams for all to authenticated using(public.ea_manages_class(class_name)) with check(public.ea_manages_class(class_name));
create policy ea_homework_scope on public.ea_homework for select to authenticated using(public.ea_views_class(class_name));
create policy ea_homework_write on public.ea_homework for all to authenticated using(public.ea_manages_class(class_name)) with check(public.ea_manages_class(class_name));
create policy ea_routine_scope on public.ea_routines for select to authenticated using(public.ea_views_class(class_name));
create policy ea_result_scope on public.ea_results for select to authenticated using(public.ea_views_student(student_id));
create policy ea_result_write on public.ea_results for all to authenticated using(public.ea_manages_student(student_id)) with check(public.ea_manages_student(student_id) and exists(select 1 from public.ea_exams e where e.id=exam_id and public.ea_manages_class(e.class_name)));
create policy ea_fee_scope on public.ea_fees for select to authenticated using(public.ea_is_admin() or public.ea_linked_student(student_id));
create policy ea_version_read on public.ea_site_versions for select to authenticated using(public.ea_is_admin());
do $$
declare t text;
begin
 foreach t in array array['students','ea_profiles','ea_student_links','ea_teacher_classes','ea_applications','ea_notices','ea_teachers','ea_batches','ea_fees','ea_routines','ea_site_draft']
 loop execute format('create policy ea_admin_all on public.%I for all to authenticated using(public.ea_is_admin()) with check(public.ea_is_admin())',t);
 end loop;
end $$;
commit;
