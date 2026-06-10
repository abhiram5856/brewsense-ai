import sqlite3
import os
from datetime import datetime

DB_PATH = os.path.join(os.path.dirname(__file__), "..", "nutriq.db")
DATABASE_URL = os.environ.get("DATABASE_URL")
IS_POSTGRES = DATABASE_URL is not None


class PostgresCursorWrapper:
    def __init__(self, real_cursor):
        self.cursor = real_cursor
        self._lastrowid = None

    def execute(self, query, params=None):
        # Convert SQLite ? placeholders to %s PostgreSQL placeholders
        query_translated = query.replace("?", "%s")
        
        # PostgreSQL requires RETURNING for auto-incrementing IDs
        is_insert = query_translated.strip().upper().startswith("INSERT INTO")
        if is_insert:
            if "RETURNING" not in query_translated.upper():
                query_translated += " RETURNING id"

        if params is not None:
            self.cursor.execute(query_translated, params)
        else:
            self.cursor.execute(query_translated)

        if is_insert:
            try:
                row = self.cursor.fetchone()
                if row:
                    self._lastrowid = list(row.values())[0]
            except Exception:
                self._lastrowid = None
        else:
            self._lastrowid = None

    @property
    def lastrowid(self):
        return self._lastrowid

    @property
    def rowcount(self):
        return self.cursor.rowcount

    def fetchone(self):
        return self.cursor.fetchone()

    def fetchall(self):
        return self.cursor.fetchall()

    def close(self):
        self.cursor.close()


class PostgresConnectionWrapper:
    def __init__(self, real_conn):
        self.conn = real_conn

    def cursor(self):
        import psycopg2.extras
        real_cursor = self.conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor)
        return PostgresCursorWrapper(real_cursor)

    def commit(self):
        self.conn.commit()

    def rollback(self):
        self.conn.rollback()

    def close(self):
        self.conn.close()


def get_connection():
    if IS_POSTGRES:
        import psycopg2
        db_url = DATABASE_URL
        if db_url.startswith("postgres://"):
            db_url = db_url.replace("postgres://", "postgresql://", 1)
        conn = psycopg2.connect(db_url)
        return PostgresConnectionWrapper(conn)
    else:
        conn = sqlite3.connect(DB_PATH, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn


def init_db():
    """Create all tables if they don't exist."""
    conn = get_connection()
    cursor = conn.cursor()

    if IS_POSTGRES:
        # Create users table for PostgreSQL
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id              SERIAL PRIMARY KEY,
                email           VARCHAR(255) UNIQUE NOT NULL,
                username        VARCHAR(255) NOT NULL,
                hashed_password VARCHAR(255) NOT NULL,
                dietary_profile VARCHAR(50) NOT NULL DEFAULT 'general',
                calorie_limit   INTEGER NOT NULL DEFAULT 2000,
                sodium_limit    INTEGER NOT NULL DEFAULT 2300,
                sugar_limit     INTEGER NOT NULL DEFAULT 50,
                created_at      VARCHAR(50) NOT NULL DEFAULT (CURRENT_TIMESTAMP::text)
            )
        """)
        # Create scan_history table for PostgreSQL
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS scan_history (
                id              SERIAL PRIMARY KEY,
                user_id         INTEGER NOT NULL,
                filename        VARCHAR(255),
                risk_label      VARCHAR(50),
                confidence      REAL,
                health_score    INTEGER,
                nutrition_json  TEXT,
                coaching_json   TEXT,
                allergens_json  TEXT,
                ingredients_json TEXT,
                created_at      VARCHAR(50) NOT NULL DEFAULT (CURRENT_TIMESTAMP::text),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)
        # Create logged_servings table for PostgreSQL
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS logged_servings (
                id              SERIAL PRIMARY KEY,
                user_id         INTEGER NOT NULL,
                name            VARCHAR(255) NOT NULL,
                calories        INTEGER NOT NULL,
                sugar           REAL NOT NULL,
                sodium          INTEGER NOT NULL,
                created_at      VARCHAR(50) NOT NULL DEFAULT (CURRENT_TIMESTAMP::text),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)
    else:
        # Users table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id              INTEGER PRIMARY KEY AUTOINCREMENT,
                email           TEXT UNIQUE NOT NULL,
                username        TEXT NOT NULL,
                hashed_password TEXT NOT NULL,
                dietary_profile TEXT NOT NULL DEFAULT 'general',
                calorie_limit   INTEGER NOT NULL DEFAULT 2000,
                sodium_limit    INTEGER NOT NULL DEFAULT 2300,
                sugar_limit     INTEGER NOT NULL DEFAULT 50,
                created_at      TEXT NOT NULL DEFAULT (datetime('now'))
            )
        """)

        # Check and alter users table if newer columns are missing
        cursor.execute("PRAGMA table_info(users)")
        columns = [row["name"] for row in cursor.fetchall()]
        if "dietary_profile" not in columns:
            cursor.execute("ALTER TABLE users ADD COLUMN dietary_profile TEXT NOT NULL DEFAULT 'general'")
        if "calorie_limit" not in columns:
            cursor.execute("ALTER TABLE users ADD COLUMN calorie_limit INTEGER NOT NULL DEFAULT 2000")
        if "sodium_limit" not in columns:
            cursor.execute("ALTER TABLE users ADD COLUMN sodium_limit INTEGER NOT NULL DEFAULT 2300")
        if "sugar_limit" not in columns:
            cursor.execute("ALTER TABLE users ADD COLUMN sugar_limit INTEGER NOT NULL DEFAULT 50")

        # Scan history table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS scan_history (
                id              INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id         INTEGER NOT NULL,
                filename        TEXT,
                risk_label      TEXT,
                confidence      REAL,
                health_score    INTEGER,
                nutrition_json  TEXT,
                coaching_json   TEXT,
                allergens_json  TEXT,
                ingredients_json TEXT,
                created_at      TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

        # Logged servings table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS logged_servings (
                id              INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id         INTEGER NOT NULL,
                name            TEXT NOT NULL,
                calories        INTEGER NOT NULL,
                sugar           REAL NOT NULL,
                sodium          INTEGER NOT NULL,
                created_at      TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)

    conn.commit()
    conn.close()
    print("Database initialized successfully.")



def create_user(email: str, username: str, hashed_password: str) -> dict | None:
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            "INSERT INTO users (email, username, hashed_password) VALUES (?, ?, ?)",
            (email.lower().strip(), username.strip(), hashed_password)
        )
        conn.commit()
        user_id = cursor.lastrowid
        return {
            "id": user_id,
            "email": email,
            "username": username,
            "dietary_profile": "general",
            "calorie_limit": 2000,
            "sodium_limit": 2300,
            "sugar_limit": 50
        }
    except Exception as e:
        err_msg = str(e).lower()
        if "integrity" in err_msg or "unique" in err_msg or "duplicate key" in err_msg:
            return None  # email already registered
        raise e
    finally:
        conn.close()


def get_user_by_email(email: str) -> dict | None:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE email = ?", (email.lower().strip(),))
    row = cursor.fetchone()
    conn.close()
    if row:
        return dict(row)
    return None


def get_user_by_id(user_id: int) -> dict | None:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT id, email, username, dietary_profile, calorie_limit, sodium_limit, sugar_limit, created_at 
        FROM users WHERE id = ?
    """, (user_id,))
    row = cursor.fetchone()
    conn.close()
    if row:
        return dict(row)
    return None


def update_user_profile(user_id: int, dietary_profile: str, calorie_limit: int, sodium_limit: int, sugar_limit: int) -> bool:
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("""
            UPDATE users
            SET dietary_profile = ?,
                calorie_limit = ?,
                sodium_limit = ?,
                sugar_limit = ?
            WHERE id = ?
        """, (dietary_profile.lower().strip(), calorie_limit, sodium_limit, sugar_limit, user_id))
        conn.commit()
        return cursor.rowcount > 0
    except Exception:
        return False
    finally:
        conn.close()


def calculate_user_streak(user_id: int) -> int:
    conn = get_connection()
    cursor = conn.cursor()
    # Fetch distinct dates of user scans, sorted descending
    cursor.execute("""
        SELECT DISTINCT substr(created_at, 1, 10) as scan_date
        from scan_history
        WHERE user_id = ?
        ORDER BY scan_date DESC
    """, (user_id,))
    rows = cursor.fetchall()
    conn.close()
    
    if not rows:
        return 0
        
    from datetime import datetime, timedelta
    today_str = datetime.utcnow().strftime("%Y-%m-%d")
    yesterday_str = (datetime.utcnow() - timedelta(days=1)).strftime("%Y-%m-%d")
    
    dates = [row["scan_date"] for row in rows]
    
    # If the user hasn't scanned today or yesterday, the streak is broken (0)
    if dates[0] not in (today_str, yesterday_str):
        return 0
        
    # Count consecutive days
    streak = 1
    current_date = datetime.strptime(dates[0], "%Y-%m-%d")
    
    for i in range(1, len(dates)):
        next_date = datetime.strptime(dates[i], "%Y-%m-%d")
        diff = (current_date - next_date).days
        if diff == 1:
            streak += 1
            current_date = next_date
        elif diff > 1:
            break # streak ended
            
    return streak


def save_scan(user_id: int, filename: str, risk_label: str, confidence: float,
              health_score: int, nutrition_json: str, coaching_json: str,
              allergens_json: str, ingredients_json: str) -> int:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO scan_history
            (user_id, filename, risk_label, confidence, health_score,
             nutrition_json, coaching_json, allergens_json, ingredients_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (user_id, filename, risk_label, round(confidence, 4), health_score,
          nutrition_json, coaching_json, allergens_json, ingredients_json))
    conn.commit()
    scan_id = cursor.lastrowid
    conn.close()
    return scan_id


def get_user_scans(user_id: int) -> list:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT id, filename, risk_label, confidence, health_score, created_at
        FROM scan_history WHERE user_id = ?
        ORDER BY created_at DESC LIMIT 50
    """, (user_id,))
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_scan_detail(scan_id: int, user_id: int) -> dict | None:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT * FROM scan_history
        WHERE id = ? AND user_id = ?
    """, (scan_id, user_id))
    row = cursor.fetchone()
    conn.close()
    if row:
        return dict(row)
    return None


def delete_scan(scan_id: int, user_id: int) -> bool:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "DELETE FROM scan_history WHERE id = ? AND user_id = ?",
        (scan_id, user_id)
    )
    conn.commit()
    affected = cursor.rowcount
    conn.close()
    return affected > 0


def save_logged_serving(user_id: int, name: str, calories: int, sugar: float, sodium: int) -> int:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO logged_servings (user_id, name, calories, sugar, sodium)
        VALUES (?, ?, ?, ?, ?)
    """, (user_id, name.strip(), calories, round(sugar, 1), sodium))
    conn.commit()
    serving_id = cursor.lastrowid
    conn.close()
    return serving_id


def get_user_logged_servings(user_id: int) -> list:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
        SELECT id, name, calories, sugar, sodium, created_at
        FROM logged_servings WHERE user_id = ?
        ORDER BY created_at DESC
    """, (user_id,))
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]


def delete_logged_serving(serving_id: int, user_id: int) -> bool:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "DELETE FROM logged_servings WHERE id = ? AND user_id = ?",
        (serving_id, user_id)
    )
    conn.commit()
    affected = cursor.rowcount
    conn.close()
    return affected > 0


def clear_user_logged_servings(user_id: int) -> bool:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "DELETE FROM logged_servings WHERE user_id = ?",
        (user_id,)
    )
    conn.commit()
    affected = cursor.rowcount
    conn.close()
    return affected > 0

