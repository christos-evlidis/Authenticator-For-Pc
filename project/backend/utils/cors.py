from flask_cors import CORS
from config import CORS_ORIGINS


def register_cors(app):
    CORS(
        app,
        resources={r"/v1/*": {
            "origins": CORS_ORIGINS,
            "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
            "allow_headers": ["Authorization", "X-Auth-Key", "Content-Type", "If-Match", "X-Vault-Action", "X-Ext-Version"],
            "expose_headers": ["Retry-After"],
        }},
    )
