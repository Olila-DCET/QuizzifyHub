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

Open the dashboard to see all published questions in the shared bank, grouped into expandable topic cards. Use the filters to narrow the list: K–12 questions can be filtered by grade, one of the five subjects (Math, English, Science, Filipino, or Araling Panlipunan), and question type; college questions can be filtered by one of the eight CHED General Education core courses and question type. The displayed questions can be turned into a practice quiz. The website does not write question-bank rows; import reviewed material through the Supabase dashboard.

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

The repository includes [`supabase/seed-original-bank.sql`](./supabase/seed-original-bank.sql), which inserts 365 original draft questions: 325 for Kindergarten through Grade 12 and 40 for the eight CHED General Education courses. In the Singapore project's SQL Editor, run the complete file. Its final query should report 325 `k12` drafts and 40 `college` drafts.

The seed uses stable IDs and `ON CONFLICT (id) DO NOTHING`, so it can be rerun without inserting duplicates. It inserts rows as unpublished (`is_published = false`). After reviewing them, run [`supabase/publish-original-bank.sql`](./supabase/publish-original-bank.sql) to publish this original set; its final query should report 325 `k12` and 40 `college` questions. The current 365-question import was published at the user's request before an additional educator review.

## Content status and licensing

The live 365-question set is authored as original content and broadly aligned with the Philippine K-12 and CHED GE curricula; it does not reproduce official competency text. It has not received an additional educator review, so verify factual accuracy, age/course fit, attribution, and licensing before relying on it for assessments. The DepEd Learning Resources Management and Development System [catalog](https://lrmds.deped.gov.ph/k_to_12) covers Kindergarten through Grade 12. Its [terms](https://lrmds.deped.gov.ph/terms) state attribution, non-commercial, and share-alike conditions, but catalog entries can identify separate copyright owners and limited conditions of use. For example, one [Grade 4 Filipino resource](https://lrmds.deped.gov.ph/detail/26011) lists a Schools Division as copyright owner and only “Use, Copy, Print” as conditions. Verify each item's rights before reproducing it in this database.

OpenStax's [Introductory Statistics preface](https://openstax.org/books/introductory-statistics/pages/preface) confirms CC BY 4.0 for that book. Its [College Success preface](https://openstax.org/books/college-success/pages/preface) confirms CC BY-NC-SA 4.0, which requires non-commercial use and share-alike for adaptations. These are useful college sources, but they do not cover the full Philippine K-12 curriculum or all college general-education subjects. The generated originals use CC BY 4.0 attribution metadata; check the stated alignment and license before making any row public.

For original rows, use `source_title = 'QuizzifyHub original question bank'`, `source_url = 'https://creativecommons.org/licenses/by/4.0/'`, `license = 'CC BY 4.0'`, and an attribution identifying QuizzifyHub contributors and any edits. Cite the curriculum guide used for the question's competency in `attribution` or `topic`.

## Access model and current limitations

Row-level security permits public reads only for published rows. There are deliberately no browser insert, update, or delete policies. Answers are sent to the browser so the current client-side quiz can grade practice attempts; this is suitable for practice, not a secure/high-stakes assessment. The existing admin login is hard-coded demo authentication and cannot securely authorize database changes. Add managed Supabase Auth and server-side authorization before enabling shared question editing or student accounts.

Existing user-created quizzes and quiz results still use `localStorage`; only the question bank is shared across devices.
