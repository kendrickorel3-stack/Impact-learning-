-- Signed-out visitors can never unlock a book, so skip the per-book access check for them.
-- Same rows and values as before; signed-in users are unchanged.
create or replace function public.book_catalog()
 returns table(id uuid, title text, description text, format text, book_type text, book_number integer, audience text, course_id uuid, course_title text, course_slug text, course_level text, audio_status text, audio_parts integer, audio_language text, unlocked boolean)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select li.id, li.title::text, li.description::text, li.format::text, li.book_type::text, li.book_number::int,
         li.audience::text, li.course_id, c.title::text, c.slug::text, c.level::text,
         li.audio_status::text, li.audio_parts::int, li.audio_language::text,
         case when (select auth.uid()) is null then false else book_unlocked(li.id) end
  from library_items li
  left join courses c on c.id = li.course_id
  where li.status = 'published'
    and (li.audience = 'student' or case when (select auth.uid()) is null then false else book_unlocked(li.id) end)
    and (li.course_id is null or c.status = 'published' or case when (select auth.uid()) is null then false else book_unlocked(li.id) end);
$function$;
