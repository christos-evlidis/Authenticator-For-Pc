import os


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
