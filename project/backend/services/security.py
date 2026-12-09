from flask import request
from utils.responses import fail

def register_security(app):
    app.config["MAX_CONTENT_LENGTH"] = 2 * 1024 * 1024

    @app.after_request
    def add_security_headers(response):
        if request.path.startswith("/v1/"):
            response.headers["Cache-Control"] = "no-store"
            response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @app.errorhandler(413)
    def payload_too_large(_error):
        return fail("PAYLOAD_TOO_LARGE", "Request payload is too large.", 413)
