"""
Authentication middleware for the API.
Provides Firebase authentication functionality only.
"""

import logging
import os

from flask import Response, g, request

# Firebase imports with graceful degradation
try:
    from firebase_admin import auth as firebase_auth

    from middleware.firebase_auth import (
        get_firebase_user_id,
        get_user_from_firebase_token,
        is_firebase_initialized,
    )

    FIREBASE_AVAILABLE = True
except ImportError as e:
    logging.warning(f"Firebase not available: {str(e)}. Authentication will not work.")
    FIREBASE_AVAILABLE = False
    firebase_auth = None
    get_user_from_firebase_token = None
    get_firebase_user_id = None
    is_firebase_initialized = lambda: False


# Auth type constants
AUTH_TYPE_FIREBASE = "firebase"

# Auth error constants
WWW_AUTHENTICATE_BEARER = 'Bearer realm="Login Required"'
WWW_AUTHENTICATE_FIREBASE_UNAVAILABLE = 'Bearer realm="Firebase Not Available"'


def check_firebase_auth(auth_header):
    """Check if the provided auth header contains valid Firebase Bearer token."""
    if not FIREBASE_AVAILABLE or not is_firebase_initialized():
        logging.debug(
            "Firebase auth unavailable - Firebase not imported or not initialized"
        )
        return False, None

    if not auth_header or not auth_header.startswith("Bearer "):
        return False, None
    try:
        user_info = get_user_from_firebase_token(auth_header)
        return True, user_info
    except (
        firebase_auth.InvalidIdTokenError,
        firebase_auth.ExpiredIdTokenError,
        firebase_auth.RevokedIdTokenError,
    ) as e:
        logging.error(f"Firebase auth failed - invalid token: {str(e)}")
        return False, None
    except ValueError as e:
        logging.error(f"Firebase auth failed - malformed header: {str(e)}")
        return False, None
    except Exception as e:
        logging.error(f"Unexpected Firebase auth error: {str(e)}")
        return False, None


def require_auth(f=None):
    """Decorator to require Firebase authentication for a request, with ephemeral env fallback."""
    from functools import wraps

    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            # Check if we're in ephemeral environment
            if os.getenv("ENVIRONMENT") == "ephemeral":
                # Try Firebase first, but fallback to basic auth if Firebase fails
                auth_header = request.headers.get("Authorization")

                if auth_header:
                    # Try Firebase auth first
                    if (
                        auth_header.startswith("Bearer ")
                        and FIREBASE_AVAILABLE
                        and is_firebase_initialized()
                    ):
                        firebase_valid, user_info = check_firebase_auth(auth_header)
                        if firebase_valid:
                            g.current_user = user_info
                            g.current_user_id = user_info.get("uid")
                            g.auth_type = AUTH_TYPE_FIREBASE
                            return func(*args, **kwargs)

                    # Fallback to basic auth for ephemeral testing
                    if auth_header.startswith("Basic "):
                        import base64

                        auth_valid = False
                        try:
                            credentials = base64.b64decode(auth_header[6:]).decode(
                                "utf-8"
                            )
                            username, password = credentials.split(":", 1)

                            expected_user = os.getenv("API_USERNAME")
                            expected_pass = os.getenv("API_PASSWORD")

                            if username == expected_user and password == expected_pass:
                                # Create mock user for ephemeral testing
                                g.current_user = {
                                    "uid": f"ephemeral-user-{username}",
                                    "email": f"{username}@ephemeral.test",
                                }
                                g.current_user_id = g.current_user["uid"]
                                g.auth_type = "ephemeral_basic"
                                auth_valid = True
                        except Exception:
                            pass

                        # Call func outside try-except so route exceptions propagate correctly
                        if auth_valid:
                            return func(*args, **kwargs)

            # Production behavior - Firebase only
            auth_header = request.headers.get("Authorization")

            if not auth_header:
                return Response(
                    "Unauthorized", 401, {"WWW-Authenticate": WWW_AUTHENTICATE_BEARER}
                )

            # Only accept Firebase Bearer tokens
            if not auth_header.startswith("Bearer "):
                return Response(
                    "Unauthorized - Bearer token required",
                    401,
                    {"WWW-Authenticate": WWW_AUTHENTICATE_BEARER},
                )

            if not FIREBASE_AVAILABLE or not is_firebase_initialized():
                return Response(
                    "Firebase authentication not available",
                    503,
                    {"WWW-Authenticate": WWW_AUTHENTICATE_FIREBASE_UNAVAILABLE},
                )

            firebase_valid, user_info = check_firebase_auth(auth_header)
            if firebase_valid:
                g.current_user = user_info
                g.current_user_id = user_info.get("uid")  # For usage tracking
                g.auth_type = AUTH_TYPE_FIREBASE
                return func(*args, **kwargs)
            else:
                return Response(
                    "Unauthorized", 401, {"WWW-Authenticate": WWW_AUTHENTICATE_BEARER}
                )

        return wrapper

    # Support both @require_auth and @require_auth() syntax
    if f is None:
        return decorator
    else:
        return decorator(f)


def require_early_access(f=None):
    """Decorator to require authentication and early access for a request."""
    from functools import wraps

    def decorator(func):
        @wraps(func)
        @require_auth
        def wrapper(*args, **kwargs):
            # Check early access for Firebase users
            user_id = get_user_id_from_auth()
            if not user_id:
                return Response("Unable to identify user", 400)

            try:
                from services.access_code_service import access_code_service

                if not access_code_service.user_has_early_access(user_id):
                    return Response(
                        "Early access required. Please validate your access code.",
                        403,
                        {"Content-Type": "application/json"},
                    )
                return func(*args, **kwargs)  # Success, user has early access
            except Exception as e:
                logging.error(
                    f"Error checking early access for user {user_id}: {str(e)}"
                )
                return Response("Error validating access permissions", 500)

        return wrapper

    # Support both @require_early_access and @require_early_access() syntax
    if f is None:
        return decorator
    else:
        return decorator(f)


def get_user_id_from_auth():
    """Extract user ID from current auth context."""
    auth_type = getattr(g, "auth_type", None)

    # Check for cached current_user_id first (set by require_auth decorator)
    cached_user_id = getattr(g, "current_user_id", None)
    if cached_user_id:
        return cached_user_id

    # Use cached auth context if available
    if auth_type == AUTH_TYPE_FIREBASE:
        if not FIREBASE_AVAILABLE or not is_firebase_initialized():
            return None
        try:
            return get_firebase_user_id()
        except (AttributeError, KeyError):
            # Current user not set properly, fallback to header parsing
            current_user = getattr(g, "current_user", None)
            if current_user:
                return current_user.get("uid")
            return None

    # Handle ephemeral auth types (set by require_auth in ephemeral mode)
    if auth_type in ("ephemeral_basic", "ephemeral_anonymous"):
        current_user = getattr(g, "current_user", None)
        if current_user:
            return current_user.get("uid")
        return None

    # No auth type set - parse header directly (fallback case)
    auth_header = request.headers.get("Authorization", "")
    if (
        auth_header.startswith("Bearer ")
        and FIREBASE_AVAILABLE
        and is_firebase_initialized()
    ):
        try:
            user_info = get_user_from_firebase_token(auth_header)
            return user_info.get("uid")
        except Exception:
            return None

    return None
