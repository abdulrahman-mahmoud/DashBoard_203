import os

from flask import Flask, jsonify, send_from_directory

from dashboard_db import FRONTEND_DIR, TABLE_NAME, get_db, load_data

app = Flask(__name__, static_folder=FRONTEND_DIR)


@app.route("/")
def index():
    return send_from_directory(FRONTEND_DIR, "index.html")


@app.route("/<path:filename>")
def static_files(filename):
    return send_from_directory(FRONTEND_DIR, filename)


@app.route("/api/rows")
def rows():
    conn = get_db()
    cur = conn.execute("SELECT * FROM " + TABLE_NAME)
    data = [dict(r) for r in cur.fetchall()]
    conn.close()
    return jsonify(data)


if __name__ == "__main__":
    load_data()
    port = int(os.environ.get("PORT", 5000))
    host = os.environ.get("HOST", "127.0.0.1")
    debug = os.environ.get("FLASK_DEBUG", "") == "1"
    app.run(host=host, port=port, debug=debug)