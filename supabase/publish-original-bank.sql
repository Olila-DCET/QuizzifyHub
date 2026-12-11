begin;

do $$
declare
  k12_count integer;
  college_count integer;
begin
  select
    count(*) filter (where education_level = 'k12'),
    count(*) filter (where education_level = 'college')
  into k12_count, college_count
  from public.question_bank
  where source_title = 'QuizzifyHub original question bank'
    and source_url = 'https://creativecommons.org/licenses/by/4.0/'
    and license = 'CC BY 4.0'
    and subject in ('Science', 'Filipino', 'English', 'ESP', 'Math', 'MAPEH', 'TLE');

  if k12_count <> 1255 or college_count <> 200 then
    raise exception 'Expected 1,255 K-12 and 200 College questions. Import the complete generated seed before publishing.';
  end if;
end;
$$;

update public.question_bank
set is_published = false
where source_title = 'QuizzifyHub original question bank'
  and source_url = 'https://creativecommons.org/licenses/by/4.0/'
  and license = 'CC BY 4.0'
  and is_published = true
  and subject not in ('Science', 'Filipino', 'English', 'ESP', 'Math', 'MAPEH', 'TLE');

update public.question_bank
set is_published = true
where source_title = 'QuizzifyHub original question bank'
  and source_url = 'https://creativecommons.org/licenses/by/4.0/'
  and license = 'CC BY 4.0'
  and is_published = false
  and subject in ('Science', 'Filipino', 'English', 'ESP', 'Math', 'MAPEH', 'TLE');

select education_level, subject, count(*) as published_questions
from public.question_bank
where source_title = 'QuizzifyHub original question bank'
  and source_url = 'https://creativecommons.org/licenses/by/4.0/'
  and license = 'CC BY 4.0'
  and is_published = true
group by education_level, subject
order by education_level, subject;

commit;
