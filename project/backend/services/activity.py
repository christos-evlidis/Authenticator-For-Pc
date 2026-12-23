from functools import lru_cache
import json
import logging
import time
from urllib.request import urlopen

from flask import g, has_request_context, request

from utils.db import get_connection


def _parse_os(ua):
    if not ua:
        return None
    u = ua.lower()
    if "windows" in u:
        return "Windows"
    if "cros" in u:
        return "ChromeOS"
    if "android" in u:
        return "Android"
    if "iphone" in u or "ipad" in u:
        return "iOS"
    if "mac os x" in u or "macintosh" in u:
        return "macOS"
    if "linux" in u:
        return "Linux"
    return "Other"


def _parse_browser(ua):
    if not ua:
        return None
    u = ua.lower()
    if "edg/" in u:
        return "Edge"
    if "opr/" in u or "opera" in u:
        return "Opera"
    if "brave" in u:
        return "Brave"
    if "vivaldi" in u:
        return "Vivaldi"
    if "firefox/" in u:
        return "Firefox"
    if "chrome/" in u:
        return "Chrome"
    if "safari/" in u:
        return "Safari"
    return "Other"


def _parse_language(header):
    if not header:
        return None
    primary = header.split(",")[0].split(";")[0].strip()
    if not primary:
        return None
    return primary[:16]


def _parse_ext_version(header):
    if not header:
        return None
    cleaned = header.strip()[:24]
    return cleaned or None


def _get_client_ip():
    if not has_request_context():
        return None
    xff = request.headers.get("X-Forwarded-For", "")
    if xff:
        return xff.split(",")[0].strip()
    return (request.headers.get("X-Real-IP") or request.remote_addr or "").strip() or None


@lru_cache(maxsize=4096)
def _lookup_country(ip):
    if not ip or ip.startswith(("127.", "10.", "192.168.", "::1")):
        return None
    try:
        with urlopen(f"http://ip-api.com/json/{ip}?fields=status,country", timeout=0.8) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            if data.get("status") == "success" and data.get("country"):
                return str(data["country"])[:64]
    except Exception:
        return None
    return None


def record_activity(auth_hash, action, endpoint, status=200):
    """Updates session metadata + last_seen_at and records an API/vault action event."""
    os_name = None
    browser = None
    language = None
    country = None
    ext_version = None
    latency_ms = None
    if has_request_context():
        ua = request.headers.get("User-Agent")
        os_name = _parse_os(ua)
        browser = _parse_browser(ua)
        language = _parse_language(request.headers.get("Accept-Language"))
        ext_version = _parse_ext_version(request.headers.get("X-Ext-Version"))
        country = _lookup_country(_get_client_ip())
        start_perf = getattr(g, "_req_start_perf", None)
        if start_perf is not None:
            latency_ms = round((time.perf_counter() - start_perf) * 1000.0, 2)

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
                    """
                    UPDATE sessions
                    SET last_seen_at = CURRENT_TIMESTAMP,
                        os = COALESCE(?, os),
                        browser = COALESCE(?, browser),
                        language = COALESCE(?, language),
                        country = COALESCE(?, country),
                        ext_version = COALESCE(?, ext_version)
                    WHERE id = ?
                    """,
                    (os_name, browser, language, country, ext_version, session_id),
                )
        conn.execute(
            """
            INSERT INTO activity_events (session_id, action, endpoint, status, latency_ms, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (session_id, action, endpoint, status, latency_ms, int(time.time())),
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
