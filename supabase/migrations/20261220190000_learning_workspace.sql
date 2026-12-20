-- Learning workspace: handwritten work, tutor red-pen marking, exam mode
-- and capped AI "check my working".

-- ---------- assignments: practice or exam ----------
alter table public.assignments
  add column if not exists mode text not null default 'practice',
  add column if not exists time_limit_minutes integer,
  add column if not exists allow_ai boolean not null default true;

do $$ begin
  alter table public.assignments add constraint assignments_mode_chk check (mode in ('practice', 'exam'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.assignments add constraint assignments_time_limit_chk check (time_limit_minutes is null or time_limit_minutes between 1 and 600);
exception when duplicate_object then null; end $$;

-- ---------- submissions: workspace files ----------
alter table public.assignment_submissions
  add column if not exists work_path text,        -- student's editable page data (JSON)
  add column if not exists marked_path text,      -- tutor's red-pen layer (JSON)
  add column if not exists marked_file_path text; -- marked pages as PDF for the student

-- ---------- exam attempts (server clock) ----------
create table if not exists public.assignment_attempts (
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  learner_id uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  primary key (assignment_id, learner_id)
);
alter table public.assignment_attempts enable row level security;

drop policy if exists "attempts: learner reads own, tutor reads class" on public.assignment_attempts;
create policy "attempts: learner reads own, tutor reads class" on public.assignment_attempts
  for select to authenticated
  using (learner_id = (select auth.uid()) or public.teaches_course(public.assignment_course(assignment_id)) or public.is_admin());

-- Starts (or resumes) the clock. Returns the start and the deadline.
create or replace function public.start_assignment_attempt(p_assignment uuid)
returns table (started_at timestamptz, deadline timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare a record;
begin
  if auth.uid() is null then raise exception 'Not signed in.'; end if;
  select x.id, x.course_id, x.time_limit_minutes into a from public.assignments x where x.id = p_assignment;
  if a.id is null then raise exception 'Assignment not found.'; end if;
  if not public.has_active_access(a.course_id) then raise exception 'Enrol in this class first.'; end if;

  insert into public.assignment_attempts (assignment_id, learner_id)
  values (p_assignment, auth.uid()) on conflict do nothing;

  return query
    select t.started_at,
           case when a.time_limit_minutes is null then null
                else t.started_at + make_interval(mins => a.time_limit_minutes) end
    from public.assignment_attempts t
    where t.assignment_id = p_assignment and t.learner_id = auth.uid();
end $$;
revoke all on function public.start_assignment_attempt(uuid) from public, anon;
grant execute on function public.start_assignment_attempt(uuid) to authenticated;

-- ---------- submission guard ----------
-- Learners can only change their own answer. Grades, feedback and marking
-- are tutor fields. Exam rules: one submission, inside the time limit.
create or replace function public.guard_assignment_submission()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  a record;
  t timestamptz;
  is_learner boolean;
begin
  is_learner := auth.uid() is not null
    and auth.uid() = new.learner_id
    and not public.is_admin();
  if not is_learner then return new; end if;

  if tg_op = 'INSERT' then
    new.status := 'submitted';
    new.score := null; new.feedback := null; new.graded_by := null; new.graded_at := null;
    new.marked_path := null; new.marked_file_path := null;
  else
    if old.status = 'graded' then raise exception 'This work has already been graded.'; end if;
    new.status := 'submitted';
    new.score := old.score; new.feedback := old.feedback;
    new.graded_by := old.graded_by; new.graded_at := old.graded_at;
    new.marked_path := old.marked_path; new.marked_file_path := old.marked_file_path;
    new.learner_id := old.learner_id; new.assignment_id := old.assignment_id;
    new.submitted_at := now();
  end if;

  select x.mode, x.time_limit_minutes into a from public.assignments x where x.id = new.assignment_id;
  if a.mode = 'exam' then
    if tg_op = 'UPDATE' and old.status <> 'returned' then
      raise exception 'Exam work can only be submitted once.';
    end if;
    select s.started_at into t from public.assignment_attempts s
      where s.assignment_id = new.assignment_id and s.learner_id = new.learner_id;
    if t is null then raise exception 'Open the exam in the workspace to start it.'; end if;
    -- two minutes' grace for slow uploads
    if a.time_limit_minutes is not null
       and now() > t + make_interval(mins => a.time_limit_minutes + 2)
       and (tg_op = 'INSERT' or old.status <> 'returned') then
      raise exception 'Time is up for this exam.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists guard_assignment_submission on public.assignment_submissions;
create trigger guard_assignment_submission
  before insert or update on public.assignment_submissions
  for each row execute function public.guard_assignment_submission();

-- ---------- storage: workspace and marking files ----------
-- Tutors could read file_path only; also let them read the workspace data.
drop policy if exists "submissions: tutor reads their class files" on storage.objects;
create policy "submissions: tutor reads their class files" on storage.objects
  for select to authenticated
  using (bucket_id = 'submissions' and exists (
    select 1 from public.assignment_submissions s
    where (s.file_path = objects.name or s.work_path = objects.name)
      and public.teaches_course(public.assignment_course(s.assignment_id))));

-- Marking lives under marked/<submission id>/...
drop policy if exists "submissions: tutor writes marking" on storage.objects;
create policy "submissions: tutor writes marking" on storage.objects
  for all to authenticated
  using (bucket_id = 'submissions' and (storage.foldername(name))[1] = 'marked' and exists (
    select 1 from public.assignment_submissions s
    where s.id::text = (storage.foldername(name))[2]
      and (public.teaches_course(public.assignment_course(s.assignment_id)) or public.is_admin())))
  with check (bucket_id = 'submissions' and (storage.foldername(name))[1] = 'marked' and exists (
    select 1 from public.assignment_submissions s
    where s.id::text = (storage.foldername(name))[2]
      and (public.teaches_course(public.assignment_course(s.assignment_id)) or public.is_admin())));

drop policy if exists "submissions: learner reads own marking" on storage.objects;
create policy "submissions: learner reads own marking" on storage.objects
  for select to authenticated
  using (bucket_id = 'submissions' and (storage.foldername(name))[1] = 'marked' and exists (
    select 1 from public.assignment_submissions s
    where s.id::text = (storage.foldername(name))[2] and s.learner_id = (select auth.uid())));

-- ---------- AI check usage (written only by the edge function) ----------
create table if not exists public.ai_check_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default (now() at time zone 'Africa/Lagos')::date,
  checks integer not null default 0,
  primary key (user_id, day)
);
alter table public.ai_check_usage enable row level security;
drop policy if exists "ai usage: read own" on public.ai_check_usage;
create policy "ai usage: read own" on public.ai_check_usage
  for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());

create or replace function public.bump_ai_check(p_user uuid, p_cap integer)
returns integer language plpgsql security definer set search_path = ''
as $$
declare n integer;
begin
  insert into public.ai_check_usage as u (user_id, day, checks)
  values (p_user, (now() at time zone 'Africa/Lagos')::date, 1)
  on conflict (user_id, day) do update set checks = u.checks + 1
    where u.checks < p_cap
  returning checks into n;
  return n; -- null when the cap is reached
end $$;
revoke all on function public.bump_ai_check(uuid, integer) from public, anon, authenticated;
grant execute on function public.bump_ai_check(uuid, integer) to service_role;

-- Trigger functions are never called directly.
revoke all on function public.guard_assignment_submission() from public, anon, authenticated;
