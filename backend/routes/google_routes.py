"""
Google OAuth routes for Google Drive integration.
Handles OAuth flow and token management.
"""

import uuid

from flask import Blueprint, jsonify, request
from flask_cors import cross_origin

from firestore_client import firestore_client
from middleware.auth import get_user_id_from_auth, require_auth

google_bp = Blueprint("google", __name__, url_prefix="/google")


def get_db():
    return firestore_client.db


@google_bp.route("/auth/status", methods=["GET"])
@cross_origin(origins="*")
@require_auth
def get_auth_status():
    """Check if the user has connected their Google account."""
    from services.google_auth_service import GoogleAuthService, GoogleTokenStore

    user_id = get_user_id_from_auth()
    if not user_id:
        return jsonify({"error": "Not authenticated"}), 401

    auth_service = GoogleAuthService()

    # Check if OAuth is configured
    if not auth_service.is_configured():
        return jsonify(
            {
                "connected": False,
                "configured": False,
                "message": "Google OAuth not configured on server",
            }
        )

    # Check if user has tokens
    token_store = GoogleTokenStore(get_db())
    tokens = token_store.get_tokens(user_id)

    return jsonify(
        {
            "connected": tokens is not None,
            "configured": True,
        }
    )


@google_bp.route("/auth/url", methods=["GET"])
@cross_origin(origins="*")
@require_auth
def get_auth_url():
    """Get the Google OAuth authorization URL."""
    from services.google_auth_service import GoogleAuthService

    user_id = get_user_id_from_auth()
    if not user_id:
        return jsonify({"error": "Not authenticated"}), 401

    auth_service = GoogleAuthService()

    if not auth_service.is_configured():
        return jsonify({"error": "Google OAuth not configured"}), 500

    # Generate a state token that includes user ID for security
    state = f"{user_id}:{uuid.uuid4()}"

    # Store state temporarily for validation
    db = get_db()
    db.collection("googleOAuthStates").document(state).set(
        {
            "user_id": user_id,
            "created_at": firestore_client.SERVER_TIMESTAMP
            if hasattr(firestore_client, "SERVER_TIMESTAMP")
            else None,
        }
    )

    auth_url = auth_service.get_auth_url(state)

    return jsonify(
        {
            "auth_url": auth_url,
            "state": state,
        }
    )


@google_bp.route("/auth/callback", methods=["GET"])
@cross_origin(origins="*")
def auth_callback():
    """
    Handle the OAuth callback from Google.
    This endpoint receives the authorization code after user consent.
    """
    from services.google_auth_service import GoogleAuthService, GoogleTokenStore

    code = request.args.get("code")
    state = request.args.get("state")
    error = request.args.get("error")
    error_description = request.args.get("error_description")

    # Handle errors from Google
    if error:
        return f"""
        <html>
        <body>
            <script>
                window.opener.postMessage({{
                    type: 'GOOGLE_AUTH_ERROR',
                    error: '{error}',
                    description: '{error_description or ""}'
                }}, '*');
                window.close();
            </script>
            <p>Authentication failed: {error_description or error}</p>
        </body>
        </html>
        """

    if not code or not state:
        return jsonify({"error": "Missing code or state"}), 400

    # Validate state
    db = get_db()
    state_doc = db.collection("googleOAuthStates").document(state).get()

    if not state_doc.exists:
        return jsonify({"error": "Invalid state"}), 400

    state_data = state_doc.to_dict()
    user_id = state_data.get("user_id")

    # Delete the state document (one-time use)
    db.collection("googleOAuthStates").document(state).delete()

    if not user_id:
        return jsonify({"error": "Invalid state data"}), 400

    try:
        # Exchange code for tokens
        auth_service = GoogleAuthService()
        tokens = auth_service.exchange_code_for_tokens(code)

        # Save tokens
        token_store = GoogleTokenStore(db)
        token_store.save_tokens(user_id, tokens)

        # Return success page that communicates with opener
        return """
        <html>
        <body>
            <script>
                window.opener.postMessage({
                    type: 'GOOGLE_AUTH_SUCCESS'
                }, '*');
                window.close();
            </script>
            <p>Successfully connected to Google. You can close this window.</p>
        </body>
        </html>
        """

    except Exception as e:
        return f"""
        <html>
        <body>
            <script>
                window.opener.postMessage({{
                    type: 'GOOGLE_AUTH_ERROR',
                    error: 'token_exchange_failed',
                    description: '{str(e)}'
                }}, '*');
                window.close();
            </script>
            <p>Failed to connect: {str(e)}</p>
        </body>
        </html>
        """


@google_bp.route("/auth/disconnect", methods=["POST"])
@cross_origin(origins="*")
@require_auth
def disconnect():
    """Disconnect the user's Google account."""
    from services.google_auth_service import GoogleTokenStore

    user_id = get_user_id_from_auth()
    if not user_id:
        return jsonify({"error": "Not authenticated"}), 401

    token_store = GoogleTokenStore(get_db())
    token_store.delete_tokens(user_id)

    return jsonify({"success": True, "message": "Google account disconnected"})
