-- Learner notes pinned to a moment in a lesson video. Used by the PC app (and later mobile).
create table public.lesson_notes (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  at_seconds integer not null default 0 check (at_seconds >= 0),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index lesson_notes_learner_lesson_idx on public.lesson_notes (learner_id, lesson_id, created_at desc);
create index lesson_notes_lesson_idx on public.lesson_notes (lesson_id);

alter table public.lesson_notes enable row level security;

create policy "learners read own notes" on public.lesson_notes
  for select using (learner_id = (select auth.uid()));
create policy "learners add notes to lessons they can access" on public.lesson_notes
  for insert with check (
    learner_id = (select auth.uid())
    and public.has_active_access((select l.course_id from public.lessons l where l.id = lesson_id))
  );
create policy "learners delete own notes" on public.lesson_notes
  for delete using (learner_id = (select auth.uid()));

grant select, insert, delete on public.lesson_notes to authenticated;
revoke all on public.lesson_notes from anon;
