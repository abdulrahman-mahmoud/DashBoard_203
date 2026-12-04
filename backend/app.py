import os
from flask import Flask, jsonify, request, send_from_directory
from dashboard_db import FRONTEND_DIR, get_db

app = Flask(__name__, static_folder=FRONTEND_DIR)

VALID_SCHOOLS = {"ALL", "all", ""}  # 'ALL'/'' mean no school filter; actual codes validated against DB
YEAR_MIN = 2021
YEAR_MAX = 2026


def _school_codes():
    conn = get_db()
    try:
        return {r[0] for r in conn.execute('SELECT code FROM "Schools"').fetchall()}
    finally:
        conn.close()


def _rows(table, year=None, school=None):
    conn = get_db()
    try:
        sql = f'SELECT * FROM "{table}"'
        params = []
        clauses = []
        if year is not None and year != "":
            clauses.append("year = ?")
            params.append(year)
        if school is not None and school not in ("", "ALL", "all"):
            clauses.append("school_code = ?")
            params.append(school)
        if clauses:
            sql += " WHERE " + " AND ".join(clauses)
        cur = conn.execute(sql, params)
        return [dict(r) for r in cur.fetchall()]
    finally:
        conn.close()


def _validate_year(raw):
    """Return int year or raise a 400."""
    if raw is None or raw == "":
        return None
    try:
        year = int(raw)
    except (ValueError, TypeError):
        raise BadRequest("year must be an integer")
    if year < YEAR_MIN or year > YEAR_MAX:
        raise BadRequest(f"year must be between {YEAR_MIN} and {YEAR_MAX}")
    return year


def _validate_school(raw):
    if raw is None or raw == "" or raw in ("ALL", "all"):
        return raw
    codes = _school_codes()
    if raw not in codes:
        raise BadRequest(f"unknown school '{raw}'; valid: {sorted(codes)} or ALL")
    return raw


class BadRequest(Exception):
    pass


@app.errorhandler(BadRequest)
def _bad_request(e):
    return jsonify({"error": str(e)}), 400


@app.route("/")
def index():
    return send_from_directory(FRONTEND_DIR, "index.html")


@app.route("/<path:filename>")
def static_files(filename):
    return send_from_directory(FRONTEND_DIR, filename)


@app.route("/api/schools")
def schools():
    conn = get_db()
    try:
        cur = conn.execute('SELECT * FROM "Schools"')
        return jsonify([dict(r) for r in cur.fetchall()])
    finally:
        conn.close()


@app.route("/api/programs")
def programs():
    conn = get_db()
    try:
        cur = conn.execute('SELECT * FROM "Programs"')
        return jsonify([dict(r) for r in cur.fetchall()])
    finally:
        conn.close()


@app.route("/api/enrollments")
def enrollments():
    year = _validate_year(request.args.get("year"))
    school = _validate_school(request.args.get("school"))
    return jsonify(_rows("Enrollments", year, school))


@app.route("/api/course_metrics")
def course_metrics():
    year = _validate_year(request.args.get("year"))
    school = _validate_school(request.args.get("school"))
    return jsonify(_rows("Course_Metrics", year, school))


@app.route("/api/research_data")
def research_data():
    conn = get_db()
    try:
        tables = (
            "Research_Publications",
            "Research_Areas",
            "Publication_Schools",
            "Publication_Areas",
        )
        return jsonify({
            table: [dict(row) for row in conn.execute(f'SELECT * FROM "{table}"').fetchall()]
            for table in tables
        })
    finally:
        conn.close()


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    host = os.environ.get("HOST", "127.0.0.1")
    debug = os.environ.get("FLASK_DEBUG", "") == "1"
    app.run(host=host, port=port, debug=debug)
