-- Return the server clock with the attempt so the on-screen exam timer
-- is right even when a device clock is wrong. (Not yet applied: the
-- workspace works without it because the deadline is enforced on insert.)
drop function if exists public.start_assignment_attempt(uuid);
create function public.start_assignment_attempt(p_assignment uuid)
returns table (started_at timestamptz, deadline timestamptz, server_now timestamptz)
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
                else t.started_at + make_interval(mins => a.time_limit_minutes) end,
           now()
    from public.assignment_attempts t
    where t.assignment_id = p_assignment and t.learner_id = auth.uid();
end $$;
revoke all on function public.start_assignment_attempt(uuid) from public, anon;
grant execute on function public.start_assignment_attempt(uuid) to authenticated;
