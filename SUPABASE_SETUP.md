# Shared question bank setup

The shared question bank uses Supabase Postgres and is read-only from the website. The current demo login is still browser-local and must not be used to protect shared database writes.

## 1. Create the database

1. Create a Supabase project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. Open the project's SQL Editor and run [`supabase/schema.sql`](./supabase/schema.sql).
3. In Project Settings, copy the Project URL and the public `sb_publishable_...` key into [`supabase-config.js`](./supabase-config.js):

   ```js
   window.QUIZZIFY_SUPABASE_CONFIG = Object.freeze({
     url: 'https://YOUR_PROJECT_ID.supabase.co',
     publishableKey: 'sb_publishable_YOUR_PUBLIC_KEY'
   });
   ```

   The publishable key is intended for browser use; row-level security and table grants control data access. Never put a `sb_secret_...` or legacy `service_role` key in this file or any frontend code. The Data API request sends the publishable key in the `apikey` header; it does not use it as a bearer token.

## 2. Run the website locally

Serve the workspace over HTTP instead of opening the HTML files directly. In VS Code, use Live Server, or run `py -m http.server 5500` from the project directory and open `http://localhost:5500/index.html`.

Open the dashboard to see published questions in the shared bank, grouped into topic cards. Choose **Take this topic** to practice one topic or preview its questions first. Use the filters to narrow the list by education level, grade (K–12), one of the shared subjects (Science, Filipino, English, ESP, Math, MAPEH, or TLE), and question type. Selected filters appear as removable chips. User-created quizzes require 5–10 questions and one Easy, Moderate, Hard, or Extreme difficulty selection. They are submitted to a shared pending-review queue and do not appear in the bank until an admin approves them.

## 3. Import licensed questions

The `question_bank` table stores:

- `education_level`: `k12` or `college`
- `curriculum`: `ph-deped-k12` for K-12 rows or `ph-ched-ge` for college general-education rows
- `grade_level`: `Kindergarten`, `Grade 1` through `Grade 12` for K-12 rows; `NULL` for college
- `course`: `NULL` for K-12 rows; the college course name for college rows
- `subject`, optional `topic`, `learning_competency`, `quarter` (1-4 where applicable), `question_type` (`multiple` or `short`), `question_text`, `options` (a JSON array), `answer`, and optional `explanation`
- `source_title`, `source_url`, `license`, and `attribution` for every row
- `is_published`: defaults to `false`; set to `true` only after review

For multiple choice, store choices as a JSON array and `answer` as the matching letter (`A`, `B`, `C`, or `D`). For short answer, use an empty options array and store the accepted answer in `answer`. Do not publish rows without checking the license and attribution for that specific source.

## Import the draft set

The repository includes [`supabase/seed-original-bank.sql`](./supabase/seed-original-bank.sql), generated from the JSON source files by `py supabase\build_question_seed.py`. It inserts 1,455 original draft questions: 1,255 for Kindergarten through Grade 12 and 200 for College. Each topic has five questions. K–12 uses Science, Filipino, English, ESP, Math, MAPEH, and TLE; the College question topics retain their course metadata and use those same seven subject categories. In the Supabase project's SQL Editor, run the complete file. Its final query should report 1,255 `k12` drafts and 200 `college` drafts.

The seed uses stable IDs and `ON CONFLICT (id) DO NOTHING`, so it can be rerun without inserting duplicates. It inserts rows as unpublished (`is_published = false`). After reviewing the new set, run [`supabase/publish-original-bank.sql`](./supabase/publish-original-bank.sql). It first verifies the complete 1,255/200 import, then publishes the new subjects and safely unpublishes, without deleting, retired subject rows such as K–12 Araling Panlipunan and College `General Education`. Its final query should report the published rows by education level and subject.

The seed generator validates that each grade/subject/topic group and each College subject/topic group has exactly five multiple-choice questions, including all four answer positions. The script can be rerun whenever the source JSON files change.

## Content status and licensing

The 1,455-question source set is authored as original content and broadly aligned with the Philippine K–12 and CHED GE curricula; it does not reproduce official competency text. It has not received an additional educator review, so verify factual accuracy, age/course fit, attribution, and licensing before relying on it for assessments. The DepEd Learning Resources Management and Development System [catalog](https://lrmds.deped.gov.ph/k_to_12) covers Kindergarten through Grade 12. Its [terms](https://lrmds.deped.gov.ph/terms) state attribution, non-commercial, and share-alike conditions, but catalog entries can identify separate copyright owners and limited conditions of use. For example, one [Grade 4 Filipino resource](https://lrmds.deped.gov.ph/detail/26011) lists a Schools Division as copyright owner and only “Use, Copy, Print” as conditions. Verify each item's rights before reproducing it in this database.

OpenStax's [Introductory Statistics preface](https://openstax.org/books/introductory-statistics/pages/preface) confirms CC BY 4.0 for that book. Its [College Success preface](https://openstax.org/books/college-success/pages/preface) confirms CC BY-NC-SA 4.0, which requires non-commercial use and share-alike for adaptations. These are useful college sources, but they do not cover the full Philippine K-12 curriculum or all college general-education subjects. The generated originals use CC BY 4.0 attribution metadata; check the stated alignment and license before making any row public.

For original rows, use `source_title = 'QuizzifyHub original question bank'`, `source_url = 'https://creativecommons.org/licenses/by/4.0/'`, `license = 'CC BY 4.0'`, and an attribution identifying QuizzifyHub contributors and any edits. Cite the curriculum guide used for the question's competency in `attribution` or `topic`.

## Access model and current limitations

If the Supabase project already exists, rerun [`supabase/schema.sql`](./supabase/schema.sql) to update the quiz-submission policies and enforce the seven subject categories for new submissions and published question-bank rows. Reclassify older submissions that use retired subjects, or reject them before approval. This does not publish or reseed questions; run the generated seed and publish scripts separately.

Row-level security permits public reads only for published question-bank rows and approved community quizzes. The browser cannot insert, update, or delete `question_bank` rows. It can submit quiz proposals to `quiz_submissions`; database constraints limit proposals to 5–10 valid questions and submissions always enter with `status = 'pending'`. A proposal appears in the shared bank and available quizzes only after an administrator approves it.

To review submissions, run [`supabase/review-quiz-submissions.sql`](./supabase/review-quiz-submissions.sql) in the Supabase SQL Editor. After reviewing one, replace the example UUID and run:

```sql
update public.quiz_submissions
set status = 'approved'
where id = 'REPLACE-WITH-SUBMISSION-UUID'
  and status = 'pending';
```

Set `status = 'rejected'` instead to reject a proposal. SQL Editor changes are administrator-only; there is no browser policy to approve or reject. The existing username/password login and `submitted_by` label are browser-local and are not verified identities. Public submissions can be spammed, so add Supabase Auth and rate limiting before using this workflow for a production service. Contributors must confirm they created or have permission to share the questions under CC BY 4.0; administrators should still review content and attribution before approving.

The dashboard links to separate My Quizzes and My Results pages. Local quiz results remain in `localStorage`; My Quizzes shows browser-local submissions and approved shared quizzes attributed to the current username.
