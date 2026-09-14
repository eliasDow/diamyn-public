"""
File upload and download routes.
Handles GCS file operations and signed URL generation.
"""

import logging
import mimetypes
import os
import re
import uuid
from datetime import datetime, timedelta, timezone

from flask import Blueprint, Response, jsonify, request
from flask_cors import cross_origin

from middleware.auth import get_user_id_from_auth, require_auth
from utils.storage_paths import user_object

logger = logging.getLogger(__name__)

# Lazy imports for Google Cloud
try:
    import google.auth
    import google.auth.transport.requests
    from google.cloud import storage

    GCS_AVAILABLE = True
except ImportError:
    storage = None
    GCS_AVAILABLE = False

# Create blueprint for file routes
file_bp = Blueprint("files", __name__)


@file_bp.route("/generate-upload-url", methods=["POST"])
@cross_origin(origins="*")
@require_auth
def generate_upload_url():
    """Generate a signed URL for file upload to GCS."""

    try:
        data = request.get_json()
    except Exception:
        return jsonify({"error": "Invalid JSON data"}), 400

    if not data or "filename" not in data:
        return jsonify({"error": "Filename is required"}), 400

    filename = data["filename"]
    provided_content_type = data.get("content_type")

    try:
        # Check user authentication first (before any Google Cloud operations)
        user_id = get_user_id_from_auth()
        if not user_id:
            return jsonify({"error": "Invalid authentication"}), 401

        if not GCS_AVAILABLE:
            return jsonify({"error": "Google Cloud services not available"}), 500

        # Use the content type provided by the frontend, fallback to mimetypes
        content_type = provided_content_type
        if not content_type:
            content_type, _ = mimetypes.guess_type(filename)
            if not content_type:
                content_type = "application/octet-stream"

        # Use service account credentials from GOOGLE_APPLICATION_CREDENTIALS
        try:
            credentials, project = google.auth.default()
        except Exception as auth_error:
            return jsonify(
                {
                    "error": f"Failed to generate upload URL: Google Cloud authentication failed - {str(auth_error)}"
                }
            ), 500

        client = storage.Client(credentials=credentials, project=project)
        bucket = client.bucket(os.environ.get("GCS_BUCKET_NAME", "fin-llm"))

        file_extension = filename.split(".")[-1] if "." in filename else ""
        unique_filename = f"{user_id}/{uuid.uuid4()}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.{file_extension}"

        blob = bucket.blob(unique_filename)

        expiration = datetime.now(timezone.utc) + timedelta(hours=1)

        # Generate signed URL - on Cloud Run with default compute credentials,
        # we need to use the IAM signBlob API by passing service_account_email
        signing_kwargs = {
            "version": "v4",
            "expiration": expiration,
            "method": "PUT",
            "content_type": content_type,
        }

        # Default compute credentials don't have sign_bytes, so use IAM API
        if not hasattr(credentials, "sign_bytes"):
            auth_request = google.auth.transport.requests.Request()
            credentials.refresh(auth_request)
            signing_kwargs["service_account_email"] = credentials.service_account_email
            signing_kwargs["access_token"] = credentials.token

        url = blob.generate_signed_url(**signing_kwargs)

        # Generate the final GCS URL
        gcs_url = f"https://storage.googleapis.com/{os.environ.get('GCS_BUCKET_NAME', 'fin-llm')}/{unique_filename}"
        return_object = {
            "upload_url": url,
            "gcs_url": gcs_url,
            "filename": unique_filename,
            "content_type": content_type,
        }

        return jsonify(return_object)

    except Exception as e:
        logger.error(f"Failed to generate upload URL: {str(e)}", exc_info=True)
        return jsonify({"error": f"Failed to generate upload URL: {str(e)}"}), 500


@file_bp.route("/parse-file", methods=["POST"])
@cross_origin(origins="*")
@require_auth
def parse_file():
    """
    Fetch a file from GCS and return its parsed content.
    For xlsx files, converts to CSV. For text files, returns raw content.
    """
    import io
    import os

    try:
        data = request.get_json()
    except Exception:
        return jsonify({"error": "Invalid JSON data"}), 400

    if not data or "gcs_url" not in data:
        return jsonify({"error": "gcs_url is required"}), 400

    gcs_url = data["gcs_url"]
    filename = data.get("filename", "")

    try:
        user_id = get_user_id_from_auth()
        if not user_id:
            return jsonify({"error": "Invalid authentication"}), 401

        if not GCS_AVAILABLE:
            return jsonify({"error": "Google Cloud services not available"}), 500

        try:
            bucket_name, blob_name = user_object(gcs_url, user_id)
        except ValueError:
            return jsonify({"error": "Invalid or unauthorized file reference"}), 403

        # Get credentials and create client
        credentials, project = google.auth.default()
        client = storage.Client(credentials=credentials, project=project)
        bucket = client.bucket(bucket_name)
        blob = bucket.blob(blob_name)

        # Check if blob exists
        if not blob.exists():
            return jsonify({"error": "File not found"}), 404

        # Download the file content
        file_content = blob.download_as_bytes()

        # Check if it's an Excel file that needs conversion
        excel_extensions = {".xlsx", ".xls", ".xlsm", ".xlsb"}
        file_ext = os.path.splitext(filename.lower())[1] if filename else ""

        # Also check blob name if filename not provided
        if not file_ext:
            file_ext = os.path.splitext(blob_name.lower())[1]

        parsed_data = None
        if file_ext in excel_extensions:
            # Convert Excel to CSV
            from xlsx_utils import xlsx_to_csv

            parsed_data = xlsx_to_csv(io.BytesIO(file_content))
        else:
            # Try to return as text
            try:
                parsed_data = file_content.decode("utf-8")
            except UnicodeDecodeError:
                return jsonify(
                    {
                        "error": "Could not decode file as text. Binary files are not supported for preview."
                    }
                ), 400

        return jsonify(
            {
                "parsedData": parsed_data,
                "filename": filename or blob_name,
                "size": len(file_content),
            }
        )

    except Exception as e:
        return jsonify({"error": f"Failed to parse file: {str(e)}"}), 500


@file_bp.route("/download/<path:file_path>")
@cross_origin(origins="*")
@require_auth
def download_file(file_path):
    """Download a file from GCS with access control."""

    try:
        if storage is None:
            return jsonify({"error": "Google Cloud storage not available"}), 500

        # Validate file path format (should be user_id/filename)
        if not re.match(r"^[^/]+/[^/]+$", file_path):
            return jsonify({"error": "Invalid file path"}), 400

        # Extract user from auth and verify access
        user_id = get_user_id_from_auth()
        if not user_id:
            return jsonify({"error": "Invalid authentication"}), 401

        # Check if user has access to this file (file should be under their user_id)
        if not file_path.startswith(f"{user_id}/"):
            return jsonify({"error": "Access denied"}), 403

        # Download file from GCS
        try:
            storage_client = storage.Client()
        except Exception:
            return jsonify({"error": "Google Cloud storage initialization failed"}), 500

        bucket = storage_client.bucket(os.environ.get("GCS_BUCKET_NAME", "fin-llm"))
        blob = bucket.blob(file_path)

        if not blob.exists():
            return jsonify({"error": "File not found"}), 404

        # Get file content and metadata
        file_content = blob.download_as_bytes()
        content_type = blob.content_type or "application/octet-stream"

        # Extract original filename from the path
        original_filename = file_path.split("/")[-1]

        response = Response(
            file_content,
            mimetype=content_type,
            headers={
                "Content-Disposition": f'attachment; filename="{original_filename}"',
                "Content-Length": len(file_content),
            },
        )

        return response

    except Exception as e:
        return jsonify({"error": f"Failed to download file: {str(e)}"}), 500
