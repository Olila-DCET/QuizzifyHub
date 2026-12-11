select id, title, education_level, grade_level, course, subject, difficulty,
       question_type, questions, submitted_by, created_at
from public.quiz_submissions
where status = 'pending'
order by created_at;

-- After reviewing a submission, replace the UUID and run:
-- update public.quiz_submissions
-- set status = 'approved'
-- where id = 'REPLACE-WITH-SUBMISSION-UUID'
--   and status = 'pending';
--
-- To reject instead, change 'approved' to 'rejected'.
