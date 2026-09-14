"""
File Sync Service for syncing files from cloud sources.
Handles fetching updated content from OneDrive, SharePoint, Google Drive, etc.
"""

import logging
import os
import uuid
from datetime import datetime
from typing import Any, Dict, Optional, Tuple

import requests
from google.cloud import firestore, storage

logger = logging.getLogger(__name__)


class FileSyncService:
    """Service for syncing files from cloud sources."""

    def __init__(self):
        self.logger = logging.getLogger(__name__)

    def sync_from_source(
        self,
        user_workspace_id: str,
        file_id: str,
        source_type: str,
        source_url: str,
        user_id: str,
        db: Any,
    ) -> Dict[str, Any]:
        """
        Sync a file from its cloud source.

        Args:
            user_workspace_id: The user workspace ID
            file_id: The file ID to update
            source_type: Type of source ('onedrive', 'sharepoint', 'gdrive')
            source_url: The source URL to fetch from
            user_id: The user ID for GCS path and token lookup
            db: Firestore database instance

        Returns:
            Updated file data

        Raises:
            ValueError: If source type is not supported
            Exception: If sync fails
        """

        # Fetch content from source based on type
        if source_type == "onedrive":
            content, filename, content_type = self._fetch_from_onedrive(
                source_url, user_id, db
            )
        elif source_type == "sharepoint":
            content, filename, content_type = self._fetch_from_sharepoint(
                source_url, user_id, db
            )
        elif source_type == "gdrive":
            content, filename, content_type = self._fetch_from_gdrive(
                source_url, user_id, db
            )
        else:
            raise ValueError(f"Unsupported source type: {source_type}")

        # Upload new content to GCS
        new_gcs_url = self._upload_to_gcs(content, filename, content_type, user_id)

        # Update file record in Firestore
        from content_manager import crud

        update_data = {
            "url": new_gcs_url,
            "size": len(content),
            "replaced": True,
            # Use DELETE_FIELD to completely remove parsedData from Firestore
            # This forces the backend to re-download and re-parse the new file content
            "parsedData": firestore.DELETE_FIELD,
        }

        updated_file = crud.patch_file(db, user_workspace_id, file_id, update_data)

        return updated_file

    def _get_microsoft_access_token(self, user_id: str, db: Any) -> str:
        """Get a valid Microsoft access token for the user."""
        from services.microsoft_auth_service import (
            MicrosoftAuthService,
            MicrosoftTokenStore,
        )

        auth_service = MicrosoftAuthService()
        token_store = MicrosoftTokenStore(db)

        access_token = token_store.get_valid_access_token(user_id, auth_service)
        if not access_token:
            raise ValueError(
                "Microsoft account not connected. Please connect your Microsoft account first."
            )

        return access_token

    def _fetch_from_onedrive(
        self, source_url: str, user_id: str, db: Any
    ) -> Tuple[bytes, str, str]:
        """
        Fetch file content from OneDrive using Microsoft Graph API.

        The source_url can be:
        - A Graph API item ID: "driveItem:ITEM_ID"
        - A sharing link URL that needs to be resolved

        Args:
            source_url: OneDrive file identifier or URL
            user_id: User ID for token lookup
            db: Firestore database instance

        Returns:
            Tuple of (content bytes, filename, content_type)
        """
        access_token = self._get_microsoft_access_token(user_id, db)

        headers = {
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json",
        }

        # Determine how to fetch based on source_url format
        if source_url.startswith("driveItem:"):
            # Direct item ID reference
            item_id = source_url.replace("driveItem:", "")
            metadata_url = f"https://graph.microsoft.com/v1.0/me/drive/items/{item_id}"
            download_url = (
                f"https://graph.microsoft.com/v1.0/me/drive/items/{item_id}/content"
            )
        elif source_url.startswith("https://"):
            # Sharing link - need to resolve it first
            # Encode the URL for the shares endpoint
            import base64

            encoded_url = (
                base64.urlsafe_b64encode(source_url.encode()).decode().rstrip("=")
            )
            share_id = f"u!{encoded_url}"

            # Get the drive item from the sharing link
            resolve_url = (
                f"https://graph.microsoft.com/v1.0/shares/{share_id}/driveItem"
            )
            resolve_response = requests.get(resolve_url, headers=headers)

            if resolve_response.status_code != 200:
                raise ValueError(
                    f"Failed to resolve OneDrive sharing link: {resolve_response.text}"
                )

            item_data = resolve_response.json()
            item_id = item_data.get("id")
            drive_id = item_data.get("parentReference", {}).get("driveId")

            if drive_id:
                metadata_url = f"https://graph.microsoft.com/v1.0/drives/{drive_id}/items/{item_id}"
                download_url = f"https://graph.microsoft.com/v1.0/drives/{drive_id}/items/{item_id}/content"
            else:
                metadata_url = (
                    f"https://graph.microsoft.com/v1.0/me/drive/items/{item_id}"
                )
                download_url = (
                    f"https://graph.microsoft.com/v1.0/me/drive/items/{item_id}/content"
                )
        else:
            raise ValueError(f"Unsupported OneDrive source URL format: {source_url}")

        # Get file metadata
        metadata_response = requests.get(metadata_url, headers=headers)
        if metadata_response.status_code != 200:
            raise ValueError(f"Failed to get file metadata: {metadata_response.text}")

        metadata = metadata_response.json()
        filename = metadata.get("name", "unknown_file")
        content_type = metadata.get("file", {}).get(
            "mimeType", "application/octet-stream"
        )

        # Download file content
        download_response = requests.get(download_url, headers=headers)
        if download_response.status_code != 200:
            raise ValueError(f"Failed to download file: {download_response.text}")

        content = download_response.content

        return content, filename, content_type

    def _fetch_from_sharepoint(
        self, source_url: str, user_id: str, db: Any
    ) -> Tuple[bytes, str, str]:
        """
        Fetch file content from SharePoint using Microsoft Graph API.

        SharePoint files can be accessed similarly to OneDrive through Graph API.

        Args:
            source_url: SharePoint file identifier or URL
            user_id: User ID for token lookup
            db: Firestore database instance

        Returns:
            Tuple of (content bytes, filename, content_type)
        """
        access_token = self._get_microsoft_access_token(user_id, db)

        headers = {
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json",
        }

        if source_url.startswith("siteItem:"):
            # Format: "siteItem:SITE_ID:ITEM_ID"
            parts = source_url.replace("siteItem:", "").split(":")
            if len(parts) != 2:
                raise ValueError(
                    "Invalid SharePoint item format. Expected 'siteItem:SITE_ID:ITEM_ID'"
                )

            site_id, item_id = parts
            metadata_url = f"https://graph.microsoft.com/v1.0/sites/{site_id}/drive/items/{item_id}"
            download_url = f"https://graph.microsoft.com/v1.0/sites/{site_id}/drive/items/{item_id}/content"
        elif source_url.startswith("https://"):
            # SharePoint sharing link - resolve similarly to OneDrive
            import base64

            encoded_url = (
                base64.urlsafe_b64encode(source_url.encode()).decode().rstrip("=")
            )
            share_id = f"u!{encoded_url}"

            resolve_url = (
                f"https://graph.microsoft.com/v1.0/shares/{share_id}/driveItem"
            )
            resolve_response = requests.get(resolve_url, headers=headers)

            if resolve_response.status_code != 200:
                raise ValueError(
                    f"Failed to resolve SharePoint sharing link: {resolve_response.text}"
                )

            item_data = resolve_response.json()
            item_id = item_data.get("id")
            drive_id = item_data.get("parentReference", {}).get("driveId")

            metadata_url = (
                f"https://graph.microsoft.com/v1.0/drives/{drive_id}/items/{item_id}"
            )
            download_url = f"https://graph.microsoft.com/v1.0/drives/{drive_id}/items/{item_id}/content"
        else:
            raise ValueError(f"Unsupported SharePoint source URL format: {source_url}")

        # Get file metadata
        metadata_response = requests.get(metadata_url, headers=headers)
        if metadata_response.status_code != 200:
            raise ValueError(
                f"Failed to get SharePoint file metadata: {metadata_response.text}"
            )

        metadata = metadata_response.json()
        filename = metadata.get("name", "unknown_file")
        content_type = metadata.get("file", {}).get(
            "mimeType", "application/octet-stream"
        )

        # Download file content
        download_response = requests.get(download_url, headers=headers)
        if download_response.status_code != 200:
            raise ValueError(
                f"Failed to download SharePoint file: {download_response.text}"
            )

        content = download_response.content

        return content, filename, content_type

    def _get_google_access_token(self, user_id: str, db: Any) -> str:
        """Get a valid Google access token for the user."""
        from services.google_auth_service import GoogleAuthService, GoogleTokenStore

        auth_service = GoogleAuthService()
        token_store = GoogleTokenStore(db)

        access_token = token_store.get_valid_access_token(user_id, auth_service)
        if not access_token:
            raise ValueError(
                "Google account not connected. Please connect your Google account first."
            )

        return access_token

    def _fetch_from_gdrive(
        self, source_url: str, user_id: str, db: Any
    ) -> Tuple[bytes, str, str]:
        """
        Fetch file content from Google Drive using Google Drive API.

        The source_url can be:
        - A Drive API file ID: "driveFile:FILE_ID"
        - A sharing link URL that needs to be resolved

        Args:
            source_url: Google Drive file identifier or URL
            user_id: User ID for token lookup
            db: Firestore database instance

        Returns:
            Tuple of (content bytes, filename, content_type)
        """
        access_token = self._get_google_access_token(user_id, db)

        headers = {
            "Authorization": f"Bearer {access_token}",
        }

        # Determine how to fetch based on source_url format
        if source_url.startswith("driveFile:"):
            # Direct file ID reference
            file_id = source_url.replace("driveFile:", "")
        elif source_url.startswith("https://drive.google.com/"):
            # Parse file ID from various Google Drive URL formats
            file_id = self._extract_gdrive_file_id(source_url)
            if not file_id:
                raise ValueError(
                    f"Could not extract file ID from Google Drive URL: {source_url}"
                )
        else:
            raise ValueError(
                f"Unsupported Google Drive source URL format: {source_url}"
            )

        # Get file metadata
        metadata_url = f"https://www.googleapis.com/drive/v3/files/{file_id}?fields=name,mimeType,size"
        metadata_response = requests.get(metadata_url, headers=headers)

        if metadata_response.status_code != 200:
            raise ValueError(f"Failed to get file metadata: {metadata_response.text}")

        metadata = metadata_response.json()
        filename = metadata.get("name", "unknown_file")
        content_type = metadata.get("mimeType", "application/octet-stream")

        # Check if this is a Google Workspace file (Docs, Sheets, Slides)
        # These need to be exported rather than downloaded
        google_workspace_types = {
            "application/vnd.google-apps.document": (
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                ".docx",
            ),
            "application/vnd.google-apps.spreadsheet": (
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                ".xlsx",
            ),
            "application/vnd.google-apps.presentation": (
                "application/vnd.openxmlformats-officedocument.presentationml.presentation",
                ".pptx",
            ),
        }

        if content_type in google_workspace_types:
            # Export Google Workspace file
            export_mime, ext = google_workspace_types[content_type]
            download_url = f"https://www.googleapis.com/drive/v3/files/{file_id}/export?mimeType={export_mime}"
            content_type = export_mime
            if not filename.endswith(ext):
                filename = filename + ext
        else:
            # Download regular file
            download_url = (
                f"https://www.googleapis.com/drive/v3/files/{file_id}?alt=media"
            )

        download_response = requests.get(download_url, headers=headers)

        if download_response.status_code != 200:
            raise ValueError(f"Failed to download file: {download_response.text}")

        content = download_response.content

        return content, filename, content_type

    def _extract_gdrive_file_id(self, url: str) -> Optional[str]:
        """Extract file ID from various Google Drive URL formats."""
        import re

        # Format: https://drive.google.com/file/d/FILE_ID/view
        match = re.search(r"/file/d/([a-zA-Z0-9_-]+)", url)
        if match:
            return match.group(1)

        # Format: https://drive.google.com/open?id=FILE_ID
        match = re.search(r"[?&]id=([a-zA-Z0-9_-]+)", url)
        if match:
            return match.group(1)

        # Format: https://docs.google.com/document/d/FILE_ID/edit
        # Also works for spreadsheets/presentation
        match = re.search(r"/d/([a-zA-Z0-9_-]+)", url)
        if match:
            return match.group(1)

        return None

    def _upload_to_gcs(
        self, content: bytes, filename: str, content_type: str, user_id: str
    ) -> str:
        """Upload file content to GCS and return the URL."""
        storage_client = storage.Client()
        bucket = storage_client.bucket(os.environ.get("GCS_BUCKET_NAME", "fin-llm"))

        # Generate unique filename
        file_extension = filename.split(".")[-1] if "." in filename else ""
        unique_filename = f"{user_id}/{uuid.uuid4()}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.{file_extension}"

        blob = bucket.blob(unique_filename)
        blob.upload_from_string(content, content_type=content_type)

        gcs_url = f"https://storage.googleapis.com/{os.environ.get('GCS_BUCKET_NAME', 'fin-llm')}/{unique_filename}"

        return gcs_url
