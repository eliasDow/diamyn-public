"""
Unit tests for file upload and download routes.
Tests GCS file operations and signed URL generation.
"""

import json
import os
import sys
from datetime import datetime, timezone
from unittest.mock import Mock, patch

import pytest

# Add the parent directory to the path to import the module
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from flask import Flask

from routes.file_routes import file_bp


class TestFileRoutesSetup:
    """Test file routes setup and blueprint configuration."""

    def setup_method(self):
        """Set up test client before each test."""
        self.app = Flask(__name__)
        self.app.register_blueprint(file_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    def test_blueprint_registration(self):
        """Test that the blueprint is properly registered."""
        assert "files" in self.app.blueprints

    def test_blueprint_name(self):
        """Test that the blueprint has the correct name."""
        blueprint = self.app.blueprints["files"]
        assert blueprint.name == "files"


class TestGenerateUploadUrl:
    """Test generate upload URL endpoint."""

    def setup_method(self):
        """Set up test client before each test."""
        self.app = Flask(__name__)
        self.app.register_blueprint(file_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    @patch("routes.file_routes.require_auth")
    @patch("routes.file_routes.get_user_id_from_auth")
    @patch("routes.file_routes.google.auth.default")
    @patch("routes.file_routes.storage.Client")
    @patch("routes.file_routes.uuid.uuid4")
    @patch("routes.file_routes.datetime")
    def test_generate_upload_url_success(
        self,
        mock_datetime,
        mock_uuid,
        mock_storage_client,
        mock_auth_default,
        mock_get_user,
        mock_require_auth,
    ):
        """Test successful upload URL generation."""
        # Mock authentication
        mock_require_auth.return_value = None
        mock_get_user.return_value = "test_user"

        # Mock Google Cloud auth
        mock_credentials = Mock()
        mock_credentials.token = "mock_token"
        mock_auth_default.return_value = (mock_credentials, "project_id")

        # Mock storage client
        mock_client = Mock()
        mock_bucket = Mock()
        mock_blob = Mock()
        mock_storage_client.return_value = mock_client
        mock_client.bucket.return_value = mock_bucket
        mock_bucket.blob.return_value = mock_blob

        # Mock UUID and datetime
        mock_uuid.return_value = Mock()
        mock_uuid.return_value.__str__ = Mock(return_value="uuid123")
        mock_now = datetime(2025, 1, 15, 12, 0, 0, tzinfo=timezone.utc)
        mock_datetime.now.return_value = mock_now
        mock_datetime.strftime = datetime.strftime

        # Mock signed URL generation
        mock_blob.generate_signed_url.return_value = "https://signed-url.com"

        data = {"filename": "test.pdf", "content_type": "application/pdf"}

        response = self.client.post(
            "/generate-upload-url",
            data=json.dumps(data),
            content_type="application/json",
        )

        assert response.status_code == 200
        result = json.loads(response.data)
        assert "upload_url" in result
        assert "gcs_url" in result
        assert "filename" in result
        assert "content_type" in result
        assert result["content_type"] == "application/pdf"
        assert "test_user/" in result["filename"]

    @patch("routes.file_routes.require_auth")
    def test_generate_upload_url_auth_failure(self, mock_require_auth):
        """Test upload URL generation with auth failure."""
        from flask import Response

        self.client.environ_base.pop("HTTP_AUTHORIZATION", None)
        mock_require_auth.return_value = Response("Unauthorized", 401)

        data = {"filename": "test.pdf", "content_type": "application/pdf"}

        response = self.client.post(
            "/generate-upload-url",
            data=json.dumps(data),
            content_type="application/json",
        )

        assert response.status_code == 401

    @patch("routes.file_routes.require_auth")
    @patch("routes.file_routes.get_user_id_from_auth")
    def test_generate_upload_url_no_user_id(self, mock_get_user, mock_require_auth):
        """Test upload URL generation with no user ID."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = None

        data = {"filename": "test.pdf", "content_type": "application/pdf"}

        response = self.client.post(
            "/generate-upload-url",
            data=json.dumps(data),
            content_type="application/json",
        )

        assert response.status_code == 401
        result = json.loads(response.data)
        assert "error" in result
        assert "Invalid authentication" in result["error"]

    @patch("routes.file_routes.require_auth")
    @patch("routes.file_routes.get_user_id_from_auth")
    def test_generate_upload_url_missing_fields(self, mock_get_user, mock_require_auth):
        """Test upload URL generation with missing required fields."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = "test_user"

        # Missing filename
        data = {"content_type": "application/pdf"}

        response = self.client.post(
            "/generate-upload-url",
            data=json.dumps(data),
            content_type="application/json",
        )

        assert response.status_code == 400
        result = json.loads(response.data)
        assert "error" in result

    @patch("routes.file_routes.require_auth")
    @patch("routes.file_routes.get_user_id_from_auth")
    def test_generate_upload_url_empty_request(self, mock_get_user, mock_require_auth):
        """Test upload URL generation with empty request."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = "test_user"

        response = self.client.post(
            "/generate-upload-url", data="", content_type="application/json"
        )

        assert response.status_code == 400
        result = json.loads(response.data)
        assert "error" in result

    @patch("routes.file_routes.require_auth")
    @patch("routes.file_routes.get_user_id_from_auth")
    @patch("routes.file_routes.google.auth.default")
    def test_generate_upload_url_auth_error(
        self, mock_auth_default, mock_get_user, mock_require_auth
    ):
        """Test upload URL generation with Google auth error."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = "test_user"
        mock_auth_default.side_effect = Exception("Auth failed")

        data = {"filename": "test.pdf", "content_type": "application/pdf"}

        response = self.client.post(
            "/generate-upload-url",
            data=json.dumps(data),
            content_type="application/json",
        )

        assert response.status_code == 500
        result = json.loads(response.data)
        assert "error" in result
        assert "Failed to generate upload URL" in result["error"]

    @patch("routes.file_routes.require_auth")
    @patch("routes.file_routes.get_user_id_from_auth")
    @patch("routes.file_routes.google.auth.default")
    @patch("routes.file_routes.storage.Client")
    def test_generate_upload_url_filename_without_extension(
        self, mock_storage_client, mock_auth_default, mock_get_user, mock_require_auth
    ):
        """Test upload URL generation with filename without extension."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = "test_user"

        mock_credentials = Mock()
        mock_credentials.token = "mock_token"
        mock_auth_default.return_value = (mock_credentials, "project_id")

        mock_client = Mock()
        mock_bucket = Mock()
        mock_blob = Mock()
        mock_storage_client.return_value = mock_client
        mock_client.bucket.return_value = mock_bucket
        mock_bucket.blob.return_value = mock_blob
        mock_blob.generate_signed_url.return_value = "https://signed-url.com"

        data = {"filename": "testfile", "content_type": "text/plain"}  # No extension

        response = self.client.post(
            "/generate-upload-url",
            data=json.dumps(data),
            content_type="application/json",
        )

        assert response.status_code == 200
        result = json.loads(response.data)
        # Should handle files without extension gracefully
        assert result["filename"].endswith(".")  # Empty extension


class TestDownloadFile:
    """Test file download endpoint."""

    def setup_method(self):
        """Set up test client before each test."""
        self.app = Flask(__name__)
        self.app.register_blueprint(file_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    @patch("routes.file_routes.require_auth")
    def test_download_file_auth_failure(self, mock_require_auth):
        """Test file download with auth failure."""
        from flask import Response

        self.client.environ_base.pop("HTTP_AUTHORIZATION", None)
        mock_require_auth.return_value = Response("Unauthorized", 401)

        response = self.client.get("/download/test/file.pdf")

        assert response.status_code == 401

    def test_download_file_path_handling(self):
        """Test that download endpoint accepts various file path formats."""
        # Test with nested paths
        response = self.client.get("/download/user123/subfolder/file.pdf")
        # Should reach the handler (auth will fail but route matches)
        assert response.status_code != 404

        # Test with special characters
        response = self.client.get("/download/user_123/file-name.pdf")
        assert response.status_code != 404


class TestFileRoutesErrorHandling:
    """Test error handling and edge cases."""

    def setup_method(self):
        """Set up test client before each test."""
        self.app = Flask(__name__)
        self.app.register_blueprint(file_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    @patch("routes.file_routes.require_auth")
    @patch("routes.file_routes.get_user_id_from_auth")
    def test_generate_upload_url_invalid_json(self, mock_get_user, mock_require_auth):
        """Test upload URL generation with invalid JSON."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = "test_user"

        response = self.client.post(
            "/generate-upload-url", data="invalid json", content_type="application/json"
        )

        assert response.status_code == 400

    @patch("routes.file_routes.require_auth")
    @patch("routes.file_routes.get_user_id_from_auth")
    @patch("routes.file_routes.google.auth.default")
    @patch("routes.file_routes.storage.Client")
    def test_generate_upload_url_content_type_guessing(
        self, mock_storage_client, mock_auth_default, mock_get_user, mock_require_auth
    ):
        """Test upload URL generation with content type guessing."""
        mock_require_auth.return_value = None
        mock_get_user.return_value = "test_user"

        # Mock Google Cloud auth
        mock_credentials = Mock()
        mock_credentials.token = "mock_token"
        mock_auth_default.return_value = (mock_credentials, "project_id")

        # Mock storage client
        mock_client = Mock()
        mock_bucket = Mock()
        mock_blob = Mock()
        mock_storage_client.return_value = mock_client
        mock_client.bucket.return_value = mock_bucket
        mock_bucket.blob.return_value = mock_blob
        mock_blob.generate_signed_url.return_value = "https://signed-url.com"

        # Test without content_type - should guess from filename
        data = {"filename": "test.pdf"}  # No content_type

        response = self.client.post(
            "/generate-upload-url",
            data=json.dumps(data),
            content_type="application/json",
        )

        # Should succeed with guessed content type
        assert response.status_code == 200
        result = json.loads(response.data)
        assert "upload_url" in result
        assert "content_type" in result
        assert result["content_type"] == "application/pdf"  # Guessed from .pdf

    def test_route_coverage_basic(self):
        """Test basic route coverage for all endpoints."""
        # Test all endpoints exist (will fail auth but routes should be found)
        response = self.client.post("/generate-upload-url")
        assert response.status_code != 404

        response = self.client.get("/download/test.pdf")
        assert response.status_code != 404


class TestFileRoutesIntegration:
    """Test integration scenarios and realistic usage."""

    def setup_method(self):
        """Set up test client before each test."""
        self.app = Flask(__name__)
        self.app.register_blueprint(file_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    @patch("routes.file_routes.require_auth")
    @patch("routes.file_routes.get_user_id_from_auth")
    @patch("routes.file_routes.google.auth.default")
    @patch("routes.file_routes.storage.Client")
    def test_multiple_file_types_upload_url(
        self, mock_storage_client, mock_auth_default, mock_get_user, mock_require_auth
    ):
        """Test upload URL generation for different file types."""
        # Setup common mocks
        mock_require_auth.return_value = None
        mock_get_user.return_value = "test_user"

        mock_credentials = Mock()
        mock_credentials.token = "mock_token"
        mock_auth_default.return_value = (mock_credentials, "project_id")

        mock_client = Mock()
        mock_bucket = Mock()
        mock_blob = Mock()
        mock_storage_client.return_value = mock_client
        mock_client.bucket.return_value = mock_bucket
        mock_bucket.blob.return_value = mock_blob
        mock_blob.generate_signed_url.return_value = "https://signed-url.com"

        # Test different file types
        file_types = [
            ("document.pdf", "application/pdf"),
            ("image.jpg", "image/jpeg"),
            (
                "spreadsheet.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            ),
            ("text.txt", "text/plain"),
        ]

        for filename, content_type in file_types:
            data = {"filename": filename, "content_type": content_type}

            response = self.client.post(
                "/generate-upload-url",
                data=json.dumps(data),
                content_type="application/json",
            )

            assert response.status_code == 200
            result = json.loads(response.data)
            assert result["content_type"] == content_type
            assert result["filename"].startswith("test_user/")  # User ID preserved
            assert result["filename"].endswith(
                ".pdf" if filename.endswith(".pdf") else filename.split(".")[-1]
            )  # Extension preserved


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
