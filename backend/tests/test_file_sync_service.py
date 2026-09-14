"""
Tests for FileSyncService.
Tests the file sync functionality for OneDrive, SharePoint, and Google Drive.
"""

import sys
from unittest.mock import MagicMock, patch

import pytest

# Mock the auth services before importing file_sync_service
mock_ms_auth_service = MagicMock()
mock_ms_token_store = MagicMock()
mock_google_auth_service = MagicMock()
mock_google_token_store = MagicMock()

sys.modules["services.microsoft_auth_service"] = MagicMock(
    MicrosoftAuthService=mock_ms_auth_service, MicrosoftTokenStore=mock_ms_token_store
)
sys.modules["services.google_auth_service"] = MagicMock(
    GoogleAuthService=mock_google_auth_service, GoogleTokenStore=mock_google_token_store
)

from services.file_sync_service import FileSyncService


@pytest.fixture
def sync_service():
    """Create a FileSyncService instance."""
    return FileSyncService()


@pytest.fixture
def mock_db():
    """Create a mock Firestore database."""
    return MagicMock()


@pytest.fixture(autouse=True)
def reset_mocks():
    """Reset mocks before each test."""
    mock_ms_auth_service.reset_mock()
    mock_ms_token_store.reset_mock()
    mock_google_auth_service.reset_mock()
    mock_google_token_store.reset_mock()


class TestFileSyncServiceInit:
    """Tests for FileSyncService initialization."""

    def test_init(self, sync_service):
        """Test service initializes correctly."""
        assert sync_service.logger is not None


class TestSyncFromSource:
    """Tests for sync_from_source method."""

    def test_sync_unsupported_source_type(self, sync_service, mock_db):
        """Test that unsupported source types raise ValueError."""
        with pytest.raises(ValueError) as exc_info:
            sync_service.sync_from_source(
                user_workspace_id="ws123",
                file_id="file123",
                source_type="dropbox",
                source_url="https://dropbox.com/file",
                user_id="user123",
                db=mock_db,
            )
        assert "Unsupported source type" in str(exc_info.value)


class TestFetchFromOneDrive:
    """Tests for _fetch_from_onedrive method."""

    @patch.object(FileSyncService, "_get_microsoft_access_token")
    @patch("services.file_sync_service.requests")
    def test_fetch_by_item_id(
        self, mock_requests, mock_get_token, sync_service, mock_db
    ):
        """Test fetching OneDrive file by item ID."""
        mock_get_token.return_value = "test_access_token"

        # Mock metadata response
        mock_metadata_response = MagicMock()
        mock_metadata_response.status_code = 200
        mock_metadata_response.json.return_value = {
            "name": "test_file.xlsx",
            "file": {"mimeType": "application/vnd.ms-excel"},
        }

        # Mock download response
        mock_download_response = MagicMock()
        mock_download_response.status_code = 200
        mock_download_response.content = b"file content here"

        mock_requests.get.side_effect = [mock_metadata_response, mock_download_response]

        content, filename, content_type = sync_service._fetch_from_onedrive(
            "driveItem:item123", "user123", mock_db
        )

        assert content == b"file content here"
        assert filename == "test_file.xlsx"
        assert content_type == "application/vnd.ms-excel"

    @patch.object(FileSyncService, "_get_microsoft_access_token")
    @patch("services.file_sync_service.requests")
    def test_fetch_by_sharing_link(
        self, mock_requests, mock_get_token, sync_service, mock_db
    ):
        """Test fetching OneDrive file by sharing link."""
        mock_get_token.return_value = "test_access_token"

        # Mock resolve response
        mock_resolve_response = MagicMock()
        mock_resolve_response.status_code = 200
        mock_resolve_response.json.return_value = {
            "id": "resolved_item_id",
            "parentReference": {"driveId": "drive123"},
        }

        # Mock metadata response
        mock_metadata_response = MagicMock()
        mock_metadata_response.status_code = 200
        mock_metadata_response.json.return_value = {
            "name": "shared_file.docx",
            "file": {
                "mimeType": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            },
        }

        # Mock download response
        mock_download_response = MagicMock()
        mock_download_response.status_code = 200
        mock_download_response.content = b"shared file content"

        mock_requests.get.side_effect = [
            mock_resolve_response,
            mock_metadata_response,
            mock_download_response,
        ]

        content, filename, content_type = sync_service._fetch_from_onedrive(
            "https://onedrive.live.com/share/link", "user123", mock_db
        )

        assert content == b"shared file content"
        assert filename == "shared_file.docx"

    def test_fetch_unsupported_url_format(self, sync_service, mock_db):
        """Test that unsupported URL formats raise ValueError."""
        with patch.object(
            FileSyncService, "_get_microsoft_access_token", return_value="token"
        ):
            with pytest.raises(ValueError) as exc_info:
                sync_service._fetch_from_onedrive(
                    "invalid_url_format", "user123", mock_db
                )
            assert "Unsupported OneDrive source URL format" in str(exc_info.value)

    @patch.object(FileSyncService, "_get_microsoft_access_token")
    @patch("services.file_sync_service.requests")
    def test_fetch_metadata_failure(
        self, mock_requests, mock_get_token, sync_service, mock_db
    ):
        """Test handling of metadata fetch failure."""
        mock_get_token.return_value = "test_access_token"

        mock_response = MagicMock()
        mock_response.status_code = 404
        mock_response.text = "Not found"
        mock_requests.get.return_value = mock_response

        with pytest.raises(ValueError) as exc_info:
            sync_service._fetch_from_onedrive("driveItem:item123", "user123", mock_db)
        assert "Failed to get file metadata" in str(exc_info.value)


class TestFetchFromGDrive:
    """Tests for _fetch_from_gdrive method."""

    @patch.object(FileSyncService, "_get_google_access_token")
    @patch("services.file_sync_service.requests")
    def test_fetch_by_file_id(
        self, mock_requests, mock_get_token, sync_service, mock_db
    ):
        """Test fetching Google Drive file by file ID."""
        mock_get_token.return_value = "test_access_token"

        # Mock metadata response
        mock_metadata_response = MagicMock()
        mock_metadata_response.status_code = 200
        mock_metadata_response.json.return_value = {
            "name": "test_file.pdf",
            "mimeType": "application/pdf",
        }

        # Mock download response
        mock_download_response = MagicMock()
        mock_download_response.status_code = 200
        mock_download_response.content = b"pdf content"

        mock_requests.get.side_effect = [mock_metadata_response, mock_download_response]

        content, filename, content_type = sync_service._fetch_from_gdrive(
            "driveFile:abc123", "user123", mock_db
        )

        assert content == b"pdf content"
        assert filename == "test_file.pdf"
        assert content_type == "application/pdf"

    @patch.object(FileSyncService, "_get_google_access_token")
    @patch("services.file_sync_service.requests")
    def test_fetch_google_docs_export(
        self, mock_requests, mock_get_token, sync_service, mock_db
    ):
        """Test fetching and exporting Google Docs file."""
        mock_get_token.return_value = "test_access_token"

        # Mock metadata response for Google Doc
        mock_metadata_response = MagicMock()
        mock_metadata_response.status_code = 200
        mock_metadata_response.json.return_value = {
            "name": "My Document",
            "mimeType": "application/vnd.google-apps.document",
        }

        # Mock export response
        mock_export_response = MagicMock()
        mock_export_response.status_code = 200
        mock_export_response.content = b"exported docx content"

        mock_requests.get.side_effect = [mock_metadata_response, mock_export_response]

        content, filename, content_type = sync_service._fetch_from_gdrive(
            "driveFile:doc123", "user123", mock_db
        )

        assert content == b"exported docx content"
        assert filename == "My Document.docx"
        assert (
            content_type
            == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        )

    @patch.object(FileSyncService, "_get_google_access_token")
    @patch("services.file_sync_service.requests")
    def test_fetch_google_sheets_export(
        self, mock_requests, mock_get_token, sync_service, mock_db
    ):
        """Test fetching and exporting Google Sheets file."""
        mock_get_token.return_value = "test_access_token"

        # Mock metadata response for Google Sheet
        mock_metadata_response = MagicMock()
        mock_metadata_response.status_code = 200
        mock_metadata_response.json.return_value = {
            "name": "My Spreadsheet",
            "mimeType": "application/vnd.google-apps.spreadsheet",
        }

        # Mock export response
        mock_export_response = MagicMock()
        mock_export_response.status_code = 200
        mock_export_response.content = b"exported xlsx content"

        mock_requests.get.side_effect = [mock_metadata_response, mock_export_response]

        content, filename, content_type = sync_service._fetch_from_gdrive(
            "driveFile:sheet123", "user123", mock_db
        )

        assert content == b"exported xlsx content"
        assert filename == "My Spreadsheet.xlsx"
        assert (
            content_type
            == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        )


class TestExtractGDriveFileId:
    """Tests for _extract_gdrive_file_id method."""

    def test_extract_from_file_d_format(self, sync_service):
        """Test extracting file ID from /file/d/ format."""
        url = "https://drive.google.com/file/d/abc123xyz/view?usp=sharing"
        file_id = sync_service._extract_gdrive_file_id(url)
        assert file_id == "abc123xyz"

    def test_extract_from_open_format(self, sync_service):
        """Test extracting file ID from open?id= format."""
        url = "https://drive.google.com/open?id=xyz789abc"
        file_id = sync_service._extract_gdrive_file_id(url)
        assert file_id == "xyz789abc"

    def test_extract_from_docs_format(self, sync_service):
        """Test extracting file ID from Google Docs format."""
        url = "https://docs.google.com/document/d/doc123/edit"
        file_id = sync_service._extract_gdrive_file_id(url)
        assert file_id == "doc123"

    def test_extract_from_sheets_format(self, sync_service):
        """Test extracting file ID from Google Sheets format."""
        url = "https://docs.google.com/spreadsheets/d/sheet456/edit#gid=0"
        file_id = sync_service._extract_gdrive_file_id(url)
        assert file_id == "sheet456"

    def test_extract_returns_none_for_invalid(self, sync_service):
        """Test that invalid URLs return None."""
        url = "https://example.com/some/random/path"
        file_id = sync_service._extract_gdrive_file_id(url)
        assert file_id is None


class TestGetMicrosoftAccessToken:
    """Tests for _get_microsoft_access_token method."""

    @patch("services.file_sync_service.MicrosoftTokenStore", create=True)
    @patch("services.file_sync_service.MicrosoftAuthService", create=True)
    def test_get_token_success(
        self, mock_auth_class, mock_store_class, sync_service, mock_db
    ):
        """Test getting Microsoft access token successfully."""
        # Patch the imports that happen inside the method
        with patch.dict(
            "sys.modules",
            {
                "services.microsoft_auth_service": MagicMock(
                    MicrosoftAuthService=mock_auth_class,
                    MicrosoftTokenStore=mock_store_class,
                )
            },
        ):
            mock_store_instance = MagicMock()
            mock_store_instance.get_valid_access_token.return_value = "valid_token"
            mock_store_class.return_value = mock_store_instance

            token = sync_service._get_microsoft_access_token("user123", mock_db)

            assert token == "valid_token"

    @patch("services.file_sync_service.MicrosoftTokenStore", create=True)
    @patch("services.file_sync_service.MicrosoftAuthService", create=True)
    def test_get_token_not_connected(
        self, mock_auth_class, mock_store_class, sync_service, mock_db
    ):
        """Test error when Microsoft account not connected."""
        with patch.dict(
            "sys.modules",
            {
                "services.microsoft_auth_service": MagicMock(
                    MicrosoftAuthService=mock_auth_class,
                    MicrosoftTokenStore=mock_store_class,
                )
            },
        ):
            mock_store_instance = MagicMock()
            mock_store_instance.get_valid_access_token.return_value = None
            mock_store_class.return_value = mock_store_instance

            with pytest.raises(ValueError) as exc_info:
                sync_service._get_microsoft_access_token("user123", mock_db)
            assert "Microsoft account not connected" in str(exc_info.value)


class TestGetGoogleAccessToken:
    """Tests for _get_google_access_token method."""

    @patch("services.file_sync_service.GoogleTokenStore", create=True)
    @patch("services.file_sync_service.GoogleAuthService", create=True)
    def test_get_token_success(
        self, mock_auth_class, mock_store_class, sync_service, mock_db
    ):
        """Test getting Google access token successfully."""
        with patch.dict(
            "sys.modules",
            {
                "services.google_auth_service": MagicMock(
                    GoogleAuthService=mock_auth_class, GoogleTokenStore=mock_store_class
                )
            },
        ):
            mock_store_instance = MagicMock()
            mock_store_instance.get_valid_access_token.return_value = (
                "valid_google_token"
            )
            mock_store_class.return_value = mock_store_instance

            token = sync_service._get_google_access_token("user123", mock_db)

            assert token == "valid_google_token"

    @patch("services.file_sync_service.GoogleTokenStore", create=True)
    @patch("services.file_sync_service.GoogleAuthService", create=True)
    def test_get_token_not_connected(
        self, mock_auth_class, mock_store_class, sync_service, mock_db
    ):
        """Test error when Google account not connected."""
        with patch.dict(
            "sys.modules",
            {
                "services.google_auth_service": MagicMock(
                    GoogleAuthService=mock_auth_class, GoogleTokenStore=mock_store_class
                )
            },
        ):
            mock_store_instance = MagicMock()
            mock_store_instance.get_valid_access_token.return_value = None
            mock_store_class.return_value = mock_store_instance

            with pytest.raises(ValueError) as exc_info:
                sync_service._get_google_access_token("user123", mock_db)
            assert "Google account not connected" in str(exc_info.value)


class TestUploadToGCS:
    """Tests for _upload_to_gcs method."""

    @patch("services.file_sync_service.storage")
    def test_upload_success(self, mock_storage, sync_service):
        """Test successful upload to GCS."""
        mock_client = MagicMock()
        mock_bucket = MagicMock()
        mock_blob = MagicMock()

        mock_storage.Client.return_value = mock_client
        mock_client.bucket.return_value = mock_bucket
        mock_bucket.blob.return_value = mock_blob

        content = b"test content"
        filename = "test.xlsx"
        content_type = "application/vnd.ms-excel"
        user_id = "user123"

        url = sync_service._upload_to_gcs(content, filename, content_type, user_id)

        assert url.startswith("https://storage.googleapis.com/fin-llm/")
        assert user_id in url
        mock_blob.upload_from_string.assert_called_once_with(
            content, content_type=content_type
        )

    @patch("services.file_sync_service.storage")
    def test_upload_preserves_extension(self, mock_storage, sync_service):
        """Test that upload preserves file extension."""
        mock_client = MagicMock()
        mock_bucket = MagicMock()
        mock_blob = MagicMock()

        mock_storage.Client.return_value = mock_client
        mock_client.bucket.return_value = mock_bucket
        mock_bucket.blob.return_value = mock_blob

        url = sync_service._upload_to_gcs(
            b"content", "report.pdf", "application/pdf", "user123"
        )

        assert url.endswith(".pdf")


class TestSyncDeletesParsedData:
    """Tests that sync_from_source clears parsedData via DELETE_FIELD."""

    @patch("content_manager.crud.patch_file")
    @patch.object(FileSyncService, "_upload_to_gcs")
    @patch.object(FileSyncService, "_fetch_from_onedrive")
    def test_sync_includes_parsedData_delete_field(
        self, mock_fetch, mock_upload, mock_patch_file, sync_service, mock_db
    ):
        """Test that after sync, crud.patch_file is called with parsedData: DELETE_FIELD."""
        from google.cloud import firestore

        mock_fetch.return_value = (
            b"new content",
            "file.xlsx",
            "application/vnd.ms-excel",
        )
        mock_upload.return_value = (
            "https://storage.googleapis.com/fin-llm/user123/new.xlsx"
        )
        mock_patch_file.return_value = {"id": "file123", "url": "new_url"}

        sync_service.sync_from_source(
            user_workspace_id="ws123",
            file_id="file123",
            source_type="onedrive",
            source_url="driveItem:item123",
            user_id="user123",
            db=mock_db,
        )

        mock_patch_file.assert_called_once()
        update_data = mock_patch_file.call_args[0][3]
        assert update_data["parsedData"] is firestore.DELETE_FIELD

    @patch("content_manager.crud.patch_file")
    @patch.object(FileSyncService, "_upload_to_gcs")
    @patch.object(FileSyncService, "_fetch_from_onedrive")
    def test_sync_update_data_has_all_expected_keys(
        self, mock_fetch, mock_upload, mock_patch_file, sync_service, mock_db
    ):
        """Test that update dict includes url, size, replaced, and parsedData."""
        mock_fetch.return_value = (b"content", "file.xlsx", "application/vnd.ms-excel")
        mock_upload.return_value = (
            "https://storage.googleapis.com/fin-llm/user123/new.xlsx"
        )
        mock_patch_file.return_value = {"id": "file123"}

        sync_service.sync_from_source(
            user_workspace_id="ws123",
            file_id="file123",
            source_type="onedrive",
            source_url="driveItem:item123",
            user_id="user123",
            db=mock_db,
        )

        mock_patch_file.assert_called_once()
        update_data = mock_patch_file.call_args[0][3]
        assert "url" in update_data
        assert "size" in update_data
        assert "replaced" in update_data
        assert "parsedData" in update_data
