-- Applied to production as "visibility_2027".
-- Course descriptions were loaded separately from impact-site/tools/descriptions.txt.
-- Social links + Google Analytics id, editable from Admin > Settings.
alter table public.site_settings
  add column if not exists social_facebook text,
  add column if not exists social_instagram text,
  add column if not exists social_youtube text,
  add column if not exists social_linkedin text,
  add column if not exists social_tiktok text,
  add column if not exists social_x text,
  add column if not exists whatsapp_number text,
  add column if not exists ga_measurement_id text;

alter table public.site_settings
  drop constraint if exists site_settings_social_https,
  add constraint site_settings_social_https check (
    coalesce(social_facebook, 'https://') ~* '^https://' and
    coalesce(social_instagram, 'https://') ~* '^https://' and
    coalesce(social_youtube, 'https://') ~* '^https://' and
    coalesce(social_linkedin, 'https://') ~* '^https://' and
    coalesce(social_tiktok, 'https://') ~* '^https://' and
    coalesce(social_x, 'https://') ~* '^https://'),
  drop constraint if exists site_settings_ga_format,
  add constraint site_settings_ga_format check (ga_measurement_id is null or ga_measurement_id ~ '^G-[A-Z0-9]{4,20}$'),
  drop constraint if exists site_settings_whatsapp_format,
  add constraint site_settings_whatsapp_format check (whatsapp_number is null or whatsapp_number ~ '^[0-9]{8,15}$');

update public.site_settings set whatsapp_number = '2348030697250' where id = 1 and whatsapp_number is null;

create table if not exists public._courses_backup_20261229 as
  select id, slug, summary, description, price, price_usd from public.courses;
alter table public._courses_backup_20261229 enable row level security;
revoke all on public._courses_backup_20261229 from anon, authenticated;

update public.app_announcements set title = replace(title, 'Learning Hub', 'Learning World') where title like '%Learning Hub%';
update public.categories set name = 'IMPACT Learning World' where slug = 'learning-hub';
update public.app_config set value = replace(value::text, 'Learning Hub', 'Learning World')::jsonb where value::text like '%Learning Hub%';
