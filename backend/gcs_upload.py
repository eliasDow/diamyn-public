import os

from flask import Blueprint, jsonify, request
from google.cloud import storage
from werkzeug.utils import secure_filename

from middleware.auth import require_auth

gcs_bp = Blueprint("gcs_upload", __name__)

# Google Cloud Storage settings from environment variables
GCS_BUCKET_NAME = os.environ.get("GCS_BUCKET_NAME", "fin-llm")

# Lazy initialization of Google Cloud Storage client
_storage_client = None
_bucket = None


def get_storage_client():
    """Get or create the storage client (lazy initialization)."""
    global _storage_client
    if _storage_client is None:
        _storage_client = storage.Client()
    return _storage_client


def get_bucket():
    """Get or create the bucket (lazy initialization)."""
    global _bucket
    if _bucket is None:
        client = get_storage_client()
        _bucket = client.bucket(GCS_BUCKET_NAME)
    return _bucket


@gcs_bp.route("/gcs_upload", methods=["POST"])
@require_auth
def gcs_upload():
    if request.method == "POST":
        # Check if the post request has the file part
        if "files[]" not in request.files:
            return jsonify({"error": "No file part"}), 400

        files = request.files.getlist("files[]")

        if not files or files[0].filename == "":
            return jsonify({"error": "No selected file"}), 400

        uploaded_files = []
        for file in files:
            try:
                import uuid
                from datetime import datetime

                # Generate unique filename with timestamp
                original_filename = secure_filename(file.filename)
                file_extension = (
                    original_filename.split(".")[-1] if "." in original_filename else ""
                )
                unique_filename = f"{uuid.uuid4()}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.{file_extension}"

                blob = get_bucket().blob(unique_filename)

                # Upload the file to GCS
                blob.upload_from_file(file)

                # Use https URL instead of gs://
                gcs_url = f"https://storage.googleapis.com/{GCS_BUCKET_NAME}/{unique_filename}"
                uploaded_files.append(
                    {
                        "original_name": original_filename,
                        "gcs_url": gcs_url,
                        "filename": unique_filename,
                    }
                )

            except Exception as e:
                return jsonify(
                    {"error": f"Error uploading {file.filename} to GCS: {str(e)}"}
                ), 500

        return jsonify(
            {"message": "Files uploaded to GCS successfully", "files": uploaded_files}
        )

    return jsonify({"error": "Invalid request method"}), 400
