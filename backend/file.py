import os

from google.cloud import storage

# Use environment variable for bucket name
GCS_BUCKET_NAME = os.environ.get("GCS_BUCKET_NAME", "fin-llm")

# Initialize Google Cloud Storage client lazily
# Credentials are automatically detected from environment or service account
_storage_client = None
_bucket = None


def get_storage_client():
    global _storage_client
    if _storage_client is None:
        _storage_client = storage.Client()
    return _storage_client


def get_bucket():
    global _bucket
    if _bucket is None:
        _bucket = get_storage_client().bucket(GCS_BUCKET_NAME)
    return _bucket


def upload_file_to_gcs(file_path, file_name, user_id):
    """Upload under the caller's namespace and return a canonical source URL."""
    import uuid
    from pathlib import Path
    from urllib.parse import quote

    if not user_id or "/" in user_id:
        raise ValueError("Authenticated user is required for uploads")
    blob_name = f"{user_id}/{uuid.uuid4().hex}{Path(file_name).suffix}"
    blob = get_bucket().blob(blob_name)
    blob.upload_from_filename(file_path)
    return (
        f"https://storage.googleapis.com/{GCS_BUCKET_NAME}/{quote(blob_name, safe='/')}"
    )
