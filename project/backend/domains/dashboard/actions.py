from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import time

from config import (
    DASHBOARD_EMAIL,
    DASHBOARD_PASSWORD,
    DASHBOARD_SECRET,
    DASHBOARD_SESSION_TTL,
)
from utils.db import get_connection

VALID_RANGES = frozenset({"1d", "7d", "30d", "365d", "all"})
MIN_DATA_START_DT = datetime(2026, 6, 6, tzinfo=timezone.utc)


def verify_dashboard_credentials(email, password):
    if not DASHBOARD_PASSWORD or not isinstance(password, str) or not isinstance(email, str):
        return False
    email_ok = True
    if DASHBOARD_EMAIL:
        email_ok = hmac.compare_digest(email.strip().lower().encode("utf-8"), DASHBOARD_EMAIL.encode("utf-8"))
    password_ok = hmac.compare_digest(password.encode("utf-8"), DASHBOARD_PASSWORD.encode("utf-8"))
    return email_ok and password_ok


def create_dashboard_token():
    expires_at = int(time.time()) + DASHBOARD_SESSION_TTL
    payload = str(expires_at)
    sig = hmac.new(DASHBOARD_SECRET.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{payload}.{sig}"


def verify_dashboard_token(token):
    if not token or not isinstance(token, str) or "." not in token:
        return False
    payload, sig = token.split(".", 1)
    if not payload.isdigit():
        return False
    if int(payload) < int(time.time()):
        return False
    expected = hmac.new(DASHBOARD_SECRET.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return hmac.compare_digest(sig, expected)


def _normalize_range(raw):
    value = (raw or "30d").strip().lower()
    return value if value in VALID_RANGES else "30d"


def _build_buckets(range_key, earliest_ts=None):
    """Returns (buckets, start_ts, prev_start_ts) where each bucket is (start, end, label)."""
    now_dt = datetime.now(timezone.utc)
    now_ts = int(now_dt.timestamp())

    if range_key == "1d":
        end_dt = now_dt.replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)
        start_dt = end_dt - timedelta(hours=24)
        buckets = []
        for i in range(24):
            b0 = start_dt + timedelta(hours=i)
            b1 = b0 + timedelta(hours=1)
            buckets.append((int(b0.timestamp()), int(b1.timestamp()), b0.strftime("%H:00")))
        span = 24 * 3600
        return buckets, int(start_dt.timestamp()), int(start_dt.timestamp()) - span

    if range_key in ("7d", "30d", "365d"):
        days = 7 if range_key == "7d" else (30 if range_key == "30d" else 365)
        end_dt = now_dt.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=1)
        start_dt = max(MIN_DATA_START_DT, end_dt - timedelta(days=days))
        total_days = max(1, (end_dt - start_dt).days)
        buckets = []
        fmt = "%b %d, %Y" if total_days > 30 else "%b %d"
        for i in range(total_days):
            b0 = start_dt + timedelta(days=i)
            b1 = b0 + timedelta(days=1)
            buckets.append((int(b0.timestamp()), int(b1.timestamp()), b0.strftime(fmt)))
        span = total_days * 86400
        return buckets, int(start_dt.timestamp()), int(start_dt.timestamp()) - span

    # "all": exact 1-day buckets from June 6, 2026 (or earliest_ts if later) to today
    end_dt = now_dt.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=1)
    start_dt = MIN_DATA_START_DT
    if earliest_ts:
        earliest_dt = datetime.fromtimestamp(earliest_ts, timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
        if earliest_dt > start_dt and earliest_dt < end_dt - timedelta(days=1):
            start_dt = earliest_dt
    total_days = max(1, (end_dt - start_dt).days)
    buckets = []
    for i in range(total_days):
        b0 = start_dt + timedelta(days=i)
        b1 = b0 + timedelta(days=1)
        buckets.append((int(b0.timestamp()), int(b1.timestamp()), b0.strftime("%b %d, %Y")))
    return buckets, int(start_dt.timestamp()), 0


def _pct_delta(current, previous):
    if previous <= 0:
        return 100.0 if current > 0 else 0.0
    return round(((current - previous) / previous) * 100.0, 2)


def _bucket_index(ts, buckets):
    for idx, (b0, b1, _) in enumerate(buckets):
        if b0 <= ts < b1:
            return idx
    return -1


def get_overview_stats(range_key="30d"):
    rk = _normalize_range(range_key)
    conn = get_connection()
    try:
        earliest_row = conn.execute("SELECT MIN(CAST(strftime('%s', created_at) AS INTEGER)) FROM sessions").fetchone()
        earliest_ts = earliest_row[0] if earliest_row and earliest_row[0] else None
        buckets, start_ts, prev_start_ts = _build_buckets(rk, earliest_ts)
        n = len(buckets)
        labels = [b[2] for b in buckets]

        # 1. Sessions over time (cumulative total at each bucket + new in period vs previous)
        base_sessions = conn.execute(
            "SELECT COUNT(*) FROM sessions WHERE CAST(strftime('%s', created_at) AS INTEGER) < ?",
            (start_ts,),
        ).fetchone()[0]
        session_rows = conn.execute(
            "SELECT CAST(strftime('%s', created_at) AS INTEGER) AS ts FROM sessions WHERE CAST(strftime('%s', created_at) AS INTEGER) >= ?",
            (start_ts,),
        ).fetchall()
        new_per_bucket = [0] * n
        for row in session_rows:
            idx = _bucket_index(row["ts"], buckets)
            if idx >= 0:
                new_per_bucket[idx] += 1
        cumulative_sessions = []
        running = base_sessions
        for c in new_per_bucket:
            running += c
            cumulative_sessions.append(running)
        prev_new_sessions = (
            conn.execute(
                "SELECT COUNT(*) FROM sessions WHERE CAST(strftime('%s', created_at) AS INTEGER) >= ? AND CAST(strftime('%s', created_at) AS INTEGER) < ?",
                (prev_start_ts, start_ts),
            ).fetchone()[0]
            if prev_start_ts > 0
            else 0
        )

        # 2. Cumulative vaults by encryption version over time (stacked bar)
        base_vault_rows = conn.execute(
            """
            SELECT CASE
                     WHEN payload LIKE 'v2:%' THEN 'v2'
                     WHEN payload LIKE 'U2FsdGVkX1%' THEN 'legacy'
                     ELSE 'other'
                   END AS kind,
                   COUNT(*) AS cnt
            FROM vaults
            WHERE CAST(strftime('%s', updated_at) AS INTEGER) < ?
            GROUP BY kind
            """,
            (start_ts,),
        ).fetchall()
        base_counts = {"v2": 0, "legacy": 0, "other": 0}
        for row in base_vault_rows:
            base_counts[row["kind"]] = row["cnt"]

        vault_rows = conn.execute(
            """
            SELECT CAST(strftime('%s', updated_at) AS INTEGER) AS ts,
                   CASE
                     WHEN payload LIKE 'v2:%' THEN 'v2'
                     WHEN payload LIKE 'U2FsdGVkX1%' THEN 'legacy'
                     ELSE 'other'
                   END AS kind
            FROM vaults
            WHERE CAST(strftime('%s', updated_at) AS INTEGER) >= ?
            """,
            (start_ts,),
        ).fetchall()
        v2_delta = [0] * n
        legacy_delta = [0] * n
        other_delta = [0] * n
        for row in vault_rows:
            idx = _bucket_index(row["ts"], buckets)
            if idx < 0:
                continue
            if row["kind"] == "v2":
                v2_delta[idx] += 1
            elif row["kind"] == "legacy":
                legacy_delta[idx] += 1
            else:
                other_delta[idx] += 1

        v2_bars, legacy_bars, other_bars = [], [], []
        rv2, rleg, roth = base_counts["v2"], base_counts["legacy"], base_counts["other"]
        for i in range(n):
            rv2 += v2_delta[i]
            rleg += legacy_delta[i]
            roth += other_delta[i]
            v2_bars.append(rv2)
            legacy_bars.append(rleg)
            other_bars.append(roth)

        # 3. Active users over time (unique sessions active in each bucket, tracked via activity_events only)
        active_sets = [set() for _ in range(n)]
        act_rows = conn.execute(
            "SELECT session_id, created_at FROM activity_events WHERE session_id IS NOT NULL AND created_at >= ?",
            (start_ts,),
        ).fetchall()
        for row in act_rows:
            idx = _bucket_index(row["created_at"], buckets)
            if idx >= 0:
                active_sets[idx].add(row["session_id"])
        active_series = [len(s) for s in active_sets]
        active_total_period = len(set().union(*active_sets)) if active_sets else 0

        prev_active = (
            conn.execute(
                "SELECT COUNT(DISTINCT session_id) FROM activity_events WHERE session_id IS NOT NULL AND created_at >= ? AND created_at < ?",
                (prev_start_ts, start_ts),
            ).fetchone()[0]
            if prev_start_ts > 0
            else 0
        )

        # Totals for migration legend
        total_v2 = conn.execute("SELECT COUNT(*) FROM vaults WHERE payload LIKE 'v2:%'").fetchone()[0]
        total_legacy = conn.execute("SELECT COUNT(*) FROM vaults WHERE payload LIKE 'U2FsdGVkX1%'").fetchone()[0]
        total_vaults = conn.execute("SELECT COUNT(*) FROM vaults").fetchone()[0]
        total_other = max(0, total_vaults - total_v2 - total_legacy)
    finally:
        conn.close()

    return {
        "range": rk,
        "labels": labels,
        "sessions": {
            "total": running,
            "delta": _pct_delta(sum(new_per_bucket), prev_new_sessions),
            "values": cumulative_sessions,
        },
        "active": {
            "total": active_total_period,
            "delta": _pct_delta(active_total_period, prev_active),
            "values": active_series,
        },
        "vaults": {
            "totals": {"v2": total_v2, "legacy": total_legacy, "other": total_other},
            "series": [
                {"name": "v2 AES-GCM", "color": "#4f8ff7", "values": v2_bars},
                {"name": "Legacy CryptoJS", "color": "#a8c7fa", "values": legacy_bars},
                {"name": "Other", "color": "#6b7280", "values": other_bars},
            ],
        },
    }


def get_traffic_stats(range_key="30d"):
    rk = _normalize_range(range_key)
    conn = get_connection()
    try:
        earliest_row = conn.execute("SELECT MIN(created_at) FROM activity_events").fetchone()
        earliest_ts = earliest_row[0] if earliest_row and earliest_row[0] else None
        buckets, start_ts, prev_start_ts = _build_buckets(rk, earliest_ts)
        n = len(buckets)
        labels = [b[2] for b in buckets]

        rows = conn.execute(
            "SELECT action, created_at FROM activity_events WHERE created_at >= ?",
            (start_ts,),
        ).fetchall()
        rl_rows = conn.execute(
            "SELECT endpoint, created_at FROM rate_limit_events WHERE created_at >= ?",
            (start_ts,),
        ).fetchall()

        req_per_bucket = [0] * n
        action_buckets = {
            "vault_fetch": [0] * n,
            "vault_write": [0] * n,
            "session": [0] * n,
        }

        if rows:
            for row in rows:
                idx = _bucket_index(row["created_at"], buckets)
                if idx < 0:
                    continue
                req_per_bucket[idx] += 1
                act = row["action"]
                if act == "vault_fetch":
                    action_buckets["vault_fetch"][idx] += 1
                elif act.startswith("vault_"):
                    action_buckets["vault_write"][idx] += 1
                else:
                    action_buckets["session"][idx] += 1
        else:
            for row in rl_rows:
                idx = _bucket_index(row["created_at"], buckets)
                if idx >= 0:
                    req_per_bucket[idx] += 1

        total_requests = sum(req_per_bucket)
        prev_requests = (
            conn.execute(
                "SELECT COUNT(*) FROM activity_events WHERE created_at >= ? AND created_at < ?",
                (prev_start_ts, start_ts),
            ).fetchone()[0]
            if prev_start_ts > 0
            else 0
        )
    finally:
        conn.close()

    return {
        "range": rk,
        "labels": labels,
        "requests": {
            "total": total_requests,
            "delta": _pct_delta(total_requests, prev_requests),
            "values": req_per_bucket,
        },
        "actions": {
            "series": [
                {"name": "Vault Reads", "color": "#4f8ff7", "values": action_buckets["vault_fetch"]},
                {"name": "Vault Writes", "color": "#81c995", "values": action_buckets["vault_write"]},
                {"name": "Auth / Sessions", "color": "#a8c7fa", "values": action_buckets["session"]},
            ],
        },
    }
