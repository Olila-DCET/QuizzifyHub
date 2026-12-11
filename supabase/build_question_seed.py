import json
import uuid
from collections import defaultdict
from pathlib import Path


ROOT = Path(__file__).parent
DATA_FILES = (
    "questions-k-2.json",
    "questions-grades-3-5.json",
    "questions-grades-6-8.json",
    "questions-grades-9-12.json",
    "questions-k12-new-subjects.json",
    "questions-college-ge.json",
)
SUBJECTS = (
    "Science",
    "Filipino",
    "English",
    "ESP",
    "Math",
    "MAPEH",
    "TLE",
)
GRADES = ("Kindergarten", *(f"Grade {grade}" for grade in range(1, 13)))
COLLEGE_COURSES = (
    "Understanding the Self",
    "Readings in Philippine History",
    "The Contemporary World",
    "Mathematics in the Modern World",
    "Purposive Communication",
    "Art Appreciation",
    "Science, Technology, and Society",
    "Ethics",
)
SOURCE_TITLE = "QuizzifyHub original question bank"
SOURCE_URL = "https://creativecommons.org/licenses/by/4.0/"
LICENSE = "CC BY 4.0"
COLUMNS = (
    "id",
    "education_level",
    "curriculum",
    "grade_level",
    "course",
    "subject",
    "topic",
    "learning_competency",
    "quarter",
    "question_type",
    "question_text",
    "options",
    "answer",
    "explanation",
    "source_title",
    "source_url",
    "license",
    "attribution",
    "is_published",
)


def validate_rows(rows):
    expected = 1455
    if len(rows) != expected:
        raise ValueError(f"Expected {expected} questions; found {len(rows)}.")

    required = set(COLUMNS) - {"id"}
    seen_questions = set()
    groups = defaultdict(list)
    k12_grade_subjects = set()
    education_counts = defaultdict(int)
    college_courses_seen = set()
    college_subjects_seen = set()

    for row_number, row in enumerate(rows, start=1):
        missing = required - row.keys()
        if missing:
            raise ValueError(f"Row {row_number} is missing: {sorted(missing)}")

        if row["education_level"] == "k12":
            if row["curriculum"] != "ph-deped-k12":
                raise ValueError(f"Row {row_number} has the wrong K-12 curriculum.")
            if row["grade_level"] not in GRADES or row["course"] is not None:
                raise ValueError(f"Row {row_number} has an invalid K-12 grade/course.")
            if row["subject"] not in SUBJECTS:
                raise ValueError(f"Row {row_number} has an invalid K-12 subject.")
            k12_grade_subjects.add((row["grade_level"], row["subject"]))
            group = ("k12", row["grade_level"], row["subject"], row["topic"])
        elif row["education_level"] == "college":
            if row["curriculum"] != "ph-ched-ge":
                raise ValueError(f"Row {row_number} has the wrong college curriculum.")
            if row["grade_level"] is not None or row["course"] not in COLLEGE_COURSES:
                raise ValueError(f"Row {row_number} has an invalid college course.")
            if row["subject"] not in SUBJECTS:
                raise ValueError(f"Row {row_number} has an invalid college subject.")
            college_courses_seen.add(row["course"])
            college_subjects_seen.add(row["subject"])
            group = ("college", row["subject"], row["topic"])
        else:
            raise ValueError(f"Row {row_number} has an invalid education level.")
        education_counts[row["education_level"]] += 1

        if not isinstance(row["topic"], str) or not row["topic"].strip():
            raise ValueError(f"Row {row_number} needs a topic.")
        if row["question_type"] != "multiple":
            raise ValueError(f"Row {row_number} is not multiple choice.")
        options = row["options"]
        if (
            not isinstance(options, list)
            or len(options) != 4
            or not all(isinstance(option, str) and option.strip() for option in options)
        ):
            raise ValueError(f"Row {row_number} must have exactly four options.")
        if len({" ".join(option.split()) for option in options}) != 4:
            raise ValueError(f"Row {row_number} has duplicate options.")
        if not isinstance(row["answer"], str) or row["answer"] not in {"A", "B", "C", "D"}:
            raise ValueError(f"Row {row_number} has an invalid answer key.")
        if not options[ord(row["answer"]) - ord("A")]:
            raise ValueError(f"Row {row_number} has an empty correct option.")
        if (
            not isinstance(row["question_text"], str)
            or not row["question_text"].strip()
            or not isinstance(row["explanation"], str)
            or not row["explanation"].strip()
        ):
            raise ValueError(f"Row {row_number} needs a question and explanation.")
        if row["source_title"] != SOURCE_TITLE:
            raise ValueError(f"Row {row_number} has unexpected source metadata.")
        if row["source_url"] != SOURCE_URL or row["license"] != LICENSE:
            raise ValueError(f"Row {row_number} has unexpected license metadata.")
        if row["is_published"] is not False:
            raise ValueError(f"Row {row_number} must remain unpublished for review.")
        if "K?12" in row["attribution"] or " ? " in row["attribution"]:
            raise ValueError(f"Row {row_number} has malformed attribution punctuation.")

        identity = (
            row["education_level"],
            row["grade_level"],
            row["course"],
            row["subject"],
            row["question_text"].strip().casefold(),
        )
        if identity in seen_questions:
            raise ValueError(f"Duplicate question at row {row_number}.")
        seen_questions.add(identity)
        groups[group].append(row)

    expected_grade_subjects = {
        (grade, subject)
        for grade in GRADES
        for subject in SUBJECTS
    }
    if k12_grade_subjects != expected_grade_subjects:
        missing = sorted(expected_grade_subjects - k12_grade_subjects)
        raise ValueError(f"Missing K-12 grade/subject groups: {missing}")

    if education_counts != {"k12": 1255, "college": 200}:
        raise ValueError(f"Expected 1,255 K-12 and 200 college questions; found {dict(education_counts)}.")
    if college_courses_seen != set(COLLEGE_COURSES):
        raise ValueError("The College set must retain all eight original course values.")
    if college_subjects_seen != set(SUBJECTS):
        raise ValueError("The College set must use all seven shared subject categories.")

    k12_group_count = sum(group[0] == "k12" for group in groups)
    college_group_count = sum(group[0] == "college" for group in groups)
    if (k12_group_count, college_group_count) != (251, 40):
        raise ValueError(
            "Expected 251 K-12 and 40 college topic groups; "
            f"found {k12_group_count} and {college_group_count}."
        )

    for group, questions in groups.items():
        if len(questions) != 5:
            raise ValueError(f"{' / '.join(group)}: expected 5, found {len(questions)}.")
        if set(question["answer"] for question in questions) != set("ABCD"):
            raise ValueError(f"{' / '.join(group)}: answer positions are not balanced.")


def sql_string(value):
    return "'" + value.replace("'", "''") + "'"


def sql_value(value):
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "TRUE" if value else "FALSE"
    if isinstance(value, list):
        encoded = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
        return f"{sql_string(encoded)}::jsonb"
    return sql_string(str(value))


def question_id(row):
    unit = row["grade_level"] or row["course"]
    key = ":".join(
        (
            row["education_level"],
            unit,
            row["subject"],
            row["question_text"].strip(),
        )
    )
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"quizzifyhub:{key}"))


def build_sql(rows):
    lines = [
        "-- Generated from the questions-*.json files by build_question_seed.py.",
        "-- All rows are drafts; review them before setting is_published = true.",
        "begin;",
        "",
    ]

    for start in range(0, len(rows), 75):
        batch = rows[start : start + 75]
        lines.append(
            "insert into public.question_bank ("
            + ", ".join(COLUMNS)
            + ") values"
        )
        for index, row in enumerate(batch):
            values = dict(row)
            values["id"] = question_id(row)
            sql_row = ", ".join(sql_value(values[column]) for column in COLUMNS)
            suffix = "," if index < len(batch) - 1 else ""
            lines.append(f"  ({sql_row}){suffix}")
        lines.append("on conflict (id) do nothing;")
        lines.append("")

    lines.extend(
        (
            "commit;",
            "",
            "select education_level, count(*) as draft_questions",
            "from public.question_bank",
            f"where source_title = {sql_string(SOURCE_TITLE)}",
            f"  and license = {sql_string(LICENSE)}",
            "  and is_published = false",
            "group by education_level",
            "order by education_level;",
            "",
        )
    )
    return "\n".join(lines)


def main():
    rows = []
    for filename in DATA_FILES:
        path = ROOT / filename
        if not path.is_file():
            raise FileNotFoundError(f"Missing question data file: {path}")
        data = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(data, list):
            raise ValueError(f"{filename} must contain a root JSON array.")
        rows.extend(data)

    validate_rows(rows)
    output = ROOT / "seed-original-bank.sql"
    output.write_text(build_sql(rows), encoding="utf-8", newline="\n")
    k12_count = sum(row["education_level"] == "k12" for row in rows)
    college_count = sum(row["education_level"] == "college" for row in rows)
    print(f"Wrote {output.name}: {k12_count} K-12 drafts, {college_count} college drafts.")


if __name__ == "__main__":
    main()
