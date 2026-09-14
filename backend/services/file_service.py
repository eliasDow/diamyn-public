"""
File Service for handling file operations.
Centralizes file upload, conversion, and cleanup operations.
"""

import io
import logging
import os
import tempfile
import urllib.parse
from typing import Any, Callable, Dict, Optional

import openpyxl
from google.cloud import storage
from google.genai import types

from utils.storage_paths import user_object
from xlsx_utils import xlsx_to_csv

from .event_types import (
    EventStage,
    SSEEvent,
    ToolCallManager,
    create_file_processing_tool_id,
)
from .tool_definitions import (
    create_tool_event_data,
    get_excel_conversion_tool,
    get_file_upload_tool,
)


class FileService:
    """Service class for handling file operations including upload, conversion, and cleanup."""

    def __init__(
        self, progress_callback: Optional[Callable[[Dict[str, Any]], None]] = None
    ):
        """Initialize the file service."""
        self.logger = logging.getLogger(__name__)
        self.excel_extensions = {".xlsx", ".xls", ".xlsm", ".xlsb"}
        self.progress_callback = progress_callback
        self.tool_manager = (
            ToolCallManager(progress_callback) if progress_callback else None
        )

    def _emit_progress(
        self, stage: EventStage, message: str, details: Optional[Dict[str, Any]] = None
    ):
        """
        Emit progress update if callback is configured.

        Args:
            stage: Current processing stage (EventStage enum)
            message: Human-readable message
            details: Optional additional details
        """
        if self.progress_callback:
            try:
                event = SSEEvent(stage=stage, message=message, details=details)
                self.progress_callback(event.to_dict())
            except Exception as e:
                self.logger.warning(f"Progress callback failed: {e}")

    def download_and_convert_gcs_file(
        self, gcs_url: str, user_id: str | None = None
    ) -> str:
        """
        Download file from GCS and convert Excel files to CSV for compatibility.

        Args:
            gcs_url: GCS URL in format https://storage.googleapis.com/bucket/path

        Returns:
            Path to temporary file (CSV for Excel files, original format for others)

        Raises:
            ValueError: If GCS URL format is invalid
            Exception: If download or conversion fails
        """

        # Single file processing tool that updates throughout
        file_processing_tool_id = create_file_processing_tool_id()
        if self.tool_manager:
            processing_data = create_tool_event_data(
                get_file_upload_tool(), "Processing file from cloud storage", {}
            )

            self.tool_manager.start_tool(
                tool_id=file_processing_tool_id,
                tool_name=processing_data["tool_name"],
                message="Processing file from cloud storage",
                details={},
                tool_category=processing_data["tool_category"],
                operation_type=processing_data["operation_type"],
                display=processing_data["display"],
            )

        # Parse GCS URL to extract bucket name and blob path
        if self.tool_manager:
            self.tool_manager.update_tool(
                file_processing_tool_id, "Parsing cloud storage URL", {}
            )

        bucket_name, blob_name = user_object(gcs_url, user_id)

        if self.tool_manager:
            self.tool_manager.update_tool(
                file_processing_tool_id, "Connecting to cloud storage", {}
            )

        # Initialize GCS client and get reference to the file
        storage_client = storage.Client()
        bucket = storage_client.bucket(bucket_name)
        blob = bucket.blob(blob_name)

        # Get file metadata for progress tracking
        try:
            blob.reload()  # Load blob metadata
            file_size = blob.size
            if self.tool_manager:
                self.tool_manager.update_tool(
                    file_processing_tool_id, "Loading file metadata", {}
                )
        except Exception as e:
            self.logger.warning(f"Could not load file metadata: {e}")
            file_size = None

        # Determine file extension and processing strategy
        file_extension = self._extract_file_extension(gcs_url)
        is_excel = file_extension in self.excel_extensions

        if self.tool_manager:
            self.tool_manager.update_tool(
                file_processing_tool_id,
                f"Downloading {'Excel' if is_excel else 'document'} file",
                {},
            )

        try:
            if is_excel:
                result = self._download_and_convert_excel_unified(
                    blob, file_size, file_processing_tool_id
                )
            else:
                result = self._download_file_directly_unified(
                    blob, file_extension, file_size, file_processing_tool_id
                )

            if self.tool_manager:
                self.tool_manager.complete_tool(
                    file_processing_tool_id, "File processing complete", {}
                )
            return result

        except Exception:
            if self.tool_manager:
                self.tool_manager.error_tool(
                    file_processing_tool_id, "File processing failed"
                )
            raise

    def process_uploaded_file(self, file_stream, filename: str) -> str:
        """
        Process an uploaded file, converting Excel to CSV if needed.

        Args:
            file_stream: File stream from upload
            filename: Original filename

        Returns:
            Path to temporary file
        """
        # Create tool call for file processing
        tool_id = create_file_processing_tool_id()

        if self.tool_manager:
            # Get enhanced tool data
            tool_data = create_tool_event_data(
                get_file_upload_tool(),
                f"Processing uploaded file: {filename}",
                {"filename": filename, "operation": "upload_processing"},
            )

            self.tool_manager.start_tool(
                tool_id=tool_id,
                tool_name=tool_data["tool_name"],
                message=f"Processing uploaded file: {filename}",
                details=tool_data["details"],
                tool_category=tool_data["tool_category"],
                operation_type=tool_data["operation_type"],
                display=tool_data["display"],
            )

        try:
            ext = os.path.splitext(filename)[1].lower()
            is_excel = ext in self.excel_extensions

            if self.tool_manager:
                self.tool_manager.update_tool(
                    tool_id=tool_id,
                    message=f"File type detected: {'Excel' if is_excel else 'Direct'} ({ext})",
                    details={
                        "is_excel": is_excel,
                        "extension": ext,
                        "filename": filename,
                    },
                )

            if is_excel:
                # Complete the upload tool
                if self.tool_manager:
                    self.tool_manager.complete_tool(
                        tool_id=tool_id,
                        message=f"File upload complete: {filename}",
                        details={"filename": filename, "file_type": "excel"},
                    )

                # Start Excel conversion tool
                conversion_tool_id = create_file_processing_tool_id()
                if self.tool_manager:
                    conversion_data = create_tool_event_data(
                        get_excel_conversion_tool(),
                        f"Converting {filename} to CSV format",
                        {"filename": filename, "operation": "excel_to_csv"},
                    )

                    self.tool_manager.start_tool(
                        tool_id=conversion_tool_id,
                        tool_name=conversion_data["tool_name"],
                        message=f"Converting {filename} to CSV format",
                        details=conversion_data["details"],
                        tool_category=conversion_data["tool_category"],
                        operation_type=conversion_data["operation_type"],
                        display=conversion_data["display"],
                    )

                csv_str = xlsx_to_csv(file_stream)

                if self.tool_manager:
                    self.tool_manager.update_tool(
                        tool_id=conversion_tool_id,
                        message="Writing converted CSV data to temporary file...",
                        details={"csv_size": len(csv_str)},
                    )

                tmp = tempfile.NamedTemporaryFile(
                    delete=False, suffix=".csv", mode="w", encoding="utf-8"
                )
                tmp.write(csv_str)
                tmp.flush()
                file_path = tmp.name
                tmp.close()

                if self.tool_manager:
                    self.tool_manager.complete_tool(
                        tool_id=conversion_tool_id,
                        message=f"Excel conversion complete: {os.path.basename(file_path)}",
                        details={"temp_path": file_path, "csv_size": len(csv_str)},
                    )

            else:
                # Save file as-is
                if self.tool_manager:
                    self.tool_manager.update_tool(
                        tool_id=tool_id,
                        message="Saving uploaded file to temporary location...",
                        details={"operation": "direct_save"},
                    )

                from werkzeug.utils import secure_filename

                tmp = tempfile.NamedTemporaryFile(
                    delete=False, suffix=secure_filename(filename)
                )
                file_stream.save(tmp)
                tmp.flush()
                file_path = tmp.name
                tmp.close()

                # Complete the upload tool for non-Excel files
                if self.tool_manager:
                    self.tool_manager.complete_tool(
                        tool_id=tool_id,
                        message=f"File processing complete: {os.path.basename(file_path)}",
                        details={
                            "original_filename": filename,
                            "temp_path": file_path,
                            "operation_type": "direct_save",
                        },
                    )

            return file_path

        except Exception as e:
            # Error in tool call - mark the current tool as failed
            if self.tool_manager:
                # Check if Excel conversion was in progress
                if is_excel and "conversion_tool_id" in locals():
                    self.tool_manager.error_tool(
                        conversion_tool_id, f"Excel conversion failed: {str(e)}"
                    )
                else:
                    self.tool_manager.error_tool(
                        tool_id, f"File processing failed: {str(e)}"
                    )
            raise

    def upload_to_gemini(self, file_path: str, llm_service) -> types.Content:
        """
        Upload a file to Gemini File API and clean up the temporary file.

        Args:
            file_path: Path to the local file to upload
            llm_service: LLM service instance for uploading

        Returns:
            Gemini file object that can be used in content parts
        """
        if not os.path.exists(file_path):
            raise FileNotFoundError(f"Temporary file not found: {file_path}")

        try:
            # Upload to Gemini
            gemini_file = llm_service.upload_file(file_path)

            return gemini_file
        finally:
            # Clean up temporary file
            self.cleanup_temp_file(file_path)

    def cleanup_temp_file(self, file_path: str) -> None:
        """
        Clean up a temporary file.

        Args:
            file_path: Path to file to delete
        """
        try:
            if os.path.exists(file_path):
                os.unlink(file_path)

        except Exception as e:
            self.logger.warning(f"Failed to clean up temporary file {file_path}: {e}")

    def _extract_file_extension(self, url: str) -> Optional[str]:
        """Extract file extension from URL."""
        parsed_url = urllib.parse.urlparse(url)
        path = parsed_url.path
        if "." in path:
            return "." + path.split(".")[-1].lower()
        return None

    def _download_and_convert_excel_unified(
        self, blob, file_size: Optional[int] = None, tool_id: str = None
    ) -> str:
        """Download Excel file and convert to CSV - unified with single tool updates."""
        if self.tool_manager and tool_id:
            self.tool_manager.update_tool(
                tool_id, "Analyzing Excel workbook structure", {}
            )

        # Download entire Excel file to memory
        excel_content = blob.download_as_bytes()

        if self.tool_manager and tool_id:
            self.tool_manager.update_tool(tool_id, "Loading Excel workbook", {})

        # Load workbook to check for multiple sheets
        wb = openpyxl.load_workbook(
            io.BytesIO(excel_content), read_only=True, data_only=True
        )
        sheet_names = wb.sheetnames

        if self.tool_manager and tool_id:
            self.tool_manager.update_tool(
                tool_id, f"Found {len(sheet_names)} worksheet(s)", {}
            )

        if self.tool_manager and tool_id:
            self.tool_manager.update_tool(tool_id, "Converting Excel to CSV format", {})

        # Handle multiple sheets with === SHEET: {name} === format
        if len(sheet_names) > 1:
            # Multiple sheets: combine all sheets with sheet name headers
            csv_parts = []
            for i, sheet_name in enumerate(sheet_names, 1):
                if self.tool_manager and tool_id:
                    self.tool_manager.update_tool(
                        tool_id, f"Processing sheet {i}/{len(sheet_names)}", {}
                    )

                csv_parts.append(f"=== SHEET: {sheet_name} ===")
                sheet_csv = xlsx_to_csv(io.BytesIO(excel_content), sheet_name)
                csv_parts.append(sheet_csv)
                csv_parts.append("")  # Empty line between sheets
            csv_content = "\n".join(csv_parts)
        else:
            # Single sheet: convert normally
            csv_content = xlsx_to_csv(io.BytesIO(excel_content))

        # Save CSV content to temporary file
        tmp_file = tempfile.NamedTemporaryFile(
            delete=False, suffix=".csv", mode="w", encoding="utf-8"
        )
        tmp_file.write(csv_content)
        temp_file_path = tmp_file.name
        tmp_file.close()

        return temp_file_path

    def _download_file_directly_unified(
        self,
        blob,
        file_extension: Optional[str],
        file_size: Optional[int] = None,
        tool_id: str = None,
    ) -> str:
        """Download non-Excel file directly - unified with single tool updates."""
        if self.tool_manager and tool_id:
            self.tool_manager.update_tool(tool_id, "Downloading file content", {})

        tmp_file = tempfile.NamedTemporaryFile(
            delete=False, suffix=file_extension or ".txt"
        )
        blob.download_to_file(tmp_file)
        temp_file_path = tmp_file.name
        tmp_file.close()

        if self.tool_manager and tool_id:
            self.tool_manager.update_tool(tool_id, "File download completed", {})

        return temp_file_path
