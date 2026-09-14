"""
Firebase authentication middleware for the API.
Provides Firebase ID token verification functionality.
"""

import logging
import os

import firebase_admin
from firebase_admin import auth as firebase_auth
from firebase_admin import credentials
from flask import g


# Initialize Firebase Admin SDK
def initialize_firebase():
    """Initialize Firebase Admin SDK if not already initialized.

    Raises:
        ValueError: If Firebase is not properly configured
    """
    try:
        # Check if Firebase is already initialized
        firebase_admin.get_app()
        logging.info("Firebase Admin SDK already initialized")
    except ValueError:
        # Firebase not initialized, initialize it
        cred_path = None
        if cred_path:
            if not os.path.exists(cred_path):
                raise ValueError(f"Firebase credentials file not found at: {cred_path}")
            cred = credentials.Certificate(cred_path)
            firebase_admin.initialize_app(cred)
            logging.info(f"Firebase initialized with credentials from: {cred_path}")
        else:
            # Use default credentials (for Google Cloud environments)
            try:
                firebase_admin.initialize_app()
                logging.info("Firebase initialized with default credentials")
            except Exception as e:
                raise ValueError(
                    f"Failed to initialize Firebase with default credentials: {str(e)}"
                )


# Initialize on import with validation
# Firebase is optional - if initialization fails, we'll gracefully degrade to basic auth only
FIREBASE_INITIALIZED = False

try:
    initialize_firebase()
    FIREBASE_INITIALIZED = True
    logging.info("Firebase authentication module loaded successfully")
except ValueError as e:
    logging.warning(f"Firebase initialization failed: {str(e)}")
    logging.warning(
        "Firebase authentication will not be available. Only basic auth will work."
    )
    FIREBASE_INITIALIZED = False
except Exception as e:
    logging.warning(f"Unexpected error during Firebase initialization: {str(e)}")
    logging.warning(
        "Firebase authentication will not be available. Only basic auth will work."
    )
    FIREBASE_INITIALIZED = False


def verify_firebase_token(id_token: str) -> dict:
    """
    Verify Firebase ID token and return decoded claims.

    Args:
        id_token: Firebase ID token string

    Returns:
        dict: Decoded token claims including user info

    Raises:
        RuntimeError: If Firebase is not initialized
        firebase_admin.auth.InvalidIdTokenError: If token is invalid
        firebase_admin.auth.ExpiredIdTokenError: If token is expired
        firebase_admin.auth.RevokedIdTokenError: If token is revoked
        ValueError: If token format is invalid
    """
    if not FIREBASE_INITIALIZED:
        raise RuntimeError("Firebase authentication not initialized")

    try:
        decoded_token = firebase_auth.verify_id_token(id_token)
        return decoded_token
    except firebase_auth.InvalidIdTokenError as e:
        logging.error(f"Invalid Firebase ID token: {str(e)}")
        raise
    except firebase_auth.ExpiredIdTokenError as e:
        logging.error(f"Expired Firebase ID token: {str(e)}")
        raise
    except firebase_auth.RevokedIdTokenError as e:
        logging.error(f"Revoked Firebase ID token: {str(e)}")
        raise
    except ValueError as e:
        logging.error(f"Invalid token format: {str(e)}")
        raise
    except Exception as e:
        logging.error(f"Unexpected Firebase token verification error: {str(e)}")
        raise firebase_auth.InvalidIdTokenError(f"Token verification failed: {str(e)}")


def get_user_from_firebase_token(auth_header: str) -> dict:
    """
    Extract and verify Firebase token from Authorization header.

    Args:
        auth_header: Authorization header value (Bearer token)

    Returns:
        dict: User information from verified token

    Raises:
        ValueError: If header format is invalid
        firebase_admin.auth.InvalidIdTokenError: If token is invalid
        firebase_admin.auth.ExpiredIdTokenError: If token is expired
        firebase_admin.auth.RevokedIdTokenError: If token is revoked
    """
    if not auth_header or not auth_header.startswith("Bearer "):
        raise ValueError("Invalid Bearer token format")

    token_parts = auth_header.split(" ", 1)
    if len(token_parts) != 2 or not token_parts[1]:
        raise ValueError("Malformed Bearer token")

    id_token = token_parts[1]
    return verify_firebase_token(id_token)


def is_firebase_initialized() -> bool:
    """
    Check if Firebase Admin SDK is properly initialized.

    Returns:
        bool: True if Firebase is initialized, False otherwise
    """
    return FIREBASE_INITIALIZED


def get_firebase_user_id() -> str:
    """
    Get the current Firebase user ID from request context.
    Must be called within a request context after Firebase auth.

    Returns:
        str: Firebase user ID (uid)

    Raises:
        AttributeError: If called outside Firebase auth context
        RuntimeError: If Firebase is not initialized
    """
    if not FIREBASE_INITIALIZED:
        raise RuntimeError("Firebase not initialized")
    return g.current_user.get("uid")
