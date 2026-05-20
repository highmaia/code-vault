import os
import sqlite3
from datetime import timedelta
from flask import Flask, request, jsonify, session, send_from_directory
from functools import wraps

app = Flask(__name__, static_folder="static")
app.secret_key = os.environ.get("SECRET_KEY", "change-this-secret-key-in-production")
app.permanent_session_lifetime = timedelta(hours=12)

PASSWORD = os.environ.get("VAULT_PASSWORD", "admin123")
DB_PATH = os.environ.get("DB_PATH", "vault.db")


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with get_db() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS codes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                value TEXT NOT NULL UNIQUE,
                used INTEGER NOT NULL DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                used_at DATETIME
            )
        """)
        conn.commit()


def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if not session.get("authenticated"):
            return jsonify({"error": "Unauthorized"}), 401
        return f(*args, **kwargs)
    return decorated


# --- Auth Routes ---

@app.route("/api/login", methods=["POST"])
def login():
    session.permanent = True
    session["authenticated"] = True
    return jsonify({"ok": True})


@app.route("/api/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"ok": True})


@app.route("/api/auth-status")
def auth_status():
    return jsonify({"authenticated": bool(session.get("authenticated"))})


# --- Code Routes ---

@app.route("/api/codes", methods=["GET"])
@login_required
def get_codes():
    with get_db() as conn:
        rows = conn.execute(
            "SELECT id, value, used, created_at, used_at FROM codes ORDER BY used ASC, created_at DESC"
        ).fetchall()
    return jsonify([dict(r) for r in rows])


@app.route("/api/codes", methods=["POST"])
@login_required
def add_codes():
    data = request.get_json()
    raw = data.get("codes", "")
    # split by newlines or commas, strip whitespace
    items = [c.strip() for c in raw.replace(",", "\n").splitlines() if c.strip()]

    if not items:
        return jsonify({"error": "Nenhum código fornecido"}), 400

    added = 0
    duplicates = 0
    with get_db() as conn:
        for item in items:
            try:
                conn.execute("INSERT INTO codes (value) VALUES (?)", (item,))
                added += 1
            except sqlite3.IntegrityError:
                duplicates += 1
        conn.commit()

    return jsonify({"added": added, "duplicates": duplicates})


@app.route("/api/codes/<int:code_id>/use", methods=["PATCH"])
@login_required
def use_code(code_id):
    with get_db() as conn:
        row = conn.execute("SELECT used FROM codes WHERE id = ?", (code_id,)).fetchone()
        if not row:
            return jsonify({"error": "Código não encontrado"}), 404
        if row["used"]:
            return jsonify({"error": "Código já foi usado"}), 409
        conn.execute(
            "UPDATE codes SET used = 1, used_at = CURRENT_TIMESTAMP WHERE id = ?",
            (code_id,)
        )
        conn.commit()
    return jsonify({"ok": True})


@app.route("/api/codes/<int:code_id>", methods=["DELETE"])
@login_required
def delete_code(code_id):
    with get_db() as conn:
        conn.execute("DELETE FROM codes WHERE id = ?", (code_id,))
        conn.commit()
    return jsonify({"ok": True})


@app.route("/api/codes/clear-used", methods=["DELETE"])
@login_required
def clear_used():
    with get_db() as conn:
        conn.execute("DELETE FROM codes WHERE used = 1")
        conn.commit()
    return jsonify({"ok": True})


@app.route("/api/stats")
@login_required
def stats():
    with get_db() as conn:
        total = conn.execute("SELECT COUNT(*) FROM codes").fetchone()[0]
        used = conn.execute("SELECT COUNT(*) FROM codes WHERE used = 1").fetchone()[0]
    return jsonify({"total": total, "used": used, "available": total - used})


# --- Serve Frontend ---

@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve(path):
    if path and os.path.exists(os.path.join(app.static_folder, path)):
        return send_from_directory(app.static_folder, path)
    return send_from_directory(app.static_folder, "index.html")


if __name__ == "__main__":
    init_db()
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)
