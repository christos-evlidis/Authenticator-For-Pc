import re

VAULT_PAYLOAD_PREFIXES = ("v2:", "U2FsdGVkX1")
MAX_PAYLOAD_BYTES = 1024 * 1024
MIN_PAYLOAD_CHARS = 24
BASE64_RE = re.compile(r"^[A-Za-z0-9+/]+={0,2}$")


def vault_payload_check(payload):
    if not isinstance(payload, str) or len(payload) < MIN_PAYLOAD_CHARS:
        return False
    if len(payload.encode("utf-8")) > MAX_PAYLOAD_BYTES:
        return False
    if payload.startswith("v2:"):
        return bool(BASE64_RE.match(payload[3:]))
    if payload.startswith("U2FsdGVkX1"):
        return bool(BASE64_RE.match(payload))
    return False
