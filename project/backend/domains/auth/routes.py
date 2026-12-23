import logging

from flask import request
from domains.auth.actions import (
    create_legacy_session,
    create_session,
    delete_session,
    upgrade_session,
    verify_session,
)
from services.activity import record_activity
from utils.auth import hash_auth_key, is_valid_auth_token, verify_auth_key
from utils.responses import fail, ok


def register_auth(app):
    @app.route("/v1/auth/sessions", methods=["POST"])
    def session_create():
        try:
            body = request.get_json(silent=True) or {}
            auth_token = body.get("auth_token")
            if auth_token is None:
                # Temporary legacy fallback for extensions prior to client-side key derivation.
                auth_key = create_legacy_session()
                record_activity(hash_auth_key(auth_key), "session_create_legacy", "POST:/v1/auth/sessions", 201)
                return ok({"auth_key": auth_key}, 201)
            if not is_valid_auth_token(auth_token):
                return fail("AUTH_KEY_INVALID", "Auth token format is invalid.", 400)
            created = create_session(auth_token)
            if not created:
                return fail("AUTH_KEY_EXISTS", "Auth token is already registered.", 409)
            record_activity(hash_auth_key(auth_token), "session_create", "POST:/v1/auth/sessions", 201)
            return ok({"registered": True}, 201)
        except Exception:
            logging.exception("[session_create] Error:")
            return fail("INTERNAL_ERROR", "Internal server error", 500)

    @app.route("/v1/auth/sessions", methods=["GET"])
    def session_verify():
        try:
            auth_hash, error = verify_auth_key()
            if error:
                code, message, status = error
                return fail(code, message, status)
            if not verify_session(auth_hash):
                return fail("AUTH_KEY_INVALID", "Auth key is invalid or not found.", 401)
            record_activity(auth_hash, "session_verify", "GET:/v1/auth/sessions", 200)
            return ok({"valid": True})
        except Exception:
            logging.exception("[session_verify] Error:")
            return fail("INTERNAL_ERROR", "Internal server error", 500)

    @app.route("/v1/auth/sessions", methods=["DELETE"])
    def session_delete():
        try:
            auth_hash, error = verify_auth_key()
            if error:
                code, message, status = error
                return fail(code, message, status)
            if not delete_session(auth_hash):
                return fail("AUTH_KEY_INVALID", "Auth key is invalid or not found.", 401)
            record_activity(None, "session_delete", "DELETE:/v1/auth/sessions", 200)
            return ok()
        except Exception:
            logging.exception("[session_delete] Error:")
            return fail("INTERNAL_ERROR", "Internal server error", 500)

    @app.route("/v1/auth/sessions/upgrade", methods=["POST"])
    def session_upgrade():
        try:
            legacy_hash, error = verify_auth_key()
            if error:
                code, message, status = error
                return fail(code, message, status)
            body = request.get_json(silent=True) or {}
            auth_token = body.get("auth_token")
            if not is_valid_auth_token(auth_token):
                return fail("AUTH_KEY_INVALID", "Auth token format is invalid.", 400)
            new_hash = hash_auth_key(auth_token)
            if not upgrade_session(legacy_hash, new_hash):
                return fail("AUTH_KEY_INVALID", "Auth key is invalid or not found.", 401)
            record_activity(new_hash, "session_upgrade", "POST:/v1/auth/sessions/upgrade", 200)
            return ok({"upgraded": True})
        except Exception:
            logging.exception("[session_upgrade] Error:")
            return fail("INTERNAL_ERROR", "Internal server error", 500)
