import logging
from pathlib import Path

from flask import redirect, request, send_from_directory

from config import DASHBOARD_PASSWORD, DASHBOARD_SESSION_TTL
from domains.dashboard.actions import (
    create_dashboard_token,
    get_overview_stats,
    get_traffic_stats,
    verify_dashboard_credentials,
    verify_dashboard_token,
)
from utils.responses import fail, ok

DASHBOARD_COOKIE = "dashboard_session"
DASHBOARD_DIR = Path(__file__).resolve().parents[3] / "dashboard"


def _is_authenticated():
    return verify_dashboard_token(request.cookies.get(DASHBOARD_COOKIE))


def _serve_index():
    return send_from_directory(DASHBOARD_DIR / "html", "index.html")


def register_dashboard(app):
    @app.route("/dashboard/assets/<path:filename>", methods=["GET"])
    def dashboard_assets(filename):
        return send_from_directory(DASHBOARD_DIR, filename)

    @app.route("/login", methods=["GET"])
    def dashboard_login_page():
        if _is_authenticated():
            return redirect("/dashboard", code=302)
        return _serve_index()

    @app.route("/dashboard", methods=["GET"])
    @app.route("/dashboard/<path:subpath>", methods=["GET"])
    def dashboard_page(subpath=None):
        if subpath and subpath.startswith(("api/", "assets/")):
            return fail("NOT_FOUND", "Not found.", 404)
        if not _is_authenticated():
            return redirect("/login", code=302)
        return _serve_index()

    @app.route("/dashboard/api/session", methods=["GET"])
    def dashboard_session():
        return ok({"authenticated": _is_authenticated()})

    @app.route("/dashboard/api/login", methods=["POST"])
    def dashboard_login_api():
        try:
            if not DASHBOARD_PASSWORD:
                return fail("DASHBOARD_UNCONFIGURED", "Dashboard password is not configured.", 503)
            body = request.get_json(silent=True) or {}
            email = body.get("email", "")
            password = body.get("password", "")
            if not verify_dashboard_credentials(email, password):
                return fail("INVALID_CREDENTIALS", "Invalid email or password.", 401)
            token = create_dashboard_token()
            response, status = ok({"authenticated": True})
            response.set_cookie(
                DASHBOARD_COOKIE,
                token,
                max_age=DASHBOARD_SESSION_TTL,
                httponly=True,
                samesite="Strict",
                secure=request.is_secure,
                path="/",
            )
            return response, status
        except Exception:
            logging.exception("[dashboard_login_api] Error:")
            return fail("INTERNAL_ERROR", "Internal server error", 500)

    @app.route("/dashboard/api/logout", methods=["POST"])
    def dashboard_logout_api():
        response, status = ok({"authenticated": False})
        response.delete_cookie(DASHBOARD_COOKIE, path="/")
        return response, status

    @app.route("/dashboard/api/overview", methods=["GET"])
    def dashboard_overview_api():
        try:
            if not _is_authenticated():
                return fail("UNAUTHORIZED", "Authentication required.", 401)
            return ok(get_overview_stats(request.args.get("range", "30d")))
        except Exception:
            logging.exception("[dashboard_overview_api] Error:")
            return fail("INTERNAL_ERROR", "Internal server error", 500)

    @app.route("/dashboard/api/traffic", methods=["GET"])
    def dashboard_traffic_api():
        try:
            if not _is_authenticated():
                return fail("UNAUTHORIZED", "Authentication required.", 401)
            return ok(get_traffic_stats(request.args.get("range", "30d")))
        except Exception:
            logging.exception("[dashboard_traffic_api] Error:")
            return fail("INTERNAL_ERROR", "Internal server error", 500)

    @app.route("/", methods=["GET"])
    @app.route("/<path:unknown_path>", methods=["GET"])
    def dashboard_fallback(unknown_path=None):
        if unknown_path and unknown_path.startswith("v1/"):
            return fail("NOT_FOUND", "Not found.", 404)
        if _is_authenticated():
            return redirect("/dashboard", code=302)
        return redirect("/login", code=302)
