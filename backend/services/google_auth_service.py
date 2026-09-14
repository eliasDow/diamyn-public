"""
Google Authentication Service for Google Drive integration.
Uses Google OAuth 2.0 for authentication and Google Drive API for file access.
"""

import logging
import os
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import Flow

logger = logging.getLogger(__name__)

# Google Drive API scopes for file access
GOOGLE_SCOPES = [
    "https://www.googleapis.com/auth/drive.readonly",
    "https://www.googleapis.com/auth/drive.file",
]


class GoogleAuthService:
    """Service for handling Google OAuth authentication."""

    def __init__(self):
        self.client_id = os.environ.get("GOOGLE_OAUTH_CLIENT_ID")
        self.client_secret = os.environ.get("GOOGLE_OAUTH_CLIENT_SECRET")
        self.redirect_uri = os.environ.get("GOOGLE_OAUTH_REDIRECT_URI")

        if not self.client_id:
            logger.warning("GOOGLE_OAUTH_CLIENT_ID not configured")

    def get_auth_url(self, state: str) -> str:
        """
        Generate the Google OAuth authorization URL.

        Args:
            state: A unique state value to prevent CSRF attacks

        Returns:
            The authorization URL to redirect the user to
        """
        if not self.is_configured():
            raise ValueError(
                "Google OAuth not configured. Set GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET."
            )

        flow = Flow.from_client_config(
            {
                "web": {
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                    "auth_uri": "https://accounts.google.com/o/oauth2/auth",
                    "token_uri": "https://oauth2.googleapis.com/token",
                    "redirect_uris": [self.redirect_uri],
                }
            },
            scopes=GOOGLE_SCOPES,
        )
        flow.redirect_uri = self.redirect_uri

        auth_url, _ = flow.authorization_url(
            access_type="offline",
            include_granted_scopes="true",
            state=state,
            prompt="consent",  # Force consent to get refresh token
        )

        return auth_url

    def exchange_code_for_tokens(self, code: str) -> Dict[str, Any]:
        """
        Exchange an authorization code for access and refresh tokens.

        Args:
            code: The authorization code from Google

        Returns:
            Token response containing access_token, refresh_token, expires_in, etc.
        """
        if not self.is_configured():
            raise ValueError("Google OAuth not configured.")

        flow = Flow.from_client_config(
            {
                "web": {
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                    "auth_uri": "https://accounts.google.com/o/oauth2/auth",
                    "token_uri": "https://oauth2.googleapis.com/token",
                    "redirect_uris": [self.redirect_uri],
                }
            },
            scopes=GOOGLE_SCOPES,
        )
        flow.redirect_uri = self.redirect_uri

        flow.fetch_token(code=code)
        credentials = flow.credentials

        return {
            "access_token": credentials.token,
            "refresh_token": credentials.refresh_token,
            "expires_in": (
                credentials.expiry - datetime.now(timezone.utc)
            ).total_seconds()
            if credentials.expiry
            else 3600,
            "token_type": "Bearer",
            "scope": " ".join(credentials.scopes) if credentials.scopes else "",
            "acquired_at": datetime.now(timezone.utc).isoformat(),
        }

    def refresh_access_token(self, refresh_token: str) -> Dict[str, Any]:
        """
        Refresh an access token using a refresh token.

        Args:
            refresh_token: The refresh token

        Returns:
            New token response
        """
        if not self.is_configured():
            raise ValueError("Google OAuth not configured.")

        credentials = Credentials(
            token=None,
            refresh_token=refresh_token,
            token_uri="https://oauth2.googleapis.com/token",
            client_id=self.client_id,
            client_secret=self.client_secret,
            scopes=GOOGLE_SCOPES,
        )

        credentials.refresh(Request())

        return {
            "access_token": credentials.token,
            "refresh_token": credentials.refresh_token or refresh_token,
            "expires_in": (
                credentials.expiry - datetime.now(timezone.utc)
            ).total_seconds()
            if credentials.expiry
            else 3600,
            "token_type": "Bearer",
            "scope": " ".join(credentials.scopes) if credentials.scopes else "",
            "acquired_at": datetime.now(timezone.utc).isoformat(),
        }

    def is_configured(self) -> bool:
        """Check if Google OAuth is properly configured."""
        return bool(self.client_id and self.client_secret and self.redirect_uri)


class GoogleTokenStore:
    """Store and retrieve Google tokens from Firestore."""

    def __init__(self, db):
        self.db = db
        self.collection_name = "googleTokens"

    def save_tokens(self, user_id: str, tokens: Dict[str, Any]) -> None:
        """Save tokens for a user."""
        doc_ref = self.db.collection(self.collection_name).document(user_id)
        doc_ref.set(
            {
                **tokens,
                "updated_at": datetime.now(timezone.utc),
            }
        )

    def get_tokens(self, user_id: str) -> Optional[Dict[str, Any]]:
        """Get tokens for a user."""
        doc_ref = self.db.collection(self.collection_name).document(user_id)
        doc = doc_ref.get()
        if doc.exists:
            return doc.to_dict()
        return None

    def delete_tokens(self, user_id: str) -> None:
        """Delete tokens for a user (disconnect)."""
        doc_ref = self.db.collection(self.collection_name).document(user_id)
        doc_ref.delete()

    def get_valid_access_token(
        self, user_id: str, auth_service: GoogleAuthService
    ) -> Optional[str]:
        """
        Get a valid access token, refreshing if necessary.

        Args:
            user_id: The user ID
            auth_service: The Google auth service for refreshing

        Returns:
            A valid access token, or None if not available
        """
        tokens = self.get_tokens(user_id)
        if not tokens:
            return None

        # Check if token is expired (with 5 minute buffer)
        acquired_at = tokens.get("acquired_at")
        expires_in = tokens.get("expires_in", 3600)

        if acquired_at:
            from datetime import timedelta

            acquired = datetime.fromisoformat(acquired_at.replace("Z", "+00:00"))
            expiry = acquired + timedelta(seconds=expires_in - 300)  # 5 min buffer

            if datetime.now(timezone.utc) >= expiry:
                # Token expired, try to refresh
                refresh_token = tokens.get("refresh_token")
                if refresh_token:
                    try:
                        new_tokens = auth_service.refresh_access_token(refresh_token)
                        self.save_tokens(user_id, new_tokens)
                        return new_tokens["access_token"]
                    except Exception as e:
                        logger.error(f"Failed to refresh Google token: {e}")
                        return None
                else:
                    return None

        return tokens.get("access_token")
