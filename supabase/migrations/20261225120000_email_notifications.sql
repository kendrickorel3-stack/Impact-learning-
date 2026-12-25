-- ============================================================
-- Email notifications (sent through Resend by the send-email
-- edge function).
--
-- Events write a row into email_outbox from database triggers, so
-- every path that changes data (website, apps, admin, webhooks)
-- notifies the same way. A pg_cron job pokes send-email once a
-- minute while anything is queued; send-email delivers in batches.
-- Admins switch each kind of email on/off in email_events.
-- ============================================================

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- ---------- tables ----------
create table if not exists public.email_events (
  event    text primary key,
  label    text not null,
  audience text not null check (audience in ('admin', 'tutor', 'learner', 'user')),
  enabled  boolean not null default true,
  sort     int not null default 100
);

create table if not exists public.email_outbox (
  id         bigint generated always as identity primary key,
  event      text not null,
  to_email   text not null,
  subject    text not null,
  html       text not null,
  status     text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed')),
  attempts   int not null default 0,
  error      text,
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);
create index if not exists email_outbox_queue_idx on public.email_outbox (status, created_at);

alter table public.email_events enable row level security;
alter table public.email_outbox enable row level security;
drop policy if exists "admins manage email events" on public.email_events;
create policy "admins manage email events" on public.email_events for all
  using (public.impact_is_admin()) with check (public.impact_is_admin());
drop policy if exists "admins read email outbox" on public.email_outbox;
create policy "admins read email outbox" on public.email_outbox for select using (public.impact_is_admin());

insert into public.email_events (event, label, audience, sort) values
  ('new_signup',              'Someone creates an account',                    'admin',   10),
  ('tutor_application',       'Someone applies to teach',                      'admin',   20),
  ('payment_received',        'A payment is received',                         'admin',   30),
  ('contact_message',         'A message arrives from the contact form',       'admin',   40),
  ('book_pending',            'A tutor uploads a book for approval',           'admin',   50),
  ('welcome',                 'Welcome email after sign-up',                   'user',    60),
  ('payment_receipt',         'Payment receipt and course access',             'learner', 70),
  ('tutor_application_decision','Tutor application approved or declined',      'user',    80),
  ('tutor_role',              'Account made a tutor',                          'tutor',   85),
  ('tutor_assigned',          'Tutor assigned to a course',                    'tutor',   90),
  ('book_decision',           'Tutor''s book approved or rejected',            'tutor',  100),
  ('submission_received',     'A student submits an assignment (to tutors)',   'tutor',  110),
  ('assignment_new',          'New assignment posted (to students)',           'learner',120),
  ('submission_graded',       'Assignment marked or returned (to the student)','learner',130),
  ('live_class_scheduled',    'Live class scheduled (to students)',            'learner',140),
  ('certificate_issued',      'Certificate issued',                            'learner',150),
  ('test',                    'Test email from the admin page',                'admin',  999)
on conflict (event) do update set label = excluded.label, audience = excluded.audience, sort = excluded.sort;

-- ---------- helpers ----------
create or replace function public._h(p text) returns text
language sql immutable as $$
  select replace(replace(replace(replace(coalesce(p, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;');
$$;

create or replace function public._user_email(p_uid uuid) returns text
language sql stable security definer set search_path = public, auth as $$
  select email from auth.users where id = p_uid;
$$;

create or replace function public._user_name(p_uid uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(trim(full_name), ''), 'there') from profiles where id = p_uid;
$$;

create or replace function public._money(p_amount numeric, p_currency text) returns text
language sql immutable as $$
  select case when upper(coalesce(p_currency, 'NGN')) = 'USD'
              then '$' || to_char(p_amount, 'FM999,999,990.00')
              else '₦' || to_char(p_amount, 'FM999,999,999,990') end;
$$;

-- Branded HTML shell. p_body is trusted HTML built by these
-- functions; anything a user typed must go through _h() first.
create or replace function public._email_html(p_title text, p_body text, p_cta_label text default null, p_cta_url text default null)
returns text language sql immutable as $$
  select '<!doctype html><html><body style="margin:0;background:#F4F1EA;font-family:Arial,Helvetica,sans-serif;color:#0F1B3C">'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F1EA;padding:24px 12px"><tr><td align="center">'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border-radius:12px;overflow:hidden;border:1px solid #E5E0D5">'
    || '<tr><td style="background:#0F1B3C;padding:18px 24px;color:#FFFFFF;font-size:20px;font-weight:bold;letter-spacing:.5px">IMPACT <span style="font-weight:normal;font-size:13px;color:#C9D2EA">Learning World</span></td></tr>'
    || '<tr><td style="padding:28px 24px 8px"><h1 style="margin:0 0 14px;font-size:21px;line-height:1.3">' || public._h(p_title) || '</h1>'
    || '<div style="font-size:15px;line-height:1.6">' || p_body || '</div>'
    || case when p_cta_url is not null then
         '<p style="margin:24px 0 8px"><a href="' || public._h(p_cta_url) || '" style="display:inline-block;background:#E8871E;color:#0F1B3C;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px">'
         || public._h(coalesce(p_cta_label, 'Open')) || '</a></p>' else '' end
    || '</td></tr><tr><td style="padding:18px 24px 24px;font-size:12px;color:#6B7280;border-top:1px solid #EEE">'
    || 'IMPACT Learning World · UniPort Shopping Mall, Port Harcourt · <a href="https://impactlearningworld.com" style="color:#6B7280">impactlearningworld.com</a>'
    || '</td></tr></table></td></tr></table></body></html>';
$$;

create or replace function public.queue_email(p_event text, p_to text, p_subject text, p_title text, p_body text,
                                               p_cta_label text default null, p_cta_url text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_to is null or p_to !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return; end if;
  if not coalesce((select enabled from email_events where event = p_event), true) then return; end if;
  insert into email_outbox (event, to_email, subject, html)
  values (p_event, lower(trim(p_to)), left(p_subject, 200), public._email_html(p_title, p_body, p_cta_label, p_cta_url));
end $$;

-- Every active admin, plus the site contact address if one is set.
create or replace function public.queue_admin_email(p_event text, p_subject text, p_title text, p_body text,
                                                     p_cta_label text default null, p_cta_url text default null)
returns void language plpgsql security definer set search_path = public, auth as $$
declare r record;
begin
  for r in
    select distinct lower(e) as email from (
      select u.email as e from profiles p join auth.users u on u.id = p.id
       where p.role = 'admin' and coalesce(p.status, 'active') = 'active'
      union
      select contact_email from site_settings where coalesce(contact_email, '') <> ''
    ) x where e is not null
  loop
    perform public.queue_email(p_event, r.email, p_subject, p_title, p_body, p_cta_label, p_cta_url);
  end loop;
end $$;

-- Everyone who teaches a course: assigned tutors and the course instructor.
create or replace function public._course_staff_emails(p_course uuid) returns setof text
language sql stable security definer set search_path = public, auth as $$
  select distinct u.email from auth.users u
   where u.id in (select tutor_id from course_tutors where course_id = p_course
                  union select instructor_id from courses where id = p_course and instructor_id is not null);
$$;

-- ---------- triggers ----------
create or replace function public.trg_email_profiles() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare v_email text := public._user_email(new.id);
begin
  if tg_op = 'INSERT' then
    perform public.queue_admin_email('new_signup',
      'New account: ' || coalesce(nullif(new.full_name, ''), v_email),
      'New account created',
      '<p><b>' || public._h(coalesce(nullif(new.full_name, ''), 'No name given')) || '</b> (' || public._h(v_email) || ') just created an account.</p>',
      'View students', 'https://impactlearningworld.com/admin/students.html');
    perform public.queue_email('welcome', v_email, 'Welcome to IMPACT Learning World',
      'Welcome, ' || coalesce(nullif(split_part(new.full_name, ' ', 1), ''), 'and thank you for joining') || '!',
      '<p>Your account is ready. Browse our courses in Data Analytics, Technology, Laboratory practice, Agriculture and Languages, and start learning at your own pace.</p>'
      || '<p>Need help? Reply to this email or call +234 803 069 7250.</p>',
      'Explore courses', 'https://impactlearningworld.com/learning-hub.html');
  elsif tg_op = 'UPDATE' and new.role = 'instructor' and old.role is distinct from 'instructor' then
    perform public.queue_email('tutor_role', v_email, 'You are now an IMPACT tutor',
      'Welcome to the IMPACT teaching team',
      '<p>Hi ' || public._h(public._user_name(new.id)) || ', your account now has tutor access. Open your tutor dashboard to see the courses assigned to you, upload books and mark work.</p>',
      'Open tutor dashboard', 'https://impactlearningworld.com/instructor/dashboard.html');
  end if;
  return new;
exception when others then
  -- never let an email problem block the real change
  raise warning 'email trigger %: %', tg_name, sqlerrm;
  return new;
end $$;
drop trigger if exists email_profiles on public.profiles;
create trigger email_profiles after insert or update of role on public.profiles
  for each row execute function public.trg_email_profiles();

create or replace function public.trg_email_tutor_applications() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_email text := public._user_email(new.applicant_id); v_name text := public._user_name(new.applicant_id);
begin
  if tg_op = 'INSERT' then
    perform public.queue_admin_email('tutor_application', 'New tutor application: ' || v_name,
      'Someone wants to teach with IMPACT',
      '<p><b>' || public._h(v_name) || '</b> (' || public._h(v_email) || ') applied to become a tutor.</p>'
      || case when coalesce(new.expertise, '') <> '' then '<p><b>Expertise:</b> ' || public._h(new.expertise) || '</p>' else '' end
      || case when coalesce(new.bio, '') <> '' then '<p><b>About them:</b> ' || public._h(left(new.bio, 600)) || '</p>' else '' end,
      'Review application', 'https://impactlearningworld.com/admin/tutors.html#applications');
  elsif new.status is distinct from old.status and new.status in ('approved', 'rejected') then
    perform public.queue_email('tutor_application_decision', v_email,
      case new.status when 'approved' then 'Your tutor application was approved' else 'About your tutor application' end,
      case new.status when 'approved' then 'Welcome aboard!' else 'Thank you for applying' end,
      case new.status when 'approved'
        then '<p>Hi ' || public._h(v_name) || ', your application to teach with IMPACT has been approved. You will be assigned to courses shortly.</p>'
        else '<p>Hi ' || public._h(v_name) || ', thank you for your interest in teaching with IMPACT. We are not able to take your application forward at this time.</p>' end,
      case new.status when 'approved' then 'Open tutor dashboard' end,
      case new.status when 'approved' then 'https://impactlearningworld.com/instructor/dashboard.html' end);
  end if;
  return new;
exception when others then
  -- never let an email problem block the real change
  raise warning 'email trigger %: %', tg_name, sqlerrm;
  return new;
end $$;
drop trigger if exists email_tutor_applications on public.instructor_applications;
create trigger email_tutor_applications after insert or update of status on public.instructor_applications
  for each row execute function public.trg_email_tutor_applications();

create or replace function public.trg_email_payments() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_course record; v_name text; v_email text;
begin
  if new.status <> 'paid' or (tg_op = 'UPDATE' and old.status = 'paid') then return new; end if;
  if coalesce(new.amount, 0) <= 0 then return new; end if;  -- free enrolments are not payments
  select title, slug, category_slug, access_days into v_course from courses where id = new.course_id;
  v_name := public._user_name(new.learner_id); v_email := public._user_email(new.learner_id);
  perform public.queue_admin_email('payment_received',
    'Payment received: ' || public._money(new.amount, new.currency) || ' for ' || coalesce(v_course.title, 'a course'),
    'New payment received',
    '<p><b>' || public._h(v_name) || '</b> (' || public._h(v_email) || ') paid <b>' || public._money(new.amount, new.currency)
    || '</b> for <b>' || public._h(v_course.title) || '</b>.</p><p style="color:#6B7280;font-size:13px">Reference: '
    || public._h(new.tx_ref) || ' · via ' || public._h(initcap(coalesce(new.provider, ''))) || '</p>',
    'View payments', 'https://impactlearningworld.com/admin/payments.html');
  perform public.queue_email('payment_receipt', v_email, 'Payment confirmed: ' || coalesce(v_course.title, 'your course'),
    'You are enrolled!',
    '<p>Hi ' || public._h(v_name) || ', we received your payment of <b>' || public._money(new.amount, new.currency)
    || '</b> for <b>' || public._h(v_course.title) || '</b>. Your course is open now'
    || case when v_course.access_days is not null then ' for ' || (v_course.access_days / 7) || ' weeks' else '' end || '.</p>'
    || '<p style="color:#6B7280;font-size:13px">Payment reference: ' || public._h(new.tx_ref) || '</p>',
    'Start learning',
    'https://impactlearningworld.com/' || case when v_course.category_slug = 'languages' or v_course.access_days is not null
      then 'class.html?course=' else 'learn.html?course=' end || coalesce(v_course.slug, ''));
  return new;
exception when others then
  -- never let an email problem block the real change
  raise warning 'email trigger %: %', tg_name, sqlerrm;
  return new;
end $$;
drop trigger if exists email_payments on public.payments;
create trigger email_payments after insert or update of status on public.payments
  for each row execute function public.trg_email_payments();

create or replace function public.trg_email_contact() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.queue_admin_email('contact_message', 'New message from ' || coalesce(nullif(new.name, ''), new.email, 'the website'),
    'New contact message',
    '<p><b>' || public._h(new.name) || '</b>' || coalesce(' · ' || public._h(new.email), '') || coalesce(' · ' || public._h(new.phone), '') || '</p>'
    || '<blockquote style="margin:12px 0;padding:12px 14px;background:#F7F5F0;border-left:4px solid #E8871E">'
    || replace(public._h(left(new.message, 3000)), chr(10), '<br>') || '</blockquote>',
    'Open messages', 'https://impactlearningworld.com/admin/complaints.html');
  return new;
exception when others then
  -- never let an email problem block the real change
  raise warning 'email trigger %: %', tg_name, sqlerrm;
  return new;
end $$;
drop trigger if exists email_contact on public.contact_messages;
create trigger email_contact after insert on public.contact_messages
  for each row execute function public.trg_email_contact();

create or replace function public.trg_email_books() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_course text := (select title from courses where id = new.course_id);
begin
  if new.uploaded_by is null or exists (select 1 from profiles where id = new.uploaded_by and role = 'admin') then return new; end if;
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform public.queue_admin_email('book_pending', 'Book awaiting approval: ' || new.title,
      'A tutor uploaded a book',
      '<p><b>' || public._h(public._user_name(new.uploaded_by)) || '</b> uploaded <b>' || public._h(new.title) || '</b>'
      || coalesce(' for <b>' || public._h(v_course) || '</b>', '') || '. It is waiting for your approval.</p>',
      'Review books', 'https://impactlearningworld.com/admin/books.html');
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('published', 'rejected') then
    perform public.queue_email('book_decision', public._user_email(new.uploaded_by),
      case new.status when 'published' then 'Your book is live: ' else 'Your book needs changes: ' end || new.title,
      case new.status when 'published' then 'Book approved' else 'Book not approved yet' end,
      case new.status when 'published'
        then '<p><b>' || public._h(new.title) || '</b> is now available to students' || coalesce(' of <b>' || public._h(v_course) || '</b>', '') || '.</p>'
        else '<p><b>' || public._h(new.title) || '</b> was not approved.' || coalesce(' Reason: ' || public._h(new.reject_reason), '') || '</p>' end,
      'My books', 'https://impactlearningworld.com/instructor/books.html');
  end if;
  return new;
exception when others then
  -- never let an email problem block the real change
  raise warning 'email trigger %: %', tg_name, sqlerrm;
  return new;
end $$;
drop trigger if exists email_books on public.library_items;
create trigger email_books after insert or update of status on public.library_items
  for each row execute function public.trg_email_books();

create or replace function public.trg_email_course_tutors() returns trigger
language plpgsql security definer set search_path = public as $$
declare v record;
begin
  select title, slug into v from courses where id = new.course_id;
  perform public.queue_email('tutor_assigned', public._user_email(new.tutor_id), 'You have been assigned to ' || coalesce(v.title, 'a course'),
    'New course assigned',
    '<p>Hi ' || public._h(public._user_name(new.tutor_id)) || ', you are now ' || case when new.is_lead then 'the lead tutor' else 'a tutor' end
    || ' for <b>' || public._h(v.title) || '</b>. You can open the class, its books and its assignments without paying.</p>',
    'Open the class', 'https://impactlearningworld.com/class.html?course=' || coalesce(v.slug, ''));
  return new;
exception when others then
  -- never let an email problem block the real change
  raise warning 'email trigger %: %', tg_name, sqlerrm;
  return new;
end $$;
drop trigger if exists email_course_tutors on public.course_tutors;
create trigger email_course_tutors after insert on public.course_tutors
  for each row execute function public.trg_email_course_tutors();

create or replace function public.trg_email_assignments() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare v record; r record;
begin
  select title, slug into v from courses where id = new.course_id;
  for r in select u.email, p.full_name from enrollments e join auth.users u on u.id = e.learner_id left join profiles p on p.id = e.learner_id
           where e.course_id = new.course_id and e.status = 'active' and (e.expires_at is null or e.expires_at > now())
  loop
    perform public.queue_email('assignment_new', r.email, 'New ' || case when new.mode = 'exam' then 'exam' else 'assignment' end || ': ' || new.title,
      'New ' || case when new.mode = 'exam' then 'exam' else 'assignment' end || ' in ' || coalesce(v.title, 'your course'),
      '<p>Hi ' || public._h(coalesce(nullif(r.full_name, ''), 'there')) || ', your tutor posted <b>' || public._h(new.title) || '</b>.</p>'
      || case when new.due_at is not null then '<p>Due: <b>' || to_char(new.due_at at time zone 'Africa/Lagos', 'Dy DD Mon YYYY, HH24:MI') || '</b> (Lagos time)</p>' else '' end
      || case when new.mode = 'exam' and new.time_limit_minutes is not null then '<p>Time limit: ' || new.time_limit_minutes || ' minutes, one attempt.</p>' else '' end,
      'Open the class', 'https://impactlearningworld.com/class.html?course=' || coalesce(v.slug, ''));
  end loop;
  return new;
exception when others then
  -- never let an email problem block the real change
  raise warning 'email trigger %: %', tg_name, sqlerrm;
  return new;
end $$;
drop trigger if exists email_assignments on public.assignments;
create trigger email_assignments after insert on public.assignments
  for each row execute function public.trg_email_assignments();

create or replace function public.trg_email_submissions() returns trigger
language plpgsql security definer set search_path = public as $$
declare a record; c record; e text;
begin
  select id, title, course_id, max_score into a from assignments where id = new.assignment_id;
  select title, slug into c from courses where id = a.course_id;
  if (tg_op = 'INSERT' and new.status = 'submitted') or (tg_op = 'UPDATE' and new.status = 'submitted' and old.status is distinct from 'submitted') then
    for e in select * from public._course_staff_emails(a.course_id) loop
      perform public.queue_email('submission_received', e, 'Work to mark: ' || a.title,
        'New submission to mark',
        '<p><b>' || public._h(public._user_name(new.learner_id)) || '</b> submitted <b>' || public._h(a.title) || '</b> in <b>' || public._h(c.title) || '</b>.</p>',
        'Mark it', 'https://impactlearningworld.com/instructor/classroom.html');
    end loop;
  elsif tg_op = 'UPDATE' and new.status in ('graded', 'returned') and old.status is distinct from new.status then
    perform public.queue_email('submission_graded', public._user_email(new.learner_id),
      case new.status when 'graded' then 'Your work was marked: ' else 'Corrections needed: ' end || a.title,
      case new.status when 'graded' then 'Your work has been marked' else 'Your tutor returned your work' end,
      '<p><b>' || public._h(a.title) || '</b> in <b>' || public._h(c.title) || '</b>'
      || case when new.status = 'graded' and new.score is not null then ': you scored <b>' || new.score || ' / ' || coalesce(a.max_score::text, '?') || '</b>.' else '.' end || '</p>'
      || case when coalesce(new.feedback, '') <> '' then '<p><b>Tutor''s feedback:</b> ' || public._h(left(new.feedback, 1500)) || '</p>' else '' end,
      'See it in the class', 'https://impactlearningworld.com/class.html?course=' || coalesce(c.slug, ''));
  end if;
  return new;
exception when others then
  -- never let an email problem block the real change
  raise warning 'email trigger %: %', tg_name, sqlerrm;
  return new;
end $$;
drop trigger if exists email_submissions on public.assignment_submissions;
create trigger email_submissions after insert or update of status on public.assignment_submissions
  for each row execute function public.trg_email_submissions();

create or replace function public.trg_email_live_classes() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare v record; r record;
begin
  if new.course_id is null or new.scheduled_at is null or new.scheduled_at < now() then return new; end if;
  if tg_op = 'UPDATE' and old.scheduled_at is not distinct from new.scheduled_at then return new; end if;
  select title, slug into v from courses where id = new.course_id;
  for r in select u.email from enrollments e join auth.users u on u.id = e.learner_id
           where e.course_id = new.course_id and e.status = 'active' and (e.expires_at is null or e.expires_at > now())
  loop
    perform public.queue_email('live_class_scheduled', r.email,
      case when tg_op = 'UPDATE' then 'Live class moved: ' else 'Live class: ' end || new.title,
      case when tg_op = 'UPDATE' then 'Live class rescheduled' else 'Live class scheduled' end,
      '<p><b>' || public._h(new.title) || '</b> for <b>' || public._h(v.title) || '</b></p><p>When: <b>'
      || to_char(new.scheduled_at at time zone 'Africa/Lagos', 'Dy DD Mon YYYY, HH24:MI') || '</b> (Lagos time)</p>',
      'Open the class', 'https://impactlearningworld.com/class.html?course=' || coalesce(v.slug, ''));
  end loop;
  return new;
exception when others then
  -- never let an email problem block the real change
  raise warning 'email trigger %: %', tg_name, sqlerrm;
  return new;
end $$;
drop trigger if exists email_live_classes on public.live_classes;
create trigger email_live_classes after insert or update of scheduled_at on public.live_classes
  for each row execute function public.trg_email_live_classes();

create or replace function public.trg_email_certificates() returns trigger
language plpgsql security definer set search_path = public as $$
declare v text := (select title from courses where id = new.course_id);
begin
  perform public.queue_email('certificate_issued', public._user_email(new.learner_id), 'Your certificate: ' || coalesce(v, 'course completed'),
    'Congratulations!',
    '<p>Hi ' || public._h(public._user_name(new.learner_id)) || ', you completed <b>' || public._h(v) || '</b> and your certificate is ready.</p>'
    || '<p style="color:#6B7280;font-size:13px">Certificate number: ' || public._h(new.certificate_number) || '</p>',
    'View certificate', 'https://impactlearningworld.com/certificates.html');
  return new;
exception when others then
  -- never let an email problem block the real change
  raise warning 'email trigger %: %', tg_name, sqlerrm;
  return new;
end $$;
drop trigger if exists email_certificates on public.certificates;
create trigger email_certificates after insert on public.certificates
  for each row execute function public.trg_email_certificates();

-- ---------- delivery plumbing ----------
-- Batch claim for the sender. Rows stuck in 'sending' (a crashed run)
-- go back to the queue after 10 minutes.
create or replace function public.claim_email_batch(p_limit int default 50)
returns setof public.email_outbox language plpgsql security definer set search_path = public as $$
begin
  update email_outbox set status = 'queued' where status = 'sending' and created_at < now() - interval '10 minutes' and attempts < 5;
  return query
    update email_outbox o set status = 'sending', attempts = o.attempts + 1
     where o.id in (select id from email_outbox where status = 'queued' order by created_at limit p_limit for update skip locked)
    returning o.*;
end $$;

create or replace function public.finish_email(p_ids bigint[], p_ok boolean, p_error text default null)
returns void language sql security definer set search_path = public as $$
  update email_outbox set
    status = case when p_ok then 'sent' when attempts >= 5 then 'failed' else 'queued' end,
    sent_at = case when p_ok then now() end,
    error = case when p_ok then null else left(p_error, 500) end
  where id = any(p_ids);
$$;

-- The cron job proves itself with a random token kept in Vault.
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'email_cron_token') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'email_cron_token');
  end if;
end $$;

create or replace function public.email_token_ok(p_token text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'email_cron_token' and decrypted_secret = p_token);
$$;

-- Admin "send me a test" button.
create or replace function public.queue_test_email() returns text
language plpgsql security definer set search_path = public, auth as $$
declare v text := public._user_email(auth.uid());
begin
  if not public.impact_is_admin() then raise exception 'Admins only'; end if;
  perform public.queue_email('test', v, 'IMPACT email test', 'Email is working',
    '<p>This is a test from Admin → Email alerts. If you can read this, IMPACT emails reach your inbox.</p>',
    'Open admin', 'https://impactlearningworld.com/admin/dashboard.html');
  return v;
end $$;

revoke all on function public.queue_email(text, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.queue_admin_email(text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.claim_email_batch(int) from public, anon, authenticated;
revoke all on function public.finish_email(bigint[], boolean, text) from public, anon, authenticated;
revoke all on function public.email_token_ok(text) from public, anon, authenticated;
revoke all on function public._user_email(uuid) from public, anon, authenticated;
revoke all on function public._course_staff_emails(uuid) from public, anon, authenticated;
grant execute on function public.claim_email_batch(int) to service_role;
grant execute on function public.finish_email(bigint[], boolean, text) to service_role;
grant execute on function public.email_token_ok(text) to service_role;
revoke all on function public.queue_test_email() from public, anon;
grant execute on function public.queue_test_email() to authenticated;
do $$
declare f text;
begin
  foreach f in array array['trg_email_profiles','trg_email_tutor_applications','trg_email_payments','trg_email_contact',
    'trg_email_books','trg_email_course_tutors','trg_email_assignments','trg_email_submissions','trg_email_live_classes','trg_email_certificates']
  loop execute format('revoke all on function public.%I() from public, anon, authenticated', f); end loop;
end $$;

-- Once a minute, only when something is waiting.
select cron.unschedule('send-email') where exists (select 1 from cron.job where jobname = 'send-email');
select cron.schedule('send-email', '* * * * *', $cron$
  select net.http_post(
    url := 'https://sghrrrnrnueoulcqsssa.supabase.co/functions/v1/send-email',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-token', (select decrypted_secret from vault.decrypted_secrets where name = 'email_cron_token')),
    body := '{}'::jsonb, timeout_milliseconds := 30000)
  where exists (select 1 from public.email_outbox where status = 'queued');
$cron$);
