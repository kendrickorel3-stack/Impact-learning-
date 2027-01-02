-- Play Store requirements: account deletion, blocking other members,
-- and reporting a bad AI reply.

-- 1. Payment records that outlive a deleted account (for the company's books).
--    No name, email or account id is kept, only the transaction itself.
create table if not exists public.deleted_account_payments (
  payment_id     uuid primary key,
  course_id      uuid,
  course_title   text,
  amount         numeric not null,
  currency       text not null,
  status         text not null,
  provider       text,
  provider_tx_id text,
  tx_ref         text not null,
  paid_at        timestamptz,
  created_at     timestamptz not null,
  archived_at    timestamptz not null default now()
);
alter table public.deleted_account_payments enable row level security;
revoke all on public.deleted_account_payments from anon, authenticated;
grant select on public.deleted_account_payments to authenticated;
create policy "admins read archived payments" on public.deleted_account_payments
  for select to authenticated using ((select public.is_admin()));

-- 2. Members can block each other. A block is private to the person who made it.
create table if not exists public.user_blocks (
  blocker_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_id);
alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from anon, authenticated;
grant select, insert, delete on public.user_blocks to authenticated;
create policy "own blocks read"   on public.user_blocks for select to authenticated using (blocker_id = (select auth.uid()));
create policy "own blocks add"    on public.user_blocks for insert to authenticated with check (blocker_id = (select auth.uid()));
create policy "own blocks remove" on public.user_blocks for delete to authenticated using (blocker_id = (select auth.uid()));

-- 3. Reports about something the AI tutor said.
create table if not exists public.ai_reports (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  feature    text not null default 'speaking' check (char_length(feature) <= 40),
  language   text check (char_length(language) <= 40),
  reply      text not null check (char_length(reply) between 1 and 2000),
  reason     text check (char_length(reason) <= 500),
  status     text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);
create index if not exists ai_reports_user_idx on public.ai_reports (user_id, created_at);
alter table public.ai_reports enable row level security;
revoke all on public.ai_reports from anon, authenticated;
grant select, update on public.ai_reports to authenticated;
grant insert (feature, language, reply, reason) on public.ai_reports to authenticated;
create policy "members report AI replies" on public.ai_reports for insert to authenticated with check (user_id = (select auth.uid()));
create policy "admins read AI reports"    on public.ai_reports for select to authenticated using ((select public.is_admin()));
create policy "admins update AI reports"  on public.ai_reports for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create or replace function public.trg_ai_report() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if (select count(*) from ai_reports where user_id = new.user_id and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Too many reports today.';
  end if;
  begin
    perform public.queue_admin_email('ai_report', 'AI tutor reply reported', 'A student reported an AI reply',
      '<p><b>Reply:</b> ' || public._h(new.reply) || '</p><p><b>Reason:</b> ' || public._h(coalesce(nullif(new.reason, ''), 'None given'))
      || '</p><p>Language: ' || public._h(coalesce(new.language, '-')) || '</p>');
  exception when others then raise warning 'ai report email: %', sqlerrm;
  end;
  return new;
end $$;
revoke all on function public.trg_ai_report() from public, anon, authenticated;
create trigger ai_report_guard before insert on public.ai_reports for each row execute function public.trg_ai_report();

-- 4. Deletes one student account and everything tied to it, in one transaction.
--    Only the delete-account edge function (service role) may call it, after
--    it has checked the student's own password.
create or replace function public.purge_student_account(p_user uuid) returns void
language plpgsql security definer set search_path to 'public', 'auth' as $$
declare v_email text; v_role text;
begin
  select role into v_role from profiles where id = p_user for update;
  if v_role is distinct from 'learner' then raise exception 'Only student accounts can be deleted here.'; end if;
  select lower(email) into v_email from auth.users where id = p_user;

  insert into deleted_account_payments
    (payment_id, course_id, course_title, amount, currency, status, provider, provider_tx_id, tx_ref, paid_at, created_at)
  select p.id, p.course_id, c.title, p.amount, p.currency, p.status, p.provider, p.provider_tx_id, p.tx_ref, p.paid_at, p.created_at
  from payments p left join courses c on c.id = p.course_id
  where p.learner_id = p_user and p.status in ('paid', 'refunded')
  on conflict (payment_id) do nothing;

  delete from app_errors where learner_id = p_user;
  if v_email is not null then
    delete from contact_messages where lower(email) = v_email;
    delete from email_outbox where lower(to_email) = v_email or position('(' || v_email || ')' in lower(html)) > 0;
  end if;
  delete from auth.users where id = p_user;   -- everything else cascades
end $$;
revoke all on function public.purge_student_account(uuid) from public, anon, authenticated;
grant execute on function public.purge_student_account(uuid) to service_role;

-- 5. Finance totals keep counting payments from deleted accounts.
create or replace view public.all_payments with (security_invoker = true) as
  select id, learner_id, course_id, amount, currency, status, tx_ref, coupon_code, created_at from public.payments
  union all
  select payment_id, null::uuid, course_id, amount, currency, status, tx_ref, null::text, created_at from public.deleted_account_payments;
revoke all on public.all_payments from anon, authenticated;

do $$ begin
  execute regexp_replace(pg_get_functiondef('public.admin_finance_summary(timestamptz, timestamptz)'::regprocedure),
                         'public\.payments\M', 'public.all_payments', 'g');
end $$;
