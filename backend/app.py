import os

from flask import Flask, jsonify, request, send_from_directory

from dashboard_db import FRONTEND_DIR, get_db, load_data

app = Flask(__name__, static_folder=FRONTEND_DIR)


@app.route("/")
def index():
    return send_from_directory(FRONTEND_DIR, "index.html")


@app.route("/<path:filename>")
def static_files(filename):
    return send_from_directory(FRONTEND_DIR, filename)


def _rows(table, year=None, school=None):
    conn = get_db()
    sql = f'SELECT * FROM "{table}"'
    params = []
    clauses = []
    if year is not None and year != "":
        clauses.append("year = ?")
        params.append(int(year))
    if school is not None and school not in ("", "ALL", "all", None):
        clauses.append("school_code = ?")
        params.append(school)
    if clauses:
        sql += " WHERE " + " AND ".join(clauses)
    cur = conn.execute(sql, params)
    data = [dict(r) for r in cur.fetchall()]
    conn.close()
    return data


@app.route("/api/schools")
def schools():
    conn = get_db()
    cur = conn.execute('SELECT * FROM "Schools"')
    data = [dict(r) for r in cur.fetchall()]
    conn.close()
    return jsonify(data)


@app.route("/api/programs")
def programs():
    conn = get_db()
    cur = conn.execute('SELECT * FROM "Programs"')
    data = [dict(r) for r in cur.fetchall()]
    conn.close()
    return jsonify(data)


@app.route("/api/enrollments")
def enrollments():
    year = request.args.get("year")
    school = request.args.get("school")
    return jsonify(_rows("Enrollments", year, school))


@app.route("/api/course_metrics")
def course_metrics():
    year = request.args.get("year")
    school = request.args.get("school")
    return jsonify(_rows("Course_Metrics", year, school))


if __name__ == "__main__":
    load_data()
    port = int(os.environ.get("PORT", 5000))
    host = os.environ.get("HOST", "127.0.0.1")
    debug = os.environ.get("FLASK_DEBUG", "") == "1"
    app.run(host=host, port=port, debug=debug)