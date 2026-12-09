-- Language programme: every language has 6 books (CEFR A1–C2). Each book is its own course, so payment,
-- enrollment, access, progress and certificates keep working per course unchanged.
-- `level` (Beginner/Intermediate/Advanced) stays for the website; `cefr` is the precise level.
alter table public.courses
  add column if not exists language text,
  add column if not exists cefr text check (cefr in ('A1','A2','B1','B2','C1','C2'));

create or replace function public.cefr_classification(p_cefr text) returns text
language sql immutable set search_path = '' as $$
  select case p_cefr when 'A1' then 'Beginner' when 'A2' then 'Elementary' when 'B1' then 'Intermediate'
    when 'B2' then 'Upper-Intermediate' when 'C1' then 'Advanced' when 'C2' then 'Proficient' end
$$;

-- Backfill existing language courses: Beginner → A1, Intermediate → B1, Advanced → C1
update public.courses
set language = trim(split_part(title, ':', 1)),
    cefr = case level when 'Beginner' then 'A1' when 'Intermediate' then 'B1' when 'Advanced' then 'C1' end
where category_slug = 'languages' and cefr is null and position(':' in title) > 0;

create unique index if not exists courses_language_cefr_key on public.courses (language, cefr)
  where language is not null and cefr is not null;

-- Create the missing books as drafts (the team sets the price and publishes them)
insert into public.courses (slug, title, category_slug, level, price, status, access_days, language, cefr, summary)
select lower(regexp_replace(l.language, '[^A-Za-z]+', '-', 'g')) || '-' || lower(v.cefr) || '-' ||
         lower(replace(public.cefr_classification(v.cefr), '-', '')),
       l.language || ': ' || v.cefr || ' · ' || public.cefr_classification(v.cefr) || ' ' || l.language,
       'languages',
       case when v.cefr in ('A1','A2') then 'Beginner' when v.cefr in ('B1','B2') then 'Intermediate' else 'Advanced' end,
       0, 'draft', 120, l.language, v.cefr,
       'Book ' || v.n || ' of 6: ' || public.cefr_classification(v.cefr) || ' ' || l.language || ' (' || v.cefr || '). 30 modules, 300 lessons.'
from (select distinct language from public.courses where language is not null) l
cross join (values ('A1',1),('A2',2),('B1',3),('B2',4),('C1',5),('C2',6)) v(cefr, n)
where not exists (select 1 from public.courses c where c.language = l.language and c.cefr = v.cefr);

-- Name every book with its classification, e.g. "French: A1 · Beginner French".
-- Keeping "Language:" first keeps older app versions and the speaking coach reading the language right.
update public.courses
set title = language || ': ' || cefr || ' · ' || public.cefr_classification(cefr) || ' ' || language
where language is not null and cefr is not null;
