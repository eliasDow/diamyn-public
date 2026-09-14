"""
Tests for Microsoft OAuth routes.
Tests the REST endpoints for OneDrive/SharePoint OAuth integration.
"""

import json
import sys
from unittest.mock import MagicMock, patch

import pytest

# Mock the services module before importing routes
mock_auth_service = MagicMock()
mock_token_store = MagicMock()
sys.modules["services.microsoft_auth_service"] = MagicMock(
    MicrosoftAuthService=mock_auth_service, MicrosoftTokenStore=mock_token_store
)

from flask import Flask

from routes.microsoft_routes import microsoft_bp


@pytest.fixture
def app():
    """Create test Flask app."""
    app = Flask(__name__)
    app.register_blueprint(microsoft_bp)
    app.config["TESTING"] = True
    return app


@pytest.fixture
def client(app):
    """Create test client."""
    client = app.test_client()
    client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="
    return client


@pytest.fixture(autouse=True)
def reset_mocks():
    """Reset mocks before each test."""
    mock_auth_service.reset_mock()
    mock_token_store.reset_mock()


class TestMicrosoftAuthStatus:
    """Tests for GET /microsoft/auth/status endpoint."""

    @patch("routes.microsoft_routes.require_auth")
    @patch("routes.microsoft_routes.get_user_id_from_auth")
    @patch("routes.microsoft_routes.get_db")
    def test_auth_status_connected(self, mock_get_db, mock_get_user, mock_auth, client):
        """Test auth status when user is connected."""
        mock_auth.return_value = None
        mock_get_user.return_value = "user123"

        mock_db = MagicMock()
        mock_get_db.return_value = mock_db

        mock_service_instance = MagicMock()
        mock_service_instance.is_configured.return_value = True
        mock_auth_service.return_value = mock_service_instance

        mock_store_instance = MagicMock()
        mock_store_instance.get_tokens.return_value = {"access_token": "test_token"}
        mock_token_store.return_value = mock_store_instance

        response = client.get("/microsoft/auth/status")

        assert response.status_code == 200
        data = json.loads(response.data)
        assert data["connected"] is True
        assert data["configured"] is True


class TestMicrosoftAuthCallback:
    """Tests for GET /microsoft/auth/callback endpoint."""

    def test_callback_with_error(self, client):
        """Test callback with error from Microsoft."""
        response = client.get(
            "/microsoft/auth/callback?error=access_denied&error_description=User+denied+access"
        )

        assert response.status_code == 200
        assert b"MICROSOFT_AUTH_ERROR" in response.data
        assert b"access_denied" in response.data

    def test_callback_missing_code(self, client):
        """Test callback without code parameter."""
        response = client.get("/microsoft/auth/callback?state=test_state")

        assert response.status_code == 400
        data = json.loads(response.data)
        assert "Missing code or state" in data["error"]

    def test_callback_missing_state(self, client):
        """Test callback without state parameter."""
        response = client.get("/microsoft/auth/callback?code=test_code")

        assert response.status_code == 400
        data = json.loads(response.data)
        assert "Missing code or state" in data["error"]

    @patch("routes.microsoft_routes.get_db")
    def test_callback_invalid_state(self, mock_get_db, client):
        """Test callback with invalid state."""
        mock_db = MagicMock()
        mock_collection = MagicMock()
        mock_document = MagicMock()
        mock_doc_snapshot = MagicMock()
        mock_doc_snapshot.exists = False

        mock_db.collection.return_value = mock_collection
        mock_collection.document.return_value = mock_document
        mock_document.get.return_value = mock_doc_snapshot
        mock_get_db.return_value = mock_db

        response = client.get(
            "/microsoft/auth/callback?code=test_code&state=invalid_state"
        )

        assert response.status_code == 400
        data = json.loads(response.data)
        assert "Invalid state" in data["error"]
