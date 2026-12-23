import sqlite3

from config import DB_PATH


def get_connection():
    conn = sqlite3.connect(DB_PATH, timeout=5.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode = WAL")
    conn.execute("PRAGMA synchronous = NORMAL")
    conn.execute("PRAGMA busy_timeout = 5000")
    conn.execute("PRAGMA foreign_keys = ON")
    return conn

def init_db():
    conn = get_connection()
    try:
        conn.execute("BEGIN IMMEDIATE")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                auth_hash TEXT NOT NULL UNIQUE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS vaults (
                session_id INTEGER PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
                payload TEXT NOT NULL,
                revision INTEGER NOT NULL DEFAULT 1,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS rate_limit_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ip TEXT NOT NULL,
                endpoint TEXT NOT NULL,
                created_at INTEGER NOT NULL
            )
            """
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_rate_limit_lookup ON rate_limit_events (ip, endpoint, created_at)"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_rate_limit_created ON rate_limit_events (created_at)"
        )
        columns = {row["name"] for row in conn.execute("PRAGMA table_info(vaults)")}
        if "revision" not in columns:
            conn.execute("ALTER TABLE vaults ADD COLUMN revision INTEGER NOT NULL DEFAULT 1")
        session_columns = {row["name"] for row in conn.execute("PRAGMA table_info(sessions)")}
        if "last_seen_at" not in session_columns:
            conn.execute("ALTER TABLE sessions ADD COLUMN last_seen_at TIMESTAMP")
        if "os" not in session_columns:
            conn.execute("ALTER TABLE sessions ADD COLUMN os TEXT")
        if "language" not in session_columns:
            conn.execute("ALTER TABLE sessions ADD COLUMN language TEXT")
        if "country" not in session_columns:
            conn.execute("ALTER TABLE sessions ADD COLUMN country TEXT")
        if "ext_version" not in session_columns:
            conn.execute("ALTER TABLE sessions ADD COLUMN ext_version TEXT")
        if "browser" not in session_columns:
            conn.execute("ALTER TABLE sessions ADD COLUMN browser TEXT")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS activity_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id INTEGER REFERENCES sessions(id) ON DELETE CASCADE,
                action TEXT NOT NULL,
                endpoint TEXT NOT NULL,
                status INTEGER NOT NULL DEFAULT 200,
                created_at INTEGER NOT NULL
            )
            """
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_events (created_at)"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_activity_action_created ON activity_events (action, created_at)"
        )
        act_columns = {row["name"] for row in conn.execute("PRAGMA table_info(activity_events)")}
        if "latency_ms" not in act_columns:
            conn.execute("ALTER TABLE activity_events ADD COLUMN latency_ms REAL")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS system_metrics (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                cpu_pct REAL NOT NULL,
                ram_pct REAL NOT NULL,
                ram_used_mb REAL NOT NULL,
                disk_pct REAL NOT NULL,
                db_size_mb REAL NOT NULL,
                created_at INTEGER NOT NULL
            )
            """
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_system_metrics_created ON system_metrics (created_at)"
        )
        sys_columns = {row["name"] for row in conn.execute("PRAGMA table_info(system_metrics)")}
        if "net_rx_mb" not in sys_columns:
            conn.execute("ALTER TABLE system_metrics ADD COLUMN net_rx_mb REAL NOT NULL DEFAULT 0")
        if "net_tx_mb" not in sys_columns:
            conn.execute("ALTER TABLE system_metrics ADD COLUMN net_tx_mb REAL NOT NULL DEFAULT 0")
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
