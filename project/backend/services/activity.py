import logging
import time

from utils.db import get_connection


def record_activity(auth_hash, action, endpoint, status=200):
    """Updates session last_seen_at and records an API/vault action event."""
    conn = None
    try:
        conn = get_connection()
        session_id = None
        if auth_hash:
            row = conn.execute(
                "SELECT id FROM sessions WHERE auth_hash = ?",
                (auth_hash,),
            ).fetchone()
            if row:
                session_id = row["id"]
                conn.execute(
                    "UPDATE sessions SET last_seen_at = CURRENT_TIMESTAMP WHERE id = ?",
                    (session_id,),
                )
        conn.execute(
            """
            INSERT INTO activity_events (session_id, action, endpoint, status, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (session_id, action, endpoint, status, int(time.time())),
        )
        conn.commit()
    except Exception:
        if conn is not None:
            try:
                conn.rollback()
            except Exception:
                pass
        logging.exception("[record_activity] Error:")
    finally:
        if conn is not None:
            conn.close()
