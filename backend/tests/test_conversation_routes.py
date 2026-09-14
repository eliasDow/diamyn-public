"""
Unit tests for conversation management routes.
Tests conversation CRUD operations and message management.
"""

import json
import os
import sys
from unittest.mock import patch

import pytest

# Add the parent directory to the path to import the module
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from flask import Flask

from routes.conversation_routes import conversation_bp


class TestConversationRoutesSetup:
    """Test conversation routes setup and blueprint configuration."""

    def setup_method(self):
        """Set up test client before each test."""
        self.app = Flask(__name__)
        self.app.register_blueprint(conversation_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    def test_blueprint_registration(self):
        """Test that the blueprint is properly registered."""
        assert "conversations" in self.app.blueprints

    def test_blueprint_name(self):
        """Test that the blueprint has the correct name."""
        blueprint = self.app.blueprints["conversations"]
        assert blueprint.name == "conversations"


class TestCreateConversation:
    """Test conversation creation endpoint."""

    def setup_method(self):
        """Set up test client before each test."""
        self.app = Flask(__name__)
        self.app.register_blueprint(conversation_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    @patch("routes.conversation_routes.require_auth")
    @patch("routes.conversation_routes.get_user_id_from_auth")
    @patch("routes.conversation_routes.firestore_client")
    def test_create_conversation_success(
        self, mock_firestore, mock_get_user, mock_require_auth
    ):
        """Test successful conversation creation."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = "test_user"
        mock_firestore.create_conversation.return_value = "conv_123"

        data = {"title": "Test Conversation"}

        response = self.client.post(
            "/conversations", data=json.dumps(data), content_type="application/json"
        )

        assert response.status_code == 200
        result = json.loads(response.data)
        assert result["id"] == "conv_123"
        assert result["userId"] == "test_user"
        assert result["title"] == "Test Conversation"

        mock_firestore.create_conversation.assert_called_once_with(
            "test_user", "Test Conversation"
        )

    @patch("routes.conversation_routes.require_auth")
    def test_create_conversation_auth_failure(self, mock_require_auth):
        """Test conversation creation with auth failure."""
        from flask import Response

        self.client.environ_base.pop("HTTP_AUTHORIZATION", None)
        mock_require_auth.return_value = Response("Unauthorized", 401)

        data = {"title": "Test Conversation"}

        response = self.client.post(
            "/conversations", data=json.dumps(data), content_type="application/json"
        )

        assert response.status_code == 401

    @patch("routes.conversation_routes.require_auth")
    @patch("routes.conversation_routes.get_user_id_from_auth")
    def test_create_conversation_no_user_id(self, mock_get_user, mock_require_auth):
        """Test conversation creation with no user ID."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = None

        data = {"title": "Test Conversation"}

        response = self.client.post(
            "/conversations", data=json.dumps(data), content_type="application/json"
        )

        assert response.status_code == 401
        result = json.loads(response.data)
        assert "error" in result
        assert result["error"] == "Invalid authentication"

    @patch("routes.conversation_routes.require_auth")
    @patch("routes.conversation_routes.get_user_id_from_auth")
    @patch("routes.conversation_routes.firestore_client")
    def test_create_conversation_firestore_error(
        self, mock_firestore, mock_get_user, mock_require_auth
    ):
        """Test conversation creation with Firestore error."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = "test_user"
        mock_firestore.create_conversation.side_effect = Exception("Firestore error")

        data = {"title": "Test Conversation"}

        response = self.client.post(
            "/conversations", data=json.dumps(data), content_type="application/json"
        )

        assert response.status_code == 500
        result = json.loads(response.data)
        assert "error" in result
        assert "Firestore error" in result["error"]

    @patch("routes.conversation_routes.require_auth")
    @patch("routes.conversation_routes.get_user_id_from_auth")
    @patch("routes.conversation_routes.firestore_client")
    def test_create_conversation_no_title(
        self, mock_firestore, mock_get_user, mock_require_auth
    ):
        """Test conversation creation with no title."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = "test_user"
        mock_firestore.create_conversation.return_value = "conv_123"

        data = {}  # No title

        response = self.client.post(
            "/conversations", data=json.dumps(data), content_type="application/json"
        )

        assert response.status_code == 200
        result = json.loads(response.data)
        assert result["title"] is None

        mock_firestore.create_conversation.assert_called_once_with("test_user", None)


class TestGetConversations:
    """Test get conversations endpoint."""

    def setup_method(self):
        """Set up test client before each test."""
        self.app = Flask(__name__)
        self.app.register_blueprint(conversation_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    @patch("routes.conversation_routes.require_auth")
    @patch("routes.conversation_routes.get_user_id_from_auth")
    @patch("routes.conversation_routes.firestore_client")
    def test_get_conversations_success(
        self, mock_firestore, mock_get_user, mock_require_auth
    ):
        """Test successful retrieval of conversations."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = "test_user"
        mock_conversations = [
            {"id": "conv_1", "title": "Conversation 1"},
            {"id": "conv_2", "title": "Conversation 2"},
        ]
        mock_firestore.get_conversations_by_user.return_value = mock_conversations

        response = self.client.get("/conversations")

        assert response.status_code == 200
        result = json.loads(response.data)
        assert "conversations" in result
        assert len(result["conversations"]) == 2
        assert result["conversations"] == mock_conversations

        mock_firestore.get_conversations_by_user.assert_called_once_with(
            "test_user", 50
        )

    @patch("routes.conversation_routes.require_auth")
    @patch("routes.conversation_routes.get_user_id_from_auth")
    @patch("routes.conversation_routes.firestore_client")
    def test_get_conversations_with_limit(
        self, mock_firestore, mock_get_user, mock_require_auth
    ):
        """Test get conversations with custom limit."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = "test_user"
        mock_firestore.get_conversations_by_user.return_value = []

        response = self.client.get("/conversations?limit=10")

        assert response.status_code == 200
        mock_firestore.get_conversations_by_user.assert_called_once_with(
            "test_user", 10
        )

    @patch("routes.conversation_routes.require_auth")
    def test_get_conversations_auth_failure(self, mock_require_auth):
        """Test get conversations with auth failure."""
        from flask import Response

        self.client.environ_base.pop("HTTP_AUTHORIZATION", None)
        mock_require_auth.return_value = Response("Unauthorized", 401)

        response = self.client.get("/conversations")

        assert response.status_code == 401

    @patch("routes.conversation_routes.require_auth")
    @patch("routes.conversation_routes.get_user_id_from_auth")
    def test_get_conversations_no_user_id(self, mock_get_user, mock_require_auth):
        """Test get conversations with no user ID."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = None

        response = self.client.get("/conversations")

        assert response.status_code == 401
        result = json.loads(response.data)
        assert "error" in result

    @patch("routes.conversation_routes.require_auth")
    @patch("routes.conversation_routes.get_user_id_from_auth")
    @patch("routes.conversation_routes.firestore_client")
    def test_get_conversations_firestore_error(
        self, mock_firestore, mock_get_user, mock_require_auth
    ):
        """Test get conversations with Firestore error."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = "test_user"
        mock_firestore.get_conversations_by_user.side_effect = Exception(
            "Database error"
        )

        response = self.client.get("/conversations")

        assert response.status_code == 500
        result = json.loads(response.data)
        assert "error" in result


class TestGetSpecificConversation:
    """Test get specific conversation endpoint."""

    def setup_method(self):
        """Set up test client before each test."""
        self.app = Flask(__name__)
        self.app.register_blueprint(conversation_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    @patch("routes.conversation_routes.require_auth")
    @patch("routes.conversation_routes.get_user_id_from_auth")
    @patch("routes.conversation_routes.firestore_client")
    def test_get_conversation_success(
        self, mock_firestore, mock_get_user, mock_require_auth
    ):
        """Test successful retrieval of specific conversation."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = "test_user"
        mock_conversation = {
            "id": "conv_123",
            "title": "Test Conversation",
            "messages": [],
        }
        mock_firestore.get_conversation.return_value = mock_conversation

        response = self.client.get("/conversations/conv_123")

        assert response.status_code == 200
        result = json.loads(response.data)
        assert result == mock_conversation

        mock_firestore.get_conversation.assert_called_once_with("conv_123", "test_user")

    @patch("routes.conversation_routes.require_auth")
    @patch("routes.conversation_routes.get_user_id_from_auth")
    @patch("routes.conversation_routes.firestore_client")
    def test_get_conversation_not_found(
        self, mock_firestore, mock_get_user, mock_require_auth
    ):
        """Test get conversation when conversation not found."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = "test_user"
        mock_firestore.get_conversation.return_value = None

        response = self.client.get("/conversations/nonexistent")

        assert response.status_code == 404
        result = json.loads(response.data)
        assert "error" in result
        assert result["error"] == "Conversation not found"

    @patch("routes.conversation_routes.require_auth")
    def test_get_conversation_auth_failure(self, mock_require_auth):
        """Test get conversation with auth failure."""
        from flask import Response

        self.client.environ_base.pop("HTTP_AUTHORIZATION", None)
        mock_require_auth.return_value = Response("Unauthorized", 401)

        response = self.client.get("/conversations/conv_123")

        assert response.status_code == 401

    @patch("routes.conversation_routes.require_auth")
    @patch("routes.conversation_routes.get_user_id_from_auth")
    def test_get_conversation_no_user_id(self, mock_get_user, mock_require_auth):
        """Test get conversation with no user ID."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = None

        response = self.client.get("/conversations/conv_123")

        assert response.status_code == 401
        result = json.loads(response.data)
        assert "error" in result

    @patch("routes.conversation_routes.require_auth")
    @patch("routes.conversation_routes.get_user_id_from_auth")
    @patch("routes.conversation_routes.firestore_client")
    def test_get_conversation_firestore_error(
        self, mock_firestore, mock_get_user, mock_require_auth
    ):
        """Test get conversation with Firestore error."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = "test_user"
        mock_firestore.get_conversation.side_effect = Exception("Database error")

        response = self.client.get("/conversations/conv_123")

        assert response.status_code == 500
        result = json.loads(response.data)
        assert "error" in result


class TestConversationRoutesEdgeCases:
    """Test edge cases and error handling."""

    def setup_method(self):
        """Set up test client before each test."""
        self.app = Flask(__name__)
        self.app.register_blueprint(conversation_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    @patch("routes.conversation_routes.require_auth")
    @patch("routes.conversation_routes.get_user_id_from_auth")
    @patch("routes.conversation_routes.firestore_client")
    def test_create_conversation_empty_request(
        self, mock_firestore, mock_get_user, mock_require_auth
    ):
        """Test conversation creation with empty request body."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = "test_user"
        mock_firestore.create_conversation.return_value = "conv_123"

        response = self.client.post(
            "/conversations", data="{}", content_type="application/json"
        )

        assert response.status_code == 200  # Should handle gracefully

    @patch("routes.conversation_routes.require_auth")
    @patch("routes.conversation_routes.get_user_id_from_auth")
    @patch("routes.conversation_routes.firestore_client")
    def test_get_conversations_invalid_limit(
        self, mock_firestore, mock_get_user, mock_require_auth
    ):
        """Test get conversations with invalid limit parameter."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = "test_user"
        mock_firestore.get_conversations_by_user.return_value = []

        response = self.client.get("/conversations?limit=invalid")

        assert response.status_code == 200
        # Should use default limit of 50 when invalid
        mock_firestore.get_conversations_by_user.assert_called_once_with(
            "test_user", 50
        )

    def test_get_conversation_invalid_id_format_empty(self):
        """Test get conversation with empty ID - should not match route."""
        # Test with empty ID
        response = self.client.get("/conversations/")
        assert response.status_code == 404  # Flask route not matched

    @patch("routes.conversation_routes.firestore_client")
    def test_get_conversation_invalid_id_format_special_chars(self, mock_firestore):
        """Test get conversation with special characters in ID - route should match."""
        # Mock firestore to return None (conversation not found)
        mock_firestore.get_conversation.return_value = None

        # In ephemeral mode, auth passes and handler runs, returning 404 (conversation not found)
        # This still proves the route matches (vs returning 404 at routing level)
        response = self.client.get("/conversations/conv-123_test")
        # Route matches - handler returns 404 with JSON body (not Flask's default 404)
        assert response.status_code == 404
        # Verify it's our handler's 404 response, not Flask's routing 404
        result = response.get_json()
        assert result is not None  # Handler returned JSON, proving route matched
        assert "error" in result


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
