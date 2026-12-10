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
