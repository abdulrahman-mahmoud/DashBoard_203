"""SQLite persistence for the Zewail City dashboard.

Schema is created separately (init_db) and NOT dropped on normal app startup.
Foreign keys are enabled per connection. Builds run inside a transaction.
Source CSVs in Dataset/ are read read-only; the original files are never modified.
"""
import csv
import os
import sqlite3

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.environ.get("DASHBOARD_DB", os.path.join(BASE_DIR, "zewail.db"))
DATASET_DIR = os.path.join(BASE_DIR, "Dataset")
FRONTEND_DIR = os.path.join(BASE_DIR, "Frontend")


def _read_csv(name):
    with open(os.path.join(DATASET_DIR, name), newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def init_db(db_path=None):
    """(Re)build zewail.db from the CSVs. Explicit; not called on app startup."""
    db_path = db_path or DB_PATH
    conn = sqlite3.connect(db_path)
    try:
        conn.execute("PRAGMA foreign_keys = ON")
        cur = conn.cursor()
        cur.execute("BEGIN")
        for t in (
            "Publication_Areas", "Publication_Schools", "Research_Publications",
            "Research_Areas", "Course_Metrics", "Enrollments", "Programs", "Schools"
        ):
            cur.execute('DROP TABLE IF EXISTS "%s"' % t)

        cur.execute('''CREATE TABLE "Schools" (
            code TEXT PRIMARY KEY,
            school_id INTEGER,
            name TEXT NOT NULL,
            color TEXT,
            research INTEGER,
            employment INTEGER,
            labs INTEGER,
            satisfaction INTEGER,
            retention INTEGER
        )''')
        cur.execute('''CREATE TABLE "Programs" (
            program_id INTEGER PRIMARY KEY,
            code TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            school_code TEXT NOT NULL,
            base_students INTEGER,
            growth REAL,
            tuition_k INTEGER,
            base_emp REAL,
            base_gpa REAL,
            FOREIGN KEY (school_code) REFERENCES "Schools"(code)
        )''')
        cur.execute('''CREATE TABLE "Enrollments" (
            enrollment_id INTEGER PRIMARY KEY,
            year INTEGER NOT NULL,
            program_code TEXT NOT NULL,
            program_name TEXT,
            school_code TEXT NOT NULL,
            total_students INTEGER,
            full_scholarship INTEGER,
            partial_scholarship INTEGER,
            self_funded INTEGER,
            avg_gpa REAL,
            honors_count INTEGER,
            good_standing_count INTEGER,
            probation_count INTEGER,
            tuition_k_egp INTEGER,
            net_revenue_m_egp REAL,
            employment_rate REAL,
            FOREIGN KEY (program_code) REFERENCES "Programs"(code),
            FOREIGN KEY (school_code) REFERENCES "Schools"(code),
            UNIQUE (year, program_code)
        )''')
        cur.execute('''CREATE TABLE "Course_Metrics" (
            metric_id INTEGER PRIMARY KEY,
            year INTEGER NOT NULL,
            school_code TEXT NOT NULL,
            semester TEXT NOT NULL,
            pass_rate INTEGER,
            FOREIGN KEY (school_code) REFERENCES "Schools"(code),
            UNIQUE (year, school_code, semester)
        )''')
        cur.execute('''CREATE TABLE "Research_Areas" (
            research_area_id TEXT PRIMARY KEY,
            name TEXT NOT NULL UNIQUE,
            data_status TEXT NOT NULL CHECK (data_status IN ('synthetic_demo', 'verified'))
        )''')
        cur.execute('''CREATE TABLE "Research_Publications" (
            publication_id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            publication_year INTEGER NOT NULL,
            publication_type TEXT NOT NULL,
            doi TEXT UNIQUE,
            source TEXT NOT NULL,
            data_status TEXT NOT NULL CHECK (data_status IN ('synthetic_demo', 'verified'))
        )''')
        cur.execute('''CREATE TABLE "Publication_Schools" (
            publication_id TEXT NOT NULL,
            school_code TEXT NOT NULL,
            is_primary INTEGER NOT NULL CHECK (is_primary IN (0, 1)),
            data_status TEXT NOT NULL CHECK (data_status IN ('synthetic_demo', 'verified')),
            PRIMARY KEY (publication_id, school_code),
            FOREIGN KEY (publication_id) REFERENCES "Research_Publications"(publication_id),
            FOREIGN KEY (school_code) REFERENCES "Schools"(code)
        )''')
        cur.execute('''CREATE TABLE "Publication_Areas" (
            publication_id TEXT NOT NULL,
            research_area_id TEXT NOT NULL,
            is_primary INTEGER NOT NULL CHECK (is_primary IN (0, 1)),
            data_status TEXT NOT NULL CHECK (data_status IN ('synthetic_demo', 'verified')),
            PRIMARY KEY (publication_id, research_area_id),
            FOREIGN KEY (publication_id) REFERENCES "Research_Publications"(publication_id),
            FOREIGN KEY (research_area_id) REFERENCES "Research_Areas"(research_area_id)
        )''')

        schools = _read_csv("schools.csv")
        for r in schools:
            cur.execute('INSERT INTO "Schools" (code, school_id, name, color, research, employment, labs, satisfaction, retention) VALUES (?,?,?,?,?,?,?,?,?)',
                        (r["code"], int(r["school_id"]), r["name"], r["color"], int(r["research"]), int(r["employment"]), int(r["labs"]), int(r["satisfaction"]), int(r["retention"])))

        programs = _read_csv("programs.csv")
        for r in programs:
            cur.execute('INSERT INTO "Programs" (program_id, code, name, school_code, base_students, growth, tuition_k, base_emp, base_gpa) VALUES (?,?,?,?,?,?,?,?,?)',
                        (int(r["program_id"]), r["code"], r["name"], r["school_code"], int(r["base_students"]), float(r["growth"]), int(r["tuition_k"]), float(r["base_emp"]), float(r["base_gpa"])))

        enrollments = _read_csv("enrollments.csv")
        for r in enrollments:
            cur.execute('INSERT INTO "Enrollments" (enrollment_id, year, program_code, program_name, school_code, total_students, full_scholarship, partial_scholarship, self_funded, avg_gpa, honors_count, good_standing_count, probation_count, tuition_k_egp, net_revenue_m_egp, employment_rate) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                        (int(r["enrollment_id"]), int(r["year"]), r["program_code"], r["program_name"], r["school_code"], int(r["total_students"]), int(r["full_scholarship"]), int(r["partial_scholarship"]), int(r["self_funded"]), float(r["avg_gpa"]), int(r["honors_count"]), int(r["good_standing_count"]), int(r["probation_count"]), int(r["tuition_k_egp"]), float(r["net_revenue_m_egp"]), float(r["employment_rate"])))

        metrics = _read_csv("course_metrics.csv")
        for r in metrics:
            cur.execute('INSERT INTO "Course_Metrics" (metric_id, year, school_code, semester, pass_rate) VALUES (?,?,?,?,?)',
                        (int(r["metric_id"]), int(r["year"]), r["school_code"], r["semester"], int(r["pass_rate"])))

        areas = _read_csv("research_areas.csv")
        for r in areas:
            cur.execute('INSERT INTO "Research_Areas" (research_area_id, name, data_status) VALUES (?,?,?)',
                        (r["research_area_id"], r["name"], r["data_status"]))

        publications = _read_csv("research_publications.csv")
        for r in publications:
            cur.execute('INSERT INTO "Research_Publications" (publication_id, title, publication_year, publication_type, doi, source, data_status) VALUES (?,?,?,?,?,?,?)',
                        (r["publication_id"], r["title"], int(r["publication_year"]), r["publication_type"], r["doi"] or None, r["source"], r["data_status"]))

        publication_schools = _read_csv("publication_schools.csv")
        for r in publication_schools:
            cur.execute('INSERT INTO "Publication_Schools" (publication_id, school_code, is_primary, data_status) VALUES (?,?,?,?)',
                        (r["publication_id"], r["school_code"], int(r["is_primary"]), r["data_status"]))

        publication_areas = _read_csv("publication_areas.csv")
        for r in publication_areas:
            cur.execute('INSERT INTO "Publication_Areas" (publication_id, research_area_id, is_primary, data_status) VALUES (?,?,?,?)',
                        (r["publication_id"], r["research_area_id"], int(r["is_primary"]), r["data_status"]))

        cur.execute('CREATE INDEX idx_enrollments_year ON "Enrollments"(year)')
        cur.execute('CREATE INDEX idx_enrollments_school ON "Enrollments"(school_code)')
        cur.execute('CREATE INDEX idx_enrollments_program ON "Enrollments"(program_code)')
        cur.execute('CREATE INDEX idx_course_metrics_year ON "Course_Metrics"(year)')
        cur.execute('CREATE INDEX idx_course_metrics_school ON "Course_Metrics"(school_code)')
        cur.execute('CREATE INDEX idx_programs_school ON "Programs"(school_code)')
        cur.execute('CREATE INDEX idx_research_publications_year ON "Research_Publications"(publication_year)')
        cur.execute('CREATE INDEX idx_publication_schools_school ON "Publication_Schools"(school_code)')
        cur.execute('CREATE INDEX idx_publication_areas_area ON "Publication_Areas"(research_area_id)')

        conn.commit()
        print("initialized", db_path)
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def load_data():
    """Backwards-compatible alias; builds the DB once. Not called on app startup."""
    init_db(DB_PATH)


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def integrity_report(db_path=None):
    db_path = db_path or DB_PATH
    conn = sqlite3.connect(db_path)
    try:
        integrity = conn.execute("PRAGMA integrity_check").fetchone()[0]
        fk = conn.execute("PRAGMA foreign_key_check").fetchall()
        return {"integrity_check": integrity, "foreign_key_check": [tuple(r) for r in fk]}
    finally:
        conn.close()


if __name__ == "__main__":
    init_db()
    print(integrity_report())
