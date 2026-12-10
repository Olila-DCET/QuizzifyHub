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
    "questions-college-ge.json",
)
SUBJECTS = (
    "Math",
    "English",
    "Science",
    "Filipino",
    "Araling Panlipunan",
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
    expected = 365
    if len(rows) != expected:
        raise ValueError(f"Expected {expected} questions; found {len(rows)}.")

    required = set(COLUMNS) - {"id"}
    seen_questions = set()
    groups = defaultdict(list)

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
            group = (row["grade_level"], row["subject"])
        elif row["education_level"] == "college":
            if row["curriculum"] != "ph-ched-ge":
                raise ValueError(f"Row {row_number} has the wrong college curriculum.")
            if row["grade_level"] is not None or row["course"] not in COLLEGE_COURSES:
                raise ValueError(f"Row {row_number} has an invalid college course.")
            group = (row["course"],)
        else:
            raise ValueError(f"Row {row_number} has an invalid education level.")

        if row["question_type"] != "multiple":
            raise ValueError(f"Row {row_number} is not multiple choice.")
        if not isinstance(row["options"], list) or len(row["options"]) != 4:
            raise ValueError(f"Row {row_number} must have exactly four options.")
        if len(set(row["options"])) != 4:
            raise ValueError(f"Row {row_number} has duplicate options.")
        if row["answer"] not in {"A", "B", "C", "D"}:
            raise ValueError(f"Row {row_number} has an invalid answer key.")
        if not row["options"][ord(row["answer"]) - ord("A")]:
            raise ValueError(f"Row {row_number} has an empty correct option.")
        if not row["question_text"].strip() or not row["explanation"].strip():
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

    for grade in GRADES:
        for subject in SUBJECTS:
            questions = groups.get((grade, subject), [])
            if len(questions) != 5:
                raise ValueError(f"{grade} / {subject}: expected 5, found {len(questions)}.")
            if set(question["answer"] for question in questions) != set("ABCD"):
                raise ValueError(f"{grade} / {subject}: answer positions are not balanced.")

    for course in COLLEGE_COURSES:
        questions = groups.get((course,), [])
        if len(questions) != 5:
            raise ValueError(f"{course}: expected 5, found {len(questions)}.")
        if set(question["answer"] for question in questions) != set("ABCD"):
            raise ValueError(f"{course}: answer positions are not balanced.")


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
