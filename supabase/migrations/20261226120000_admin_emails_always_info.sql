-- Admin alerts always go to every active admin AND info@impactlearningworld.com
-- (plus the Site settings contact email if it is different).
create or replace function public.queue_admin_email(p_event text, p_subject text, p_title text, p_body text,
                                                     p_cta_label text default null, p_cta_url text default null)
returns void language plpgsql security definer set search_path = public, auth as $$
declare r record;
begin
  for r in
    select distinct lower(trim(e)) as email from (
      select u.email as e from profiles p join auth.users u on u.id = p.id
       where p.role = 'admin' and coalesce(p.status, 'active') = 'active'
      union select 'info@impactlearningworld.com'
      union select contact_email from site_settings where coalesce(contact_email, '') <> ''
    ) x where e is not null
  loop
    perform public.queue_email(p_event, r.email, p_subject, p_title, p_body, p_cta_label, p_cta_url);
  end loop;
end $$;
revoke all on function public.queue_admin_email(text, text, text, text, text, text) from public, anon, authenticated;
