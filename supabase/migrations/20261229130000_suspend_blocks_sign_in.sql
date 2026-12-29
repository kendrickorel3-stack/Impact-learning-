-- Applied to production as "suspend_blocks_sign_in".
-- Suspending an account (Admin > Tutors / Students) also blocks sign-in on the
-- website and apps and ends current sessions. Reactivating lifts it.
-- Admin accounts are never locked by this.
create or replace function public.trg_suspend_sign_in()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if new.status = 'suspended' and new.role <> 'admin' then
    update auth.users set banned_until = now() + interval '100 years' where id = new.id;
    delete from auth.sessions where user_id = new.id;
  elsif new.status = 'active' then
    update auth.users set banned_until = null where id = new.id;
  end if;
  return new;
end $$;

revoke all on function public.trg_suspend_sign_in() from public, anon, authenticated;

drop trigger if exists suspend_sign_in on public.profiles;
create trigger suspend_sign_in
  after update of status on public.profiles
  for each row when (old.status is distinct from new.status)
  execute function public.trg_suspend_sign_in();

-- A suspended tutor loses class access at once, even while an open page still
-- holds a short-lived sign-in token.
create or replace function public.is_course_tutor(cid uuid)
returns boolean
language sql
stable security definer
set search_path to 'public'
as $$
  select exists (select 1 from profiles p where p.id = auth.uid() and p.status = 'active')
     and (exists (select 1 from course_tutors t where t.course_id = cid and t.tutor_id = auth.uid())
       or exists (select 1 from courses c where c.id = cid and c.instructor_id = auth.uid()));
$$;
