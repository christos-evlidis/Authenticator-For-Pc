from utils.db import get_connection


def fetch_vault(auth_hash):
    conn = get_connection()
    row = conn.execute(
        """
        SELECT v.payload, v.updated_at, v.revision
        FROM vaults v
        INNER JOIN sessions s ON s.id = v.session_id
        WHERE s.auth_hash = ?
        """,
        (auth_hash,),
    ).fetchone()
    conn.close()
    if not row:
        return {"payload": None, "revision": 0}
    return {
        "payload": row["payload"],
        "updated_at": row["updated_at"],
        "revision": row["revision"],
    }

def store_vault(auth_hash, payload, expected_revision=None):
    conn = get_connection()
    conn.execute("BEGIN IMMEDIATE")
    row = conn.execute("SELECT id FROM sessions WHERE auth_hash = ?", (auth_hash,)).fetchone()
    if not row:
        conn.close()
        return None
    session_id = row["id"]
    current = conn.execute(
        "SELECT revision FROM vaults WHERE session_id = ?", (session_id,)
    ).fetchone()
    current_revision = current["revision"] if current else 0
    if expected_revision is not None and expected_revision != current_revision:
        conn.rollback()
        conn.close()
        return {"conflict": True, "revision": current_revision}
    next_revision = current_revision + 1
    if current:
        conn.execute(
            """
            UPDATE vaults
            SET payload = ?, revision = ?, updated_at = CURRENT_TIMESTAMP
            WHERE session_id = ? AND revision = ?
            """,
            (payload, next_revision, session_id, current_revision),
        )
    else:
        conn.execute(
            """
            INSERT INTO vaults (session_id, payload, revision, updated_at)
            VALUES (?, ?, ?, CURRENT_TIMESTAMP)
            """,
            (session_id, payload, next_revision),
        )
    updated = conn.execute(
        "SELECT updated_at, revision FROM vaults WHERE session_id = ?",
        (session_id,),
    ).fetchone()
    conn.commit()
    conn.close()
    return {"updated_at": updated["updated_at"], "revision": updated["revision"]}

