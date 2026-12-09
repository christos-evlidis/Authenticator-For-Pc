import sqlite3

from utils.auth import create_legacy_auth_key, hash_auth_key
from utils.db import get_connection


def create_session(auth_token):
    conn = get_connection()
    try:
        auth_hash = hash_auth_key(auth_token)
        conn.execute("INSERT INTO sessions (auth_hash) VALUES (?)", (auth_hash,))
        conn.commit()
        return True
    except sqlite3.IntegrityError:
        conn.rollback()
        return False
    finally:
        conn.close()


def create_legacy_session():
    conn = get_connection()
    try:
        auth_key = create_legacy_auth_key()
        auth_hash = hash_auth_key(auth_key)
        conn.execute("INSERT INTO sessions (auth_hash) VALUES (?)", (auth_hash,))
        conn.commit()
        return auth_key
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def verify_session(auth_hash):
    conn = get_connection()
    try:
        row = conn.execute("SELECT 1 FROM sessions WHERE auth_hash = ?", (auth_hash,)).fetchone()
        return row is not None
    finally:
        conn.close()

def delete_session(auth_hash):
    conn = get_connection()
    try:
        cursor = conn.execute("DELETE FROM sessions WHERE auth_hash = ?", (auth_hash,))
        conn.commit()
        return cursor.rowcount > 0
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def upgrade_session(legacy_hash, new_hash):
    conn = get_connection()
    try:
        conn.execute("BEGIN IMMEDIATE")
        cursor = conn.execute(
            "UPDATE sessions SET auth_hash = ? WHERE auth_hash = ?",
            (new_hash, legacy_hash),
        )
        conn.commit()
        return cursor.rowcount > 0
    except sqlite3.IntegrityError:
        conn.rollback()
        return False
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
