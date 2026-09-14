"""
Unit tests for core API routes.
Tests autocomplete, text refinement endpoints, and health checks.
"""

import base64
import json
import os
import sys
import tempfile
from unittest.mock import Mock, patch

import pytest

# Add the parent directory to the path to import the module
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from flask import Flask

from routes.api_routes import api_bp


class TestAPIRoutesSetup:
    """Test API routes setup and blueprint configuration."""

    def setup_method(self):
        """Set up test client before each test."""
        self.app = Flask(__name__)
        self.app.register_blueprint(api_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    def test_blueprint_registration(self):
        """Test that the blueprint is properly registered."""
        assert "api" in self.app.blueprints

    def test_blueprint_name(self):
        """Test that the blueprint has the correct name."""
        blueprint = self.app.blueprints["api"]
        assert blueprint.name == "api"


class TestHealthEndpoints:
    """Test health check endpoints."""

    def setup_method(self):
        """Set up test client before each test."""
        self.app = Flask(__name__)
        self.app.register_blueprint(api_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    def test_healthz_endpoint(self):
        """Test basic health check endpoint."""
        response = self.client.get("/healthz")

        assert response.status_code == 200
        data = json.loads(response.data)
        assert data["status"] == "ok"

    def test_healthz_protected_success(self):
        """Test protected health check with valid auth (ephemeral mode allows anonymous)."""
        # In ephemeral environment (set by conftest.py), anonymous access is allowed
        response = self.client.get("/healthz-protected")

        assert response.status_code == 200
        data = json.loads(response.data)
        assert data["status"] == "ok"

    def test_healthz_protected_with_basic_auth(self):
        """Test protected health check with basic auth."""
        credentials = base64.b64encode(b"admin:changeme").decode("utf-8")

        response = self.client.get(
            "/healthz-protected", headers={"Authorization": f"Basic {credentials}"}
        )

        assert response.status_code == 200
        data = json.loads(response.data)
        assert data["status"] == "ok"


class TestAutocompleteEndpoint:
    """Test the autocomplete endpoint."""

    def setup_method(self):
        """Set up test client before each test."""
        self.app = Flask(__name__)
        self.app.register_blueprint(api_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    @patch("routes.api_routes.log_structured")
    @patch("llm.autocomplete_llm")
    def test_autocomplete_json_request_success(self, mock_llm, mock_log):
        """Test autocomplete endpoint with JSON request."""
        mock_llm.return_value = ["suggestion 1", "suggestion 2"]

        data = {
            "table_context": [["Header1", "Header2"], ["Data1", "Data2"]],
            "mode": "text",
            "user_text": "Complete this table",
        }

        response = self.client.post(
            "/autocomplete", data=json.dumps(data), content_type="application/json"
        )

        assert response.status_code == 200
        result = json.loads(response.data)
        assert result == ["suggestion 1", "suggestion 2"]

        # Verify LLM was called with expected args
        mock_llm.assert_called_once()
        call_args = mock_llm.call_args
        assert call_args[0][0] == data["table_context"]
        assert call_args[0][1] == data["mode"]
        assert call_args[0][2] == data["user_text"]

    @patch("routes.api_routes.log_structured")
    @patch("llm.autocomplete_llm")
    def test_autocomplete_string_response_conversion(self, mock_llm, mock_log):
        """Test autocomplete endpoint converting string response to list."""
        mock_llm.return_value = "single suggestion"  # String instead of list

        data = {"table_context": [["Header1", "Header2"]], "mode": "text"}

        response = self.client.post(
            "/autocomplete", data=json.dumps(data), content_type="application/json"
        )

        assert response.status_code == 200
        result = json.loads(response.data)
        assert result == ["single suggestion"]  # Should be converted to list

    @patch("routes.api_routes.log_structured")
    @patch("llm.autocomplete_llm")
    def test_autocomplete_llm_error(self, mock_llm, mock_log):
        """Test autocomplete endpoint with LLM error."""
        mock_llm.side_effect = Exception("LLM processing error")

        data = {"table_context": []}

        response = self.client.post(
            "/autocomplete", data=json.dumps(data), content_type="application/json"
        )

        assert response.status_code == 500
        result = json.loads(response.data)
        assert "error" in result
        assert result["suggestions"] == []
        assert "LLM processing error" in result["error"]

    @patch("routes.api_routes.log_structured")
    @patch("llm.autocomplete_llm")
    def test_autocomplete_with_gcs_url(self, mock_llm, mock_log):
        """Test autocomplete endpoint with GCS URL."""
        mock_llm.return_value = ["result"]

        data = {"table_context": [], "gcs_url": "gs://bucket/file.pdf"}

        response = self.client.post(
            "/autocomplete", data=json.dumps(data), content_type="application/json"
        )

        assert response.status_code == 200
        # Verify LLM was called with gcs_url
        mock_llm.assert_called_once()
        call_kwargs = mock_llm.call_args[1]
        assert call_kwargs["gcs_url"] == "gs://bucket/file.pdf"

    @patch("routes.api_routes.log_structured")
    @patch("llm.autocomplete_llm")
    @patch("services.file_service.FileService")
    def test_autocomplete_with_file_upload(
        self, mock_file_service_class, mock_llm, mock_log
    ):
        """Test autocomplete endpoint with file upload."""
        mock_llm.return_value = ["result"]

        # Mock FileService
        mock_file_service = Mock()
        mock_file_service.process_uploaded_file.return_value = "/tmp/test_file.pdf"
        mock_file_service_class.return_value = mock_file_service

        data = {"table_context": json.dumps([["Header"]]), "mode": "text"}
        data_with_file = {
            **data,
            "file": (tempfile.NamedTemporaryFile(delete=False), "test.pdf"),
        }

        response = self.client.post(
            "/autocomplete", data=data_with_file, content_type="multipart/form-data"
        )

        assert response.status_code == 200
        mock_file_service.process_uploaded_file.assert_called_once()
        mock_llm.assert_called_once()


class TestTextRefineEndpoint:
    """Test the text refinement endpoint."""

    def setup_method(self):
        """Set up test client before each test."""
        self.app = Flask(__name__)
        self.app.register_blueprint(api_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    @patch("routes.api_routes.log_structured")
    @patch("llm.refine_slides_llm")
    def test_text_refine_json_request_success(self, mock_llm, mock_log):
        """Test text refinement endpoint with JSON request."""
        mock_llm.return_value = {
            "refinements": [{"text": "Refined text", "shape_id": "shape1"}],
            "summary": "Text was refined successfully",
        }

        data = {
            "slide_text": [{"text": "Original text", "shape_id": "shape1"}],
            "user_text": "Make it more professional",
        }

        response = self.client.post(
            "/text-refine", data=json.dumps(data), content_type="application/json"
        )

        assert response.status_code == 200
        result = json.loads(response.data)
        assert "refinements" in result
        assert "summary" in result
        assert len(result["refinements"]) == 1

        # Verify LLM was called with expected args
        mock_llm.assert_called_once()
        call_args = mock_llm.call_args
        assert call_args[0][0] == data["slide_text"]
        assert call_args[0][1] == data["user_text"]

    @patch("routes.api_routes.log_structured")
    @patch("llm.refine_slides_llm")
    def test_text_refine_llm_error(self, mock_llm, mock_log):
        """Test text refinement endpoint with LLM error."""
        mock_llm.side_effect = Exception("LLM refinement error")

        data = {"slide_text": []}

        response = self.client.post(
            "/text-refine", data=json.dumps(data), content_type="application/json"
        )

        assert response.status_code == 500
        result = json.loads(response.data)
        assert "error" in result
        assert result["refinements"] == []
        assert result["summary"] == ""
        assert "LLM refinement error" in result["error"]

    @patch("routes.api_routes.log_structured")
    @patch("llm.refine_slides_llm")
    def test_text_refine_with_gcs_url(self, mock_llm, mock_log):
        """Test text refinement endpoint with GCS URL."""
        mock_llm.return_value = {"refinements": [], "summary": ""}

        data = {"slide_text": [], "gcs_url": "gs://bucket/context.pdf"}

        response = self.client.post(
            "/text-refine", data=json.dumps(data), content_type="application/json"
        )

        assert response.status_code == 200
        # Verify LLM was called with gcs_url
        mock_llm.assert_called_once()
        call_kwargs = mock_llm.call_args[1]
        assert call_kwargs["gcs_url"] == "gs://bucket/context.pdf"


class TestAPIRoutesErrorHandling:
    """Test error handling and edge cases."""

    def setup_method(self):
        """Set up test client before each test."""
        self.app = Flask(__name__)
        self.app.register_blueprint(api_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    @patch("routes.api_routes.log_structured")
    @patch("llm.autocomplete_llm")
    def test_autocomplete_empty_request(self, mock_llm, mock_log):
        """Test autocomplete endpoint with empty request."""
        mock_llm.return_value = []

        response = self.client.post(
            "/autocomplete", data=json.dumps({}), content_type="application/json"
        )

        assert response.status_code == 200
        # LLM should be called with defaults
        mock_llm.assert_called_once()
        call_args = mock_llm.call_args
        assert call_args[0][0] == []  # table_context
        assert call_args[0][1] == "text"  # mode

    @patch("routes.api_routes.log_structured")
    @patch("llm.refine_slides_llm")
    def test_text_refine_empty_request(self, mock_llm, mock_log):
        """Test text refinement endpoint with empty request."""
        mock_llm.return_value = {"refinements": [], "summary": ""}

        response = self.client.post(
            "/text-refine", data=json.dumps({}), content_type="application/json"
        )

        assert response.status_code == 200
        # LLM should be called with defaults
        mock_llm.assert_called_once()
        call_args = mock_llm.call_args
        assert call_args[0][0] == []  # slide_text


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
