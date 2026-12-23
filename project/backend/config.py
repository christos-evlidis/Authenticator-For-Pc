        import os
from pathlib import Path
import secrets

_ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
if _ENV_PATH.is_file():
    for _raw in _ENV_PATH.read_text(encoding="utf-8").splitlines():
        _line = _raw.strip()
        if not _line or _line.startswith("#") or "=" not in _line:
            continue
        _key, _val = _line.split("=", 1)
        os.environ.setdefault(_key.strip(), _val.strip())


DB_PATH = os.getenv("DB_PATH")
RATE_LIMIT_AMOUNT = int(os.getenv("RATE_LIMIT_AMOUNT"))
RATE_LIMIT_WINDOW = int(os.getenv("RATE_LIMIT_WINDOW"))

# Exact proxy IPs only; empty by default so clients cannot assert their own IP.
TRUSTED_PROXY_IPS = frozenset(
    value.strip() for value in os.getenv("TRUSTED_PROXY_IPS", "").split(",") if value.strip()
)

CORS_ORIGINS = [
    value.strip() for value in os.getenv("CORS_ORIGINS", "").split(",") if value.strip()
] or [r"^chrome-extension://[a-p]{32}$"]

DASHBOARD_EMAIL = os.getenv("DASHBOARD_EMAIL", "").strip().lower()
DASHBOARD_PASSWORD = os.getenv("DASHBOARD_PASSWORD", "")
DASHBOARD_SECRET = os.getenv("DASHBOARD_SECRET", "") or secrets.token_hex(32)
DASHBOARD_SESSION_TTL = int(os.getenv("DASHBOARD_SESSION_TTL", "86400"))
