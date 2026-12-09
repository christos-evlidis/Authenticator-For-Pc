import logging
import time
from ipaddress import ip_address

from flask import request
from config import RATE_LIMIT_AMOUNT, RATE_LIMIT_WINDOW, TRUSTED_PROXY_IPS
from utils.db import get_connection
from utils.responses import fail


def client_ip():
    peer = request.remote_addr or "unknown"
    try:
        trusted = {ip_address(value) for value in TRUSTED_PROXY_IPS}
        address = ip_address(peer)
        if address not in trusted:
            return str(address)
        # Walk from the actual connection towards the client. Ignore spoofable
        # left-hand entries once we reach the first untrusted address.
        for value in reversed(request.headers.get("X-Forwarded-For", "").split(",")):
            if address not in trusted:
                break
            address = ip_address(value.strip())
        return str(address)
    except ValueError:
        return peer


def register_limits(app):
    @app.before_request
    def enforce_rate_limit():
        if request.method == "OPTIONS":
            return None
        if not request.path.startswith("/v1/"):
            return None
        ip = client_ip()
        endpoint = f"{request.method}:{request.url_rule.rule}" if request.url_rule else "404"
        now = int(time.time())
        window_start = now - RATE_LIMIT_WINDOW
        conn = None
        try:
            conn = get_connection()
            conn.execute("BEGIN IMMEDIATE")
            conn.execute("DELETE FROM rate_limit_events WHERE created_at < ?", (window_start,))
            row = conn.execute(
                "SELECT COUNT(*), MIN(created_at) FROM rate_limit_events WHERE ip = ? AND endpoint = ? AND created_at >= ?",
                (ip, endpoint, window_start),
            ).fetchone()
            count = row[0]
            oldest = row[1]
            if count >= RATE_LIMIT_AMOUNT:
                conn.commit()
                retry_after = max(1, (oldest + RATE_LIMIT_WINDOW) - now) if oldest else RATE_LIMIT_WINDOW
                response, status = fail("RATE_LIMITED", "Too many requests. Try again later.", 429)
                response.headers["Retry-After"] = str(retry_after)
                return response, status
            conn.execute(
                "INSERT INTO rate_limit_events (ip, endpoint, created_at) VALUES (?, ?, ?)",
                (ip, endpoint, now),
            )
            conn.commit()
            return None
        except Exception:
            if conn is not None:
                try:
                    conn.rollback()
                except Exception:
                    pass
            logging.exception("[enforce_rate_limit] Error:")
            return fail("INTERNAL_ERROR", "Internal server error", 500)
        finally:
            if conn is not None:
                conn.close()
