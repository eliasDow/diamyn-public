"""Authenticate once at the API boundary; pass user IDs explicitly below it."""

import hmac
from functools import wraps
from threading import Lock

from flask import current_app, g, request
from werkzeug.exceptions import Unauthorized

from diamyn.config import Settings


class Identity:
    def __init__(self, settings: Settings):
        self.settings, self.lock, self.firebase = settings, Lock(), None

    def __call__(self, header: str) -> str:
        if not header.startswith("Bearer "):
            raise Unauthorized("Bearer token required")
        token = header[7:]
        if self.settings.auth_mode == "development":
            if not hmac.compare_digest(token, self.settings.dev_token):
                raise Unauthorized("Invalid token")
            return "local-developer"
        import firebase_admin
        from firebase_admin import auth

        with self.lock:
            if self.firebase is None:
                try:
                    self.firebase = firebase_admin.get_app()
                except ValueError:
                    self.firebase = firebase_admin.initialize_app()
        try:
            return auth.verify_id_token(token, app=self.firebase, check_revoked=True)[
                "uid"
            ]
        except Exception as error:
            raise Unauthorized("Invalid or expired token") from error


def authenticated(function):
    @wraps(function)
    def wrapped(*args, **kwargs):
        g.owner = current_app.extensions["identity"](
            request.headers.get("Authorization", "")
        )
        if not isinstance(g.owner, str) or not g.owner:
            raise Unauthorized("Authenticated user required")
        return function(*args, **kwargs)

    return wrapped
