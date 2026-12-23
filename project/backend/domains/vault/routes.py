import logging
import re

from flask import request
from domains.vault.actions import fetch_vault, store_vault
from services.activity import record_activity
from utils.auth import verify_auth_key
from utils.responses import fail, ok
from utils.vault import vault_payload_check

ALLOWED_VAULT_ACTIONS = frozenset({"add", "update", "delete", "increment", "upsert", "migrate", "batch"})


def register_vault(app):
    @app.route("/v1/vault", methods=["GET"])
    def vault_fetch():
        try:
            auth_hash, error = verify_auth_key()
            if error:
                code, message, status = error
                return fail(code, message, status)
            data = fetch_vault(auth_hash)
            if data is None:
                return fail("AUTH_KEY_INVALID", "Auth key is invalid or not found.", 401)
            record_activity(auth_hash, "vault_fetch", "GET:/v1/vault", 200)
            return ok(data)
        except Exception:
            logging.exception("[vault_fetch] Error:")
            return fail("INTERNAL_ERROR", "Internal server error", 500)

    @app.route("/v1/vault", methods=["PUT"])
    def vault_store():
        try:
            auth_hash, error = verify_auth_key()
            if error:
                code, message, status = error
                return fail(code, message, status)
            body = request.get_json(silent=True)
            if not isinstance(body, dict):
                return fail("PAYLOAD_INVALID", "Vault payload is invalid.", 400)
            payload = body.get("payload")
            if not vault_payload_check(payload):
                return fail("PAYLOAD_INVALID", "Vault payload is invalid.", 400)
            raw_match = request.headers.get("If-Match")
            if raw_match is None:
                return fail("REVISION_REQUIRED", "If-Match vault revision is required.", 428)
            normalized_match = raw_match.strip()
            if normalized_match.startswith(("W/", "w/")):
                normalized_match = normalized_match[2:].strip()
            if len(normalized_match) >= 2 and normalized_match[0] == '"' and normalized_match[-1] == '"':
                normalized_match = normalized_match[1:-1].strip()
            if not re.fullmatch(r"\d+", normalized_match):
                return fail("REVISION_INVALID", "Vault revision is invalid.", 400)
            expected_revision = int(normalized_match)
            data = store_vault(auth_hash, payload, expected_revision)
            if not data:
                return fail("AUTH_KEY_INVALID", "Auth key is invalid or not found.", 401)
            if data.get("conflict"):
                return fail(
                    "VAULT_CONFLICT",
                    "Vault changed on another client. Fetch it and retry.",
                    409,
                )
            raw_action = (request.headers.get("X-Vault-Action") or "").strip().lower()
            action_name = f"vault_{raw_action}" if raw_action in ALLOWED_VAULT_ACTIONS else "vault_update"
            record_activity(auth_hash, action_name, "PUT:/v1/vault", 200)
            return ok(data)
        except Exception:
            logging.exception("[vault_store] Error:")
            return fail("INTERNAL_ERROR", "Internal server error", 500)

