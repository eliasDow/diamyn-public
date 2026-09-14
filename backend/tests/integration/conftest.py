"""
Shared fixtures and configuration for integration tests.
"""

import base64
import os
import tempfile
from unittest.mock import Mock, patch

import pytest

# Import the application factory
from app import create_app


@pytest.fixture(scope="session")
def app():
    """Create application for testing."""
    # Set ephemeral environment to enable Basic auth fallback for testing
    os.environ["ENVIRONMENT"] = "ephemeral"
    os.environ["API_USERNAME"] = "admin"
    os.environ["API_PASSWORD"] = "changeme"

    app = create_app()
    app.config.update(
        {
            "TESTING": True,
            "WTF_CSRF_ENABLED": False,
        }
    )
    return app


@pytest.fixture(scope="session")
def client(app):
    """Create test client."""
    return app.test_client()


# The user ID format used by ephemeral auth
EPHEMERAL_USER_ID = "ephemeral-user-admin"


@pytest.fixture
def auth_headers():
    """Create valid authentication headers."""
    username = "admin"
    password = "changeme"  # Default test credentials
    credentials = f"{username}:{password}"
    encoded = base64.b64encode(credentials.encode("utf-8")).decode("utf-8")
    return {"Authorization": f"Basic {encoded}"}


@pytest.fixture
def mock_firestore():
    """Mock Firestore client for integration tests."""
    mock_client = Mock()

    # Mock conversation operations
    mock_client.create_conversation.return_value = "test-conversation-id"
    mock_client.get_conversations_by_user.return_value = [
        {
            "id": "conv-1",
            "title": "Test Conversation 1",
            "userId": "test_user",
            "createdAt": "2024-01-01T00:00:00Z",
        }
    ]
    mock_client.get_conversation.return_value = {
        "id": "test-conversation-id",
        "title": "Test Conversation",
        "userId": "test_user",
        "createdAt": "2024-01-01T00:00:00Z",
    }
    mock_client.add_message.return_value = "test-message-id"
    mock_client.get_messages.return_value = [
        {
            "id": "msg-1",
            "content": "Hello",
            "role": "user",
            "createdAt": "2024-01-01T00:00:00Z",
        }
    ]

    with (
        patch("firestore_client.firestore_client", mock_client),
        patch("routes.conversation_routes.firestore_client", mock_client),
    ):
        yield mock_client


@pytest.fixture
def mock_gcs():
    """Mock Google Cloud Storage for integration tests."""
    mock_storage = Mock()
    mock_client = Mock()
    mock_bucket = Mock()
    mock_blob = Mock()

    # Setup the mock chain
    mock_storage.Client.return_value = mock_client
    mock_client.bucket.return_value = mock_bucket
    mock_bucket.blob.return_value = mock_blob

    # Mock signed URL generation
    mock_blob.generate_signed_url.return_value = "https://example.com/signed-url"

    # Mock file operations
    mock_blob.exists.return_value = True
    mock_blob.download_as_bytes.return_value = b"test file content"
    mock_blob.content_type = "application/pdf"

    # Mock Google auth
    mock_credentials = Mock()
    mock_credentials.token = "mock-token"
    mock_credentials.refresh = Mock()

    with (
        patch("routes.file_routes.storage", mock_storage),
        patch(
            "routes.file_routes.google.auth.default",
            return_value=(mock_credentials, "test-project"),
        ),
        patch("file.get_storage_client", return_value=mock_client),
        patch("file.get_bucket", return_value=mock_bucket),
    ):
        yield {
            "storage": mock_storage,
            "client": mock_client,
            "bucket": mock_bucket,
            "blob": mock_blob,
        }


@pytest.fixture
def mock_google_auth():
    """Mock Google authentication for integration tests."""
    mock_credentials = Mock()
    mock_credentials.token = "mock-access-token"
    mock_credentials.refresh = Mock()

    with patch("google.auth.default", return_value=(mock_credentials, "test-project")):
        yield mock_credentials


@pytest.fixture
def mock_file_service():
    """Mock File service for integration tests."""
    mock_service = Mock()
    mock_service.download_and_convert_gcs_file.return_value = "/tmp/test_file.pdf"
    mock_service.process_uploaded_file.return_value = "/tmp/uploaded_file.pdf"

    with (
        patch("llm._get_file_service", return_value=mock_service),
        patch("services.file_service.FileService", return_value=mock_service),
    ):
        yield mock_service


@pytest.fixture
def mock_llm_service():
    """Mock LLM service for integration tests."""
    mock_service = Mock()

    # Mock autocomplete response (returns list directly)
    mock_service.autocomplete_table.return_value = ["Revenue: $1M", "Growth: 25%"]

    # Mock text refinement response (returns object with refinements and summary)
    mock_service.refine_slides.return_value = {
        "refinements": [
            {"title": "Q1 Results", "content": "Strong performance with 25% growth"}
        ],
        "summary": "Slides refined for clarity and impact",
    }

    # Mock tag chat response
    mock_service.process_tag_chat.return_value = {
        "tag_updates": [
            {"tag_id": "revenue", "new_value": "$1.2M", "confidence": 0.95}
        ],
        "summary": "Updated revenue tag based on document analysis",
    }

    # Patch all LLM functions that routes call directly
    tag_chat_response = {
        "tag_updates": [
            {"tag_id": "revenue", "new_value": "$1.2M", "confidence": 0.95}
        ],
        "summary": "Updated revenue tag based on document analysis",
    }

    refine_response = {
        "refinements": [
            {"title": "Q1 Results", "content": "Strong performance with 25% growth"}
        ],
        "summary": "Slides refined for clarity and impact",
    }

    with (
        patch("llm._get_llm_service", return_value=mock_service),
        patch("llm.tag_chat_llm", return_value=tag_chat_response) as mock_tag_chat,
        patch(
            "llm.autocomplete_llm", return_value=["Revenue: $1M", "Growth: 25%"]
        ) as mock_autocomplete,
        patch("llm.refine_slides_llm", return_value=refine_response) as mock_refine,
    ):
        # Map mock methods to service-like attributes for test assertions
        mock_service.process_tag_chat = mock_tag_chat
        mock_service.autocomplete_table = (
            mock_autocomplete  # Alias for autocomplete_llm
        )
        mock_service.refine_slides = mock_refine  # Alias for refine_slides_llm
        yield mock_service


@pytest.fixture
def sample_conversation_data():
    """Sample data for conversation tests."""
    return {
        "title": "Integration Test Conversation",
        "messages": [
            {"content": "Hello, I need help with financial analysis", "role": "user"},
            {"content": "I can help you analyze financial data", "role": "assistant"},
        ],
    }


@pytest.fixture
def sample_tag_data():
    """Sample data for tag processing tests."""
    return {
        "tags": [
            {
                "id": "revenue_2024",
                "label": "Revenue 2024",
                "value": "$950K",
                "type": "currency",
                "slideMetadata": {"slideNumber": 1, "location": "top-right"},
            },
            {
                "id": "growth_rate",
                "label": "Growth Rate",
                "value": "22%",
                "type": "percentage",
                "slideMetadata": {"slideNumber": 2, "location": "center"},
            },
        ],
        "user_text": "Update the financial metrics based on Q4 results",
        "linked_files": [
            {
                "id": "q4_report",
                "name": "Q4_Financial_Report.pdf",
                "gcsUrl": "https://storage.googleapis.com/fin-llm/user123/q4_report.pdf",
            }
        ],
    }


@pytest.fixture
def sample_file_data():
    """Sample file for upload tests."""
    return {
        "filename": "test_document.pdf",
        "content_type": "application/pdf",
        "content": b"%PDF-1.4\nSample PDF content for testing",
    }


@pytest.fixture
def temp_file():
    """Create a temporary file for testing."""
    with tempfile.NamedTemporaryFile(delete=False, suffix=".pdf") as f:
        f.write(b"%PDF-1.4\nSample PDF content for testing")
        temp_path = f.name

    yield temp_path

    # Cleanup
    if os.path.exists(temp_path):
        os.unlink(temp_path)
