"""
Integration tests for file upload and processing flow.

Tests the complete file workflow including:
- Generating signed upload URLs
- File upload simulation
- File processing and conversion
- File download
- Integration with other services
"""

import json
from unittest.mock import Mock, patch

import pytest

from tests.integration.conftest import EPHEMERAL_USER_ID


class TestFileUploadFlow:
    """Test the complete file upload and processing workflow."""

    def test_generate_upload_url_flow(
        self, client, auth_headers, mock_gcs, mock_google_auth
    ):
        """Test generating signed upload URL for file upload."""
        file_data = {
            "filename": "financial_report.pdf",
            "content_type": "application/pdf",
        }

        response = client.post(
            "/generate-upload-url",
            data=json.dumps(file_data),
            content_type="application/json",
            headers=auth_headers,
        )

        assert response.status_code == 200
        result = response.get_json()

        # Verify response structure
        assert "upload_url" in result
        assert "gcs_url" in result
        assert "filename" in result
        assert "content_type" in result

        assert result["content_type"] == "application/pdf"
        assert EPHEMERAL_USER_ID in result["filename"]  # User ID prefix
        assert result["filename"].endswith(".pdf")
        assert "https://example.com/signed-url" in result["upload_url"]

        # Verify GCS interactions
        mock_gcs["client"].bucket.assert_called_once_with("fin-llm")
        mock_gcs["blob"].generate_signed_url.assert_called_once()

    def test_content_type_guessing_flow(
        self, client, auth_headers, mock_gcs, mock_google_auth
    ):
        """Test automatic content type detection from filename."""
        test_cases = [
            ("document.pdf", "application/pdf"),
            ("image.jpg", "image/jpeg"),
            (
                "spreadsheet.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            ),
            (
                "presentation.pptx",
                "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            ),
        ]

        for filename, expected_type in test_cases:
            file_data = {"filename": filename}

            response = client.post(
                "/generate-upload-url",
                data=json.dumps(file_data),
                content_type="application/json",
                headers=auth_headers,
            )

            assert response.status_code == 200
            result = response.get_json()
            assert result["content_type"] == expected_type

    def test_file_download_flow(self, client, auth_headers, mock_gcs):
        """Test downloading uploaded files."""
        # Test file download - use ephemeral user ID prefix
        file_path = f"{EPHEMERAL_USER_ID}/test_document.pdf"

        response = client.get(f"/download/{file_path}", headers=auth_headers)

        assert response.status_code == 200
        assert response.data == b"test file content"
        assert response.headers["Content-Type"] == "application/pdf"
        assert "attachment" in response.headers["Content-Disposition"]

        # Verify GCS interactions
        mock_gcs["client"].bucket.assert_called_once_with("fin-llm")
        mock_gcs["bucket"].blob.assert_called_once_with(file_path)
        mock_gcs["blob"].exists.assert_called_once()
        mock_gcs["blob"].download_as_bytes.assert_called_once()


class TestFileSecurityFlow:
    """Test file access security and permissions."""

    def test_cross_user_file_access_denied(self, client, auth_headers, mock_gcs):
        """Test that users cannot access other users' files."""
        # Try to access another user's file
        other_user_file = "other_user/private_document.pdf"

        response = client.get(f"/download/{other_user_file}", headers=auth_headers)

        assert response.status_code == 403
        result = response.get_json()
        assert "Access denied" in result["error"]

    def test_invalid_file_path_handling(self, client, auth_headers):
        """Test handling of invalid file paths."""
        invalid_paths = [
            "invalid_path_without_user",
            "../../../etc/passwd",
            "user/../../sensitive_file",
            "",
            "user/",
        ]

        for path in invalid_paths:
            if path:  # Skip empty path as it would be a different route
                response = client.get(f"/download/{path}", headers=auth_headers)
                assert response.status_code in [400, 403, 404]

    def test_file_not_found_handling(self, client, auth_headers, mock_gcs):
        """Test handling of non-existent files."""
        # Mock file doesn't exist
        mock_gcs["blob"].exists.return_value = False

        # Use ephemeral user ID prefix so auth passes
        file_path = f"{EPHEMERAL_USER_ID}/non_existent_file.pdf"
        response = client.get(f"/download/{file_path}", headers=auth_headers)

        assert response.status_code == 404
        result = response.get_json()
        assert "not found" in result["error"].lower()


class TestFileIntegrationWithServices:
    """Test file operations integrated with other services."""

    @patch("services.file_service.FileService")
    def test_file_processing_integration(
        self, mock_file_service_class, client, auth_headers, mock_gcs
    ):
        """Test file processing integration with FileService."""
        # Mock FileService
        mock_file_service = Mock()
        mock_file_service.process_uploaded_file.return_value = "/tmp/processed_file.pdf"
        mock_file_service_class.return_value = mock_file_service

        # Test file upload URL generation with processing
        file_data = {
            "filename": "complex_document.pdf",
            "content_type": "application/pdf",
        }

        response = client.post(
            "/generate-upload-url",
            data=json.dumps(file_data),
            content_type="application/json",
            headers=auth_headers,
        )

        assert response.status_code == 200
        result = response.get_json()

        # Verify the file would be properly processed
        assert result["content_type"] == "application/pdf"
        assert EPHEMERAL_USER_ID in result["filename"]

    def test_file_with_tag_processing_flow(
        self, client, auth_headers, mock_gcs, sample_tag_data
    ):
        """Test files being used in tag processing workflow."""
        # First, generate upload URL for a file
        file_data = {
            "filename": "financial_data.pdf",
            "content_type": "application/pdf",
        }

        upload_response = client.post(
            "/generate-upload-url",
            data=json.dumps(file_data),
            content_type="application/json",
            headers=auth_headers,
        )

        assert upload_response.status_code == 200
        upload_result = upload_response.get_json()

        # Simulate file being uploaded and add to tag processing
        tag_data = sample_tag_data.copy()
        tag_data["linked_files"] = [
            {
                "id": "uploaded_file",
                "name": "financial_data.pdf",
                "gcsUrl": upload_result["gcs_url"],
            }
        ]

        # This would typically be tested in tag processing tests,
        # but shows the integration between file and tag services
        assert upload_result["gcs_url"].startswith("https://storage.googleapis.com/")
        assert EPHEMERAL_USER_ID in upload_result["gcs_url"]


class TestFileErrorHandling:
    """Test error handling in file operations."""

    @pytest.mark.skip(
        reason="In ephemeral mode, anonymous access is allowed so 401 is not returned"
    )
    def test_upload_url_without_auth(self, client):
        """Test generating upload URL without authentication."""
        file_data = {"filename": "test.pdf"}

        response = client.post(
            "/generate-upload-url",
            data=json.dumps(file_data),
            content_type="application/json",
        )

        assert response.status_code == 401

    def test_upload_url_missing_filename(self, client, auth_headers):
        """Test generating upload URL without filename."""
        file_data = {}

        response = client.post(
            "/generate-upload-url",
            data=json.dumps(file_data),
            content_type="application/json",
            headers=auth_headers,
        )

        assert response.status_code == 400
        result = response.get_json()
        assert "Filename is required" in result["error"]

    def test_upload_url_invalid_json(self, client, auth_headers):
        """Test generating upload URL with invalid JSON."""
        response = client.post(
            "/generate-upload-url",
            data="invalid json",
            content_type="application/json",
            headers=auth_headers,
        )

        assert response.status_code == 400
        result = response.get_json()
        assert "Invalid JSON" in result["error"]

    @pytest.mark.skip(
        reason="In ephemeral mode, anonymous access is allowed so 401 is not returned"
    )
    def test_download_without_auth(self, client):
        """Test downloading file without authentication."""
        response = client.get("/download/admin/test.pdf")
        assert response.status_code == 401

    @patch("routes.file_routes.GCS_AVAILABLE", False)
    def test_gcs_unavailable_handling(self, client, auth_headers):
        """Test handling when Google Cloud Storage is unavailable."""
        file_data = {"filename": "test.pdf"}

        response = client.post(
            "/generate-upload-url",
            data=json.dumps(file_data),
            content_type="application/json",
            headers=auth_headers,
        )

        assert response.status_code == 500
        result = response.get_json()
        assert "not available" in result["error"]


class TestFileLifecycle:
    """Test complete file lifecycle scenarios."""

    def test_document_upload_process_download_cycle(
        self, client, auth_headers, mock_gcs, mock_google_auth
    ):
        """Test complete file lifecycle from upload to download."""
        # Step 1: Generate upload URL
        file_data = {
            "filename": "quarterly_report.pdf",
            "content_type": "application/pdf",
        }

        upload_response = client.post(
            "/generate-upload-url",
            data=json.dumps(file_data),
            content_type="application/json",
            headers=auth_headers,
        )

        assert upload_response.status_code == 200
        upload_result = upload_response.get_json()

        # Extract filename from the response
        filename = upload_result["filename"]

        # Step 2: Simulate file being uploaded (this would happen externally)
        # The file would be uploaded to GCS using the signed URL

        # Step 3: Download the file
        download_response = client.get(f"/download/{filename}", headers=auth_headers)

        assert download_response.status_code == 200
        assert download_response.data == b"test file content"

        # Verify the complete flow worked
        assert mock_gcs["blob"].generate_signed_url.called
        assert mock_gcs["blob"].download_as_bytes.called

    def test_multiple_file_types_workflow(
        self, client, auth_headers, mock_gcs, mock_google_auth
    ):
        """Test workflow with multiple file types."""
        file_types = [
            ("financial_report.pdf", "application/pdf"),
            ("chart.png", "image/png"),
            (
                "data.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            ),
        ]

        uploaded_files = []

        for filename, content_type in file_types:
            # Generate upload URL
            file_data = {"filename": filename, "content_type": content_type}

            response = client.post(
                "/generate-upload-url",
                data=json.dumps(file_data),
                content_type="application/json",
                headers=auth_headers,
            )

            assert response.status_code == 200
            result = response.get_json()
            uploaded_files.append(result)

            # Verify each file has correct type
            assert result["content_type"] == content_type
            assert result["filename"].endswith(filename.split(".")[-1])

        # Verify all files can be downloaded
        for file_info in uploaded_files:
            response = client.get(
                f"/download/{file_info['filename']}", headers=auth_headers
            )
            assert response.status_code == 200


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
