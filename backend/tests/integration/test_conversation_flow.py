"""
Integration tests for conversation management flow.

Tests the complete conversation workflow including:
- Creating conversations
- Adding messages
- Retrieving conversation history
- Managing multiple conversations
"""

import json

import pytest

from tests.integration.conftest import EPHEMERAL_USER_ID


class TestConversationFlow:
    """Test the complete conversation management workflow."""

    def test_create_and_retrieve_conversation(
        self, client, auth_headers, mock_firestore
    ):
        """Test creating a conversation and retrieving it."""
        # Create a new conversation
        conversation_data = {"title": "Integration Test Conversation"}

        response = client.post(
            "/conversations",
            data=json.dumps(conversation_data),
            content_type="application/json",
            headers=auth_headers,
        )

        assert response.status_code == 200
        result = response.get_json()
        assert "id" in result
        assert result["title"] == "Integration Test Conversation"
        assert result["userId"] == EPHEMERAL_USER_ID  # From ephemeral auth

        # Verify the conversation was created through Firestore
        mock_firestore.create_conversation.assert_called_once_with(
            EPHEMERAL_USER_ID, "Integration Test Conversation"
        )

        # Retrieve the conversation
        conversation_id = result["id"]
        response = client.get(f"/conversations/{conversation_id}", headers=auth_headers)

        assert response.status_code == 200
        retrieved = response.get_json()
        assert retrieved["id"] == conversation_id
        assert "title" in retrieved

    def test_conversation_with_messages_flow(
        self, client, auth_headers, mock_firestore
    ):
        """Test complete flow of creating conversation and adding messages."""
        # Step 1: Create conversation
        conversation_data = {"title": "Chat with AI Assistant"}

        response = client.post(
            "/conversations",
            data=json.dumps(conversation_data),
            content_type="application/json",
            headers=auth_headers,
        )

        assert response.status_code == 200
        conversation = response.get_json()
        conversation_id = conversation["id"]

        # Step 2: Add first message (user)
        message_data = {
            "content": "Hello, I need help with financial analysis",
            "role": "user",
        }

        response = client.post(
            f"/conversations/{conversation_id}/messages",
            data=json.dumps(message_data),
            content_type="application/json",
            headers=auth_headers,
        )

        assert response.status_code == 200
        message_result = response.get_json()
        assert "id" in message_result
        assert message_result["content"] == "Hello, I need help with financial analysis"

        # Step 3: Add AI response
        ai_message_data = {
            "content": "I can help you analyze financial data. What specific metrics are you looking at?",
            "role": "assistant",
        }

        response = client.post(
            f"/conversations/{conversation_id}/messages",
            data=json.dumps(ai_message_data),
            content_type="application/json",
            headers=auth_headers,
        )

        assert response.status_code == 200

        # Step 4: Retrieve conversation messages
        response = client.get(
            f"/conversations/{conversation_id}/messages", headers=auth_headers
        )

        assert response.status_code == 200
        messages = response.get_json()
        assert "messages" in messages
        assert len(messages["messages"]) >= 1

        # Verify Firestore interactions
        assert mock_firestore.add_message.call_count == 2
        mock_firestore.get_messages.assert_called_once_with(
            conversation_id, EPHEMERAL_USER_ID, 100
        )

    def test_multiple_conversations_workflow(
        self, client, auth_headers, mock_firestore
    ):
        """Test managing multiple conversations for a user."""
        # Create multiple conversations
        conversations = [
            {"title": "Financial Analysis Project"},
            {"title": "Marketing Strategy Discussion"},
            {"title": "Product Roadmap Planning"},
        ]

        created_ids = []

        for conv_data in conversations:
            response = client.post(
                "/conversations",
                data=json.dumps(conv_data),
                content_type="application/json",
                headers=auth_headers,
            )

            assert response.status_code == 200
            result = response.get_json()
            created_ids.append(result["id"])

        # Retrieve all conversations for user
        response = client.get("/conversations", headers=auth_headers)

        assert response.status_code == 200
        result = response.get_json()
        assert "conversations" in result

        # Verify Firestore was called correctly
        mock_firestore.get_conversations_by_user.assert_called_once_with(
            EPHEMERAL_USER_ID, 50
        )

    def test_conversation_with_file_attachments(
        self, client, auth_headers, mock_firestore
    ):
        """Test adding messages with file attachments."""
        # Create conversation
        response = client.post(
            "/conversations",
            data=json.dumps({"title": "Document Analysis"}),
            content_type="application/json",
            headers=auth_headers,
        )

        conversation_id = response.get_json()["id"]

        # Add message with file attachment
        message_data = {
            "content": "Please analyze this financial report",
            "role": "user",
            "attachments": [
                "https://storage.googleapis.com/fin-llm/user123/financial_report.pdf"
            ],
        }

        response = client.post(
            f"/conversations/{conversation_id}/messages",
            data=json.dumps(message_data),
            content_type="application/json",
            headers=auth_headers,
        )

        assert response.status_code == 200
        response.get_json()

        # Verify attachment was included
        mock_firestore.add_message.assert_called_with(
            conversation_id,
            "Please analyze this financial report",
            "user",
            ["https://storage.googleapis.com/fin-llm/user123/financial_report.pdf"],
            EPHEMERAL_USER_ID,
        )


class TestConversationErrorHandling:
    """Test error handling in conversation flows."""

    def test_conversation_not_found_flow(self, client, auth_headers, mock_firestore):
        """Test handling of non-existent conversation."""
        # Mock conversation not found
        mock_firestore.get_conversation.return_value = None

        response = client.get("/conversations/non-existent-id", headers=auth_headers)
        assert response.status_code == 404

        result = response.get_json()
        assert "error" in result
        assert "not found" in result["error"].lower()

    @pytest.mark.skip(
        reason="In ephemeral mode, anonymous access is allowed so 401 is not returned"
    )
    def test_unauthorized_conversation_access(self, client, mock_firestore):
        """Test unauthorized access to conversations."""
        response = client.get("/conversations/test-id")  # No auth headers
        assert response.status_code == 401

    def test_conversation_access_denied(self, client, auth_headers, mock_firestore):
        """Test accessing another user's conversation."""
        # Mock conversation belonging to different user
        mock_firestore.get_conversation.return_value = None  # Access denied scenario

        response = client.get("/conversations/other-user-conv", headers=auth_headers)
        assert response.status_code == 404


class TestConversationPagination:
    """Test conversation pagination and limits."""

    def test_conversation_list_with_limit(self, client, auth_headers, mock_firestore):
        """Test retrieving conversations with custom limit."""
        response = client.get("/conversations?limit=10", headers=auth_headers)

        assert response.status_code == 200
        mock_firestore.get_conversations_by_user.assert_called_once_with(
            EPHEMERAL_USER_ID, 10
        )

    def test_message_pagination(self, client, auth_headers, mock_firestore):
        """Test retrieving messages with limits."""
        conversation_id = "test-conv-id"

        response = client.get(
            f"/conversations/{conversation_id}/messages?limit=25", headers=auth_headers
        )

        assert response.status_code == 200
        mock_firestore.get_messages.assert_called_once_with(
            conversation_id, EPHEMERAL_USER_ID, 25
        )


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
