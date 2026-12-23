import sys

sys.dont_write_bytecode = True

import logging
import time

from flask import Flask, g
from domains.auth.routes import register_auth
from domains.dashboard.routes import register_dashboard
from domains.legal.routes import register_legal
from domains.vault.routes import register_vault
from services.limits import register_limits
from services.security import register_security
from services.system import start_system_sampler
from utils.cors import register_cors
from utils.db import init_db


def create_app():
    app = Flask(__name__)
    init_db()
    start_system_sampler()

    @app.before_request
    def _mark_request_start():
        g._req_start_perf = time.perf_counter()

    register_security(app)
    register_cors(app)
    register_limits(app)
    register_auth(app)
    register_legal(app)
    register_vault(app)
    register_dashboard(app)
    return app

app = create_app()

if __name__ == "__main__":
    logging.basicConfig(level=logging.DEBUG)
    app.run(debug=True, port=5000)