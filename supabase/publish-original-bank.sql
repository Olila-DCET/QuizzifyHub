begin;

update public.question_bank
set is_published = true
where source_title = 'QuizzifyHub original question bank'
  and source_url = 'https://creativecommons.org/licenses/by/4.0/'
  and license = 'CC BY 4.0'
  and is_published = false;

select education_level, count(*) as published_questions
from public.question_bank
where source_title = 'QuizzifyHub original question bank'
  and source_url = 'https://creativecommons.org/licenses/by/4.0/'
  and license = 'CC BY 4.0'
  and is_published = true
group by education_level
order by education_level;

commit;
