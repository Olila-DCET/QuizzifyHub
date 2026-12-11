create extension if not exists pgcrypto;

create table if not exists public.question_bank (
  id uuid primary key default gen_random_uuid(),
  education_level text not null check (education_level in ('k12', 'college')),
  curriculum text not null,
  grade_level text,
  course text,
  subject text not null,
  topic text,
  learning_competency text,
  quarter smallint check (quarter between 1 and 4),
  question_type text not null check (question_type in ('multiple', 'short')),
  question_text text not null,
  options jsonb not null default '[]'::jsonb,
  answer text not null,
  explanation text,
  source_title text not null,
  source_url text not null,
  license text not null,
  attribution text not null,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  constraint question_bank_curriculum_check check (
    (education_level = 'k12' and curriculum = 'ph-deped-k12')
    or
    (education_level = 'college' and curriculum = 'ph-ched-ge')
  ),
  constraint question_bank_curriculum_unit_check check (
    (education_level = 'k12' and grade_level is not null and course is null)
    or
    (education_level = 'college' and grade_level is null and course is not null)
  ),
  constraint question_bank_options_check check (
    case
      when jsonb_typeof(options) <> 'array' then false
      when question_type = 'multiple' then jsonb_array_length(options) >= 2
      when question_type = 'short' then jsonb_array_length(options) = 0
      else false
    end
  )
);

alter table public.question_bank
  drop constraint if exists question_bank_published_subject_check;
alter table public.question_bank
  add constraint question_bank_published_subject_check
  check (
    not is_published
    or subject in ('Science', 'Filipino', 'English', 'ESP', 'Math', 'MAPEH', 'TLE')
  )
  not valid;

create index if not exists question_bank_k12_lookup_idx
  on public.question_bank (grade_level, subject, question_type)
  where education_level = 'k12' and is_published = true;

create index if not exists question_bank_college_lookup_idx
  on public.question_bank (course, subject, question_type)
  where education_level = 'college' and is_published = true;

alter table public.question_bank enable row level security;

revoke all on table public.question_bank from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on table public.question_bank to anon, authenticated;

drop policy if exists "Published questions are readable" on public.question_bank;
create policy "Published questions are readable"
  on public.question_bank
  for select
  to anon, authenticated
  using (is_published = true);

create table if not exists public.quiz_submissions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  education_level text not null check (education_level in ('k12', 'college')),
  grade_level text,
  course text,
  subject text not null,
  difficulty text not null check (difficulty in ('easy', 'moderate', 'hard', 'extreme')),
  question_type text not null check (question_type in ('multiple', 'short')),
  questions jsonb not null,
  submitted_by text not null check (char_length(btrim(submitted_by)) between 1 and 80),
  license_agreed boolean not null check (license_agreed = true),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  constraint quiz_submissions_education_context_check check (
    (education_level = 'k12' and grade_level is not null and char_length(btrim(grade_level)) between 1 and 80 and course is null)
    or
    (education_level = 'college' and grade_level is null and course is not null and char_length(btrim(course)) between 1 and 100)
  ),
  constraint quiz_submissions_questions_check check (
    case
      when jsonb_typeof(questions) = 'array' then
        jsonb_array_length(questions) between 5 and 10
        and octet_length(questions::text) <= 65536
      else false
    end
  )
);

alter table public.quiz_submissions
  drop constraint if exists quiz_submissions_subject_check;
alter table public.quiz_submissions
  add constraint quiz_submissions_subject_check
  check (
    subject in ('Science', 'Filipino', 'English', 'ESP', 'Math', 'MAPEH', 'TLE')
    or status = 'rejected'
  )
  not valid;

create index if not exists quiz_submissions_approved_idx
  on public.quiz_submissions (created_at desc)
  where status = 'approved';

create or replace function public.validate_quiz_submission()
returns trigger
language plpgsql
as $$
declare
  question jsonb;
  question_text text;
  answer text;
  options jsonb;
  option_count integer;
begin
  for question in select value from jsonb_array_elements(new.questions)
  loop
    question_text := btrim(coalesce(question ->> 'questionText', ''));
    answer := btrim(coalesce(question ->> 'answer', ''));

    if jsonb_typeof(question) <> 'object'
      or jsonb_typeof(question -> 'questionText') <> 'string'
      or jsonb_typeof(question -> 'answer') <> 'string'
      or char_length(question_text) not between 1 and 1000
      or char_length(answer) not between 1 and 500 then
      raise exception 'Every question must include non-empty questionText and answer fields within the allowed length.';
    end if;

    if new.question_type = 'multiple' then
      options := question -> 'options';
      if jsonb_typeof(options) <> 'array' then
        raise exception 'Every multiple-choice question must include exactly four options.';
      end if;
      if jsonb_array_length(options) <> 4 then
        raise exception 'Every multiple-choice question must include exactly four options.';
      end if;
      if answer not in ('A', 'B', 'C', 'D') then
        raise exception 'Multiple-choice answers must be A, B, C, or D.';
      end if;

      select count(distinct lower(btrim(value)))
      into option_count
      from jsonb_array_elements_text(options);

      if option_count <> 4 or exists (
        select 1
        from jsonb_array_elements(options) as option_value(value)
        where jsonb_typeof(value) <> 'string'
          or char_length(btrim(value #>> '{}')) = 0
          or char_length(value #>> '{}') > 500
      ) then
        raise exception 'Multiple-choice options must be four unique, non-empty values of at most 500 characters.';
      end if;
    end if;
  end loop;

  return new;
end;
$$;

drop trigger if exists quiz_submissions_validate on public.quiz_submissions;
create trigger quiz_submissions_validate
  before insert or update of title, education_level, grade_level, course, subject, difficulty, question_type, questions, submitted_by, license_agreed
  on public.quiz_submissions
  for each row
  execute function public.validate_quiz_submission();

alter table public.quiz_submissions enable row level security;

revoke all on table public.quiz_submissions from anon, authenticated;
grant select on table public.quiz_submissions to anon, authenticated;
grant insert (id, title, education_level, grade_level, course, subject, difficulty, question_type, questions, submitted_by, license_agreed)
  on table public.quiz_submissions to anon, authenticated;

drop policy if exists "Approved community quizzes are readable" on public.quiz_submissions;
create policy "Approved community quizzes are readable"
  on public.quiz_submissions
  for select
  to anon, authenticated
  using (status = 'approved');

drop policy if exists "Community quizzes enter review as pending" on public.quiz_submissions;
create policy "Community quizzes enter review as pending"
  on public.quiz_submissions
  for insert
  to anon, authenticated
  with check (status = 'pending' and license_agreed = true);
