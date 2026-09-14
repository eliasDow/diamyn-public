"""
Microsoft Authentication Service for OneDrive/SharePoint integration.
Uses MSAL (Microsoft Authentication Library) for OAuth 2.0 flows.
"""

import logging
import os
from datetime import datetime, timezone
from typing import Any, Dict, Optional

import msal

logger = logging.getLogger(__name__)

# Microsoft Graph API scopes for file access
GRAPH_SCOPES = [
    "https://graph.microsoft.com/Files.Read",
    "https://graph.microsoft.com/Files.Read.All",
    "https://graph.microsoft.com/Sites.Read.All",  # For SharePoint
]


class MicrosoftAuthService:
    """Service for handling Microsoft OAuth authentication."""

    def __init__(self):
        self.client_id = os.environ.get("MICROSOFT_CLIENT_ID")
        self.client_secret = os.environ.get("MICROSOFT_CLIENT_SECRET")
        self.tenant_id = os.environ.get("MICROSOFT_TENANT_ID", "common")
        self.redirect_uri = os.environ.get("MICROSOFT_REDIRECT_URI")

        if not self.client_id:
            logger.warning("MICROSOFT_CLIENT_ID not configured")

        self._msal_app = None

    @property
    def msal_app(self) -> msal.ConfidentialClientApplication:
        """Get or create the MSAL application instance."""
        if self._msal_app is None:
            if not self.client_id or not self.client_secret:
                raise ValueError(
                    "Microsoft OAuth not configured. Set MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET."
                )

            authority = f"https://login.microsoftonline.com/{self.tenant_id}"
            self._msal_app = msal.ConfidentialClientApplication(
                client_id=self.client_id,
                client_credential=self.client_secret,
                authority=authority,
            )
        return self._msal_app

    def get_auth_url(self, state: str) -> str:
        """
        Generate the Microsoft OAuth authorization URL.

        Args:
            state: A unique state value to prevent CSRF attacks

        Returns:
            The authorization URL to redirect the user to
        """
        auth_url = self.msal_app.get_authorization_request_url(
            scopes=GRAPH_SCOPES,
            state=state,
            redirect_uri=self.redirect_uri,
        )
        return auth_url

    def exchange_code_for_tokens(self, code: str) -> Dict[str, Any]:
        """
        Exchange an authorization code for access and refresh tokens.

        Args:
            code: The authorization code from Microsoft

        Returns:
            Token response containing access_token, refresh_token, expires_in, etc.
        """
        result = self.msal_app.acquire_token_by_authorization_code(
            code=code,
            scopes=GRAPH_SCOPES,
            redirect_uri=self.redirect_uri,
        )

        if "error" in result:
            raise ValueError(
                f"Token exchange failed: {result.get('error_description', result.get('error'))}"
            )

        return {
            "access_token": result["access_token"],
            "refresh_token": result.get("refresh_token"),
            "expires_in": result.get("expires_in", 3600),
            "token_type": result.get("token_type", "Bearer"),
            "scope": result.get("scope", ""),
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
        result = self.msal_app.acquire_token_by_refresh_token(
            refresh_token=refresh_token,
            scopes=GRAPH_SCOPES,
        )

        if "error" in result:
            raise ValueError(
                f"Token refresh failed: {result.get('error_description', result.get('error'))}"
            )

        return {
            "access_token": result["access_token"],
            "refresh_token": result.get(
                "refresh_token", refresh_token
            ),  # May not always return new refresh token
            "expires_in": result.get("expires_in", 3600),
            "token_type": result.get("token_type", "Bearer"),
            "scope": result.get("scope", ""),
            "acquired_at": datetime.now(timezone.utc).isoformat(),
        }

    def is_configured(self) -> bool:
        """Check if Microsoft OAuth is properly configured."""
        return bool(self.client_id and self.client_secret and self.redirect_uri)


class MicrosoftTokenStore:
    """Store and retrieve Microsoft tokens from Firestore."""

    def __init__(self, db):
        self.db = db
        self.collection_name = "microsoftTokens"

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
        self, user_id: str, auth_service: MicrosoftAuthService
    ) -> Optional[str]:
        """
        Get a valid access token, refreshing if necessary.

        Args:
            user_id: The user ID
            auth_service: The Microsoft auth service for refreshing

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
            from datetime import datetime, timedelta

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
                        logger.error(f"Failed to refresh token: {e}")
                        return None
                else:
                    return None

        return tokens.get("access_token")
