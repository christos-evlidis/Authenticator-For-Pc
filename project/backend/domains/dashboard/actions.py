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
SERIES_COLORS = ("#1d4ed8", "#2563eb", "#4f8ff7", "#60a5fa", "#93c5fd", "#bfdbfe", "#dbeafe")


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
        start_dt = end_dt - timedelta(days=days)
        total_days = max(1, (end_dt - start_dt).days)
        buckets = []
        fmt = "%b %d, %Y" if total_days > 30 else "%b %d"
        for i in range(total_days):
            b0 = start_dt + timedelta(days=i)
            b1 = b0 + timedelta(days=1)
            buckets.append((int(b0.timestamp()), int(b1.timestamp()), b0.strftime(fmt)))
        span = total_days * 86400
        return buckets, int(start_dt.timestamp()), int(start_dt.timestamp()) - span

    # "all": exact 1-day buckets from earliest recorded timestamp to today
    end_dt = now_dt.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=1)
    if earliest_ts:
        start_dt = datetime.fromtimestamp(earliest_ts, timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
        if start_dt >= end_dt:
            start_dt = end_dt - timedelta(days=30)
    else:
        start_dt = end_dt - timedelta(days=30)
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

        # 4. Breakdown by Country, Language, OS, Extension Version
        def _group_sessions(col, limit=8):
            rows = conn.execute(
                f"SELECT COALESCE(NULLIF({col}, ''), 'Unknown') AS k, COUNT(*) AS cnt "
                f"FROM sessions WHERE {col} IS NOT NULL AND {col} != '' GROUP BY k ORDER BY cnt DESC"
            ).fetchall()
            items = [{"label": r["k"], "value": r["cnt"]} for r in rows]
            if len(items) > limit:
                other_sum = sum(x["value"] for x in items[limit - 1:])
                items = items[:limit - 1] + [{"label": "Other", "value": other_sum}]
            return items

        by_country = _group_sessions("country")
        by_language = _group_sessions("language")
        by_os = _group_sessions("os")
        by_browser = _group_sessions("browser")
        by_ext_version = _group_sessions("ext_version")

        # 5. Vault Size Distribution (KB buckets for Pie Chart)
        size_rows = conn.execute("SELECT LENGTH(payload) AS sz FROM vaults").fetchall()
        size_bins = [
            ("< 1 KB", SERIES_COLORS[0], 0),
            ("1–5 KB", SERIES_COLORS[1], 0),
            ("5–20 KB", SERIES_COLORS[2], 0),
            ("20–50 KB", SERIES_COLORS[3], 0),
            ("50+ KB", SERIES_COLORS[4], 0),
        ]
        counts = [0, 0, 0, 0, 0]
        for r in size_rows:
            kb = (r["sz"] or 0) / 1024.0
            if kb < 1:
                counts[0] += 1
            elif kb < 5:
                counts[1] += 1
            elif kb < 20:
                counts[2] += 1
            elif kb < 50:
                counts[3] += 1
            else:
                counts[4] += 1
        vault_size_dist = [
            {"label": size_bins[i][0], "color": size_bins[i][1], "value": counts[i]}
            for i in range(len(size_bins))
            if counts[i] > 0
        ]

        # 6. Average Vault Size Over Time (KB per bucket)
        vsize_rows = conn.execute(
            "SELECT CAST(strftime('%s', updated_at) AS INTEGER) AS ts, LENGTH(payload) AS sz "
            "FROM vaults WHERE CAST(strftime('%s', updated_at) AS INTEGER) >= ?",
            (start_ts,),
        ).fetchall()
        vsize_sums = [0.0] * n
        vsize_cnts = [0] * n
        for r in vsize_rows:
            idx = _bucket_index(r["ts"], buckets)
            if idx >= 0:
                vsize_sums[idx] += (r["sz"] or 0) / 1024.0
                vsize_cnts[idx] += 1
        avg_vault_size = [
            round(vsize_sums[i] / vsize_cnts[i], 2) if vsize_cnts[i] > 0 else 0
            for i in range(n)
        ]

        # 7. Vault Actions, Traffic by Hour of Day, Errors (4xx/5xx), API Latency
        ev_rows = conn.execute(
            "SELECT action, status, latency_ms, created_at FROM activity_events WHERE created_at >= ?",
            (start_ts,),
        ).fetchall()
        va_keys = [
            ("vault_add", "Add", SERIES_COLORS[0]),
            ("vault_edit", "Edit", SERIES_COLORS[1]),
            ("vault_delete", "Delete", SERIES_COLORS[2]),
            ("vault_reorder", "Reorder", SERIES_COLORS[3]),
            ("vault_hotp_counter", "HOTP", SERIES_COLORS[4]),
            ("vault_migrate", "Migrate", SERIES_COLORS[5]),
            ("vault_write", "Write", SERIES_COLORS[6]),
        ]
        va_map = {k: [0] * n for k, _, _ in va_keys}
        err_4xx = [0] * n
        err_5xx = [0] * n
        lat_sums = [0.0] * n
        lat_cnts = [0] * n

        for r in ev_rows:
            ts = r["created_at"]
            idx = _bucket_index(ts, buckets)
            if idx >= 0:
                act = r["action"] or ""
                if act in va_map:
                    va_map[act][idx] += 1
                st = r["status"] or 200
                if 400 <= st < 500:
                    err_4xx[idx] += 1
                elif st >= 500:
                    err_5xx[idx] += 1
                if r["latency_ms"] is not None:
                    lat_sums[idx] += float(r["latency_ms"])
                    lat_cnts[idx] += 1

        latency_values = [
            round(lat_sums[i] / lat_cnts[i], 1) if lat_cnts[i] > 0 else 0
            for i in range(n)
        ]
        vault_actions_series = [
            {"name": label, "color": color, "values": va_map[k]}
            for k, label, color in va_keys
        ]

        # 8. System Metrics (CPU %, RAM %, Disk %, DB Size MB, Network RX/TX MB)
        sys_rows = conn.execute(
            "SELECT cpu_pct, ram_pct, disk_pct, db_size_mb, net_rx_mb, net_tx_mb, created_at FROM system_metrics WHERE created_at >= ?",
            (start_ts,),
        ).fetchall()
        cpu_s, ram_s, disk_s, db_s, sys_c = [0.0] * n, [0.0] * n, [0.0] * n, [0.0] * n, [0] * n
        net_rx_s, net_tx_s = [0.0] * n, [0.0] * n
        for r in sys_rows:
            idx = _bucket_index(r["created_at"], buckets)
            if idx >= 0:
                cpu_s[idx] += float(r["cpu_pct"] or 0)
                ram_s[idx] += float(r["ram_pct"] or 0)
                disk_s[idx] += float(r["disk_pct"] or 0)
                db_s[idx] += float(r["db_size_mb"] or 0)
                net_rx_s[idx] += float(r["net_rx_mb"] or 0)
                net_tx_s[idx] += float(r["net_tx_mb"] or 0)
                sys_c[idx] += 1
        cpu_values = [round(cpu_s[i] / sys_c[i], 1) if sys_c[i] > 0 else 0 for i in range(n)]
        ram_values = [round(ram_s[i] / sys_c[i], 1) if sys_c[i] > 0 else 0 for i in range(n)]
        disk_values = [round(disk_s[i] / sys_c[i], 1) if sys_c[i] > 0 else 0 for i in range(n)]
        db_values = [round(db_s[i] / sys_c[i], 2) if sys_c[i] > 0 else 0 for i in range(n)]
        net_rx_values = [round(net_rx_s[i], 2) for i in range(n)]
        net_tx_values = [round(net_tx_s[i], 2) for i in range(n)]
        # 9. API Requests Calendar & Actions Breakdown (available as Overview widgets too)
        cal_cutoff = int((datetime.now(timezone.utc) - timedelta(days=365)).timestamp())
        req_cal_rows = conn.execute(
            "SELECT DATE(created_at, 'unixepoch') AS d, COUNT(*) AS cnt FROM activity_events WHERE created_at >= ? GROUP BY d ORDER BY d",
            (cal_cutoff,),
        ).fetchall()
        api_requests_calendar = [{"date": r["d"], "count": r["cnt"]} for r in req_cal_rows if r["d"]]
        ab_read = [0] * n
        ab_write = [0] * n
        ab_auth = [0] * n
        for r in ev_rows:
            idx = _bucket_index(r["created_at"], buckets)
            if idx < 0:
                continue
            act = r["action"] or ""
            if act == "vault_fetch":
                ab_read[idx] += 1
            elif act.startswith("vault_"):
                ab_write[idx] += 1
            else:
                ab_auth[idx] += 1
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
        "new_users": {
            "total": sum(new_per_bucket),
            "values": new_per_bucket,
        },
        "active": {
            "total": active_total_period,
            "delta": _pct_delta(active_total_period, prev_active),
            "values": active_series,
        },
        "vaults": {
            "totals": {"v2": total_v2, "legacy": total_legacy, "other": total_other},
            "series": [
                {"name": "v2 AES-GCM", "color": SERIES_COLORS[0], "values": v2_bars},
                {"name": "Legacy CryptoJS", "color": SERIES_COLORS[1], "values": legacy_bars},
                {"name": "Other", "color": SERIES_COLORS[2], "values": other_bars},
            ],
        },
        "by_country": by_country,
        "by_language": by_language,
        "by_os": by_os,
        "by_browser": by_browser,
        "by_ext_version": by_ext_version,
        "vault_size_dist": vault_size_dist,
        "avg_vault_size": {"values": avg_vault_size},
        "vault_actions": {"series": vault_actions_series},
        "errors": {
            "series": [
                {"name": "4xx Client", "color": SERIES_COLORS[0], "values": err_4xx},
                {"name": "5xx Server", "color": SERIES_COLORS[1], "values": err_5xx},
            ],
        },
        "latency": {"values": latency_values},
        "cpu": {"values": cpu_values},
        "ram": {"values": ram_values},
        "disk_db": {
            "series": [
                {"name": "Disk %", "color": SERIES_COLORS[0], "values": disk_values},
                {"name": "DB (MB)", "color": SERIES_COLORS[1], "values": db_values},
            ],
        },
        "network": {
            "series": [
                {"name": "RX (MB)", "color": SERIES_COLORS[0], "values": net_rx_values},
                {"name": "TX (MB)", "color": SERIES_COLORS[1], "values": net_tx_values},
            ],
        },
        "api_requests": {
            "total": len(ev_rows),
            "calendar": api_requests_calendar,
        },
        "actions_breakdown": {
            "series": [
                {"name": "Vault Reads", "color": SERIES_COLORS[0], "values": ab_read},
                {"name": "Vault Writes", "color": SERIES_COLORS[1], "values": ab_write},
                {"name": "Auth / Sessions", "color": SERIES_COLORS[2], "values": ab_auth},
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
        # GitHub-style Daily API Requests Calendar (last 365 days)
        cal_cutoff = int((datetime.now(timezone.utc) - timedelta(days=365)).timestamp())
        req_cal_rows = conn.execute(
            "SELECT DATE(created_at, 'unixepoch') AS d, COUNT(*) AS cnt FROM activity_events WHERE created_at >= ? GROUP BY d ORDER BY d",
            (cal_cutoff,),
        ).fetchall()
        requests_calendar = [{"date": r["d"], "count": r["cnt"]} for r in req_cal_rows if r["d"]]
    finally:
        conn.close()

    return {
        "range": rk,
        "labels": labels,
        "requests": {
            "total": total_requests,
            "delta": _pct_delta(total_requests, prev_requests),
            "values": req_per_bucket,
            "calendar": requests_calendar,
        },
        "actions": {
            "series": [
                {"name": "Vault Reads", "color": "#4f8ff7", "values": action_buckets["vault_fetch"]},
                {"name": "Vault Writes", "color": "#81c995", "values": action_buckets["vault_write"]},
                {"name": "Auth / Sessions", "color": "#a8c7fa", "values": action_buckets["session"]},
            ],
        },
    }
