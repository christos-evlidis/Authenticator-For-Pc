import hashlib
import re
import secrets

from flask import request

AUTH_TOKEN_RE = re.compile(r"^[0-9a-f]{64}$")


def create_legacy_auth_key():
    return "".join(secrets.choice("0123456789") for _ in range(24))


def is_valid_auth_token(token):
    return isinstance(token, str) and bool(AUTH_TOKEN_RE.match(token))


def is_legacy_auth_key(key):
    return isinstance(key, str) and len(key) == 24 and key.isdigit()


def hash_auth_key(key):
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


def verify_auth_key():
    authorization = request.headers.get("Authorization", "")
    if authorization.lower().startswith("bearer "):
        key = authorization[7:].strip()
    else:
        header_key = request.headers.get("X-Auth-Key")
        key = header_key.strip() if header_key else None
    if not key:
        return None, ("AUTH_KEY_REQUIRED", "Auth key is required.", 400)
    if not (is_valid_auth_token(key) or is_legacy_auth_key(key)):
        return None, ("AUTH_KEY_INVALID", "Auth key format is invalid.", 401)
    return hash_auth_key(key), None
