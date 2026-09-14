"""
Tag processing routes for LLM-based content updates.
Handles both streaming and regular tag processing endpoints.
"""

import io
import json
import logging
import os

from flask import Blueprint, Response, jsonify, request
from flask_cors import cross_origin

from file import upload_file_to_gcs
from middleware.auth import get_user_id_from_auth, require_auth
from utils.logging import log_structured
from utils.storage_paths import user_object

logger = logging.getLogger(__name__)


# Create blueprint for tag routes
tag_bp = Blueprint("tags", __name__)


def fetch_and_parse_gcs_file(gcs_url: str, filename: str, user_id: str) -> str | None:
    """
    Fetch a file from GCS and parse it (convert xlsx to CSV if needed).

    Args:
        gcs_url: The GCS URL of the file
        filename: Original filename (used to determine file type)

    Returns:
        Parsed content as string (CSV for xlsx files, raw content otherwise)
    """
    try:
        import google.auth
        from google.cloud import storage

        from xlsx_utils import xlsx_to_csv

        bucket_name, blob_name = user_object(gcs_url, user_id)

        # Get credentials and create client
        credentials, project = google.auth.default()
        client = storage.Client(credentials=credentials, project=project)
        bucket = client.bucket(bucket_name)
        blob = bucket.blob(blob_name)

        # Download the file content
        file_content = blob.download_as_bytes()

        # Check if it's an Excel file that needs conversion
        excel_extensions = {".xlsx", ".xls", ".xlsm", ".xlsb"}
        file_ext = os.path.splitext(filename.lower())[1]

        if file_ext in excel_extensions:
            # Convert Excel to CSV
            csv_content = xlsx_to_csv(io.BytesIO(file_content))
            return csv_content
        else:
            # Return as text
            try:
                return file_content.decode("utf-8")
            except UnicodeDecodeError:
                return None

    except Exception:
        return None


def enrich_linked_files_with_parsed_data(linked_files: list, user_id: str) -> list:
    """
    For any linked files that don't have parsedData, fetch from GCS and parse.

    Args:
        linked_files: List of file entries with gcsUrl

    Returns:
        Updated list with parsedData populated where possible
    """
    for file_entry in linked_files:
        # Skip if already has parsedData
        if file_entry.get("parsedData"):
            continue

        gcs_url = file_entry.get("gcsUrl")
        filename = file_entry.get("name", "")

        if not gcs_url:
            continue

        parsed_data = fetch_and_parse_gcs_file(gcs_url, filename, user_id)

        if parsed_data:
            file_entry["parsedData"] = parsed_data

    return linked_files


@tag_bp.route("/tag-chat/stream", methods=["POST"])
@cross_origin(origins="*")
@require_auth
def tag_chat_stream():
    """SSE endpoint for tag-chat with progress updates."""
    # Parse request same as regular endpoint
    if request.content_type and "multipart/form-data" in request.content_type:
        user_text = request.form.get("user_text", None)
        action = request.form.get(
            "action", "add"
        )  # Default to 'add' for backward compatibility
        tags = request.form.get("tags")
        if tags:
            tags = json.loads(tags)
        else:
            tags = []
        linked_files = request.form.get("linked_files")
        if linked_files:
            linked_files = json.loads(linked_files)
        else:
            linked_files = []
        uploaded_file = request.files.get("file", None)
    else:
        data = request.get_json()
        if data is None:
            return jsonify({"error": "No data provided"}), 400
        user_text = data.get("user_text", None)
        action = data.get(
            "action", "add"
        )  # Default to 'add' for backward compatibility
        tags = data.get("tags", [])
        linked_files = data.get("linked_files", [])
        uploaded_file = None

    # Process uploaded file if provided
    if uploaded_file:
        filename = uploaded_file.filename
        from services.file_service import FileService

        file_service = FileService()
        file_path = file_service.process_uploaded_file(uploaded_file.stream, filename)

        # Read the parsed content (CSV for xlsx files)
        parsed_data = None
        try:
            with open(file_path, "r", encoding="utf-8") as f:
                parsed_data = f.read()
        except Exception as e:
            log_structured(
                "warning",
                "Failed to read parsed file content",
                user_id=get_user_id_from_auth(),
                error=str(e),
            )

        try:
            gcs_result = upload_file_to_gcs(
                file_path, filename, get_user_id_from_auth()
            )
            file_entry = {
                "id": f"uploaded_{filename}",
                "name": filename,
                "gcsUrl": gcs_result.get("gcs_url")
                if isinstance(gcs_result, dict)
                else str(gcs_result),
            }
            # Include parsed data if available
            if parsed_data:
                file_entry["parsedData"] = parsed_data
            linked_files.append(file_entry)
        except Exception as e:
            log_structured(
                "warning",
                "Failed to upload file to GCS",
                user_id=get_user_id_from_auth(),
                error=str(e),
            )
        finally:
            try:
                os.remove(file_path)
            except Exception:
                pass

    # No validation needed - empty tags are allowed

    # Enrich linked files with parsed data if not already present
    if linked_files:
        linked_files = enrich_linked_files_with_parsed_data(
            linked_files, get_user_id_from_auth()
        )

    # Capture user_id in main thread before starting background thread
    current_user_id = get_user_id_from_auth() or "anonymous"

    from llm import tag_chat_llm
    from services.streaming import ProgressStream

    stream = ProgressStream(
        lambda publish: tag_chat_llm(
            tags,
            user_text,
            linked_files,
            progress_callback=publish,
            action=action,
            user_id=current_user_id,
        )
    )
    if not stream.start():
        return jsonify(
            {"error": "All processing slots are busy. Please try again shortly."}
        ), 429
    return Response(
        stream.events(),
        mimetype="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@tag_bp.route("/tag-chat", methods=["POST"])
@cross_origin(origins="*")
@require_auth
def tag_chat():
    """Regular tag-chat endpoint without streaming."""

    # Accept both JSON and form-data (for file upload)
    if request.content_type and "multipart/form-data" in request.content_type:
        user_text = request.form.get("user_text", None)
        action = request.form.get(
            "action", "add"
        )  # Default to 'add' for backward compatibility
        tags = request.form.get("tags")
        if tags:
            tags = json.loads(tags)
        else:
            tags = []
        linked_files = request.form.get("linked_files")
        if linked_files:
            linked_files = json.loads(linked_files)
        else:
            linked_files = []
        uploaded_file = request.files.get("file", None)
    else:
        data = request.get_json()
        if data is None:
            return jsonify({"error": "No data provided"}), 400
        user_text = data.get("user_text", None)
        action = data.get(
            "action", "add"
        )  # Default to 'add' for backward compatibility
        tags = data.get("tags", [])
        linked_files = data.get("linked_files", [])
        uploaded_file = None

    # Process uploaded file if provided
    if uploaded_file:
        filename = uploaded_file.filename
        from services.file_service import FileService

        # Note: Regular endpoint doesn't have progress_callback, so use basic FileService
        file_service = FileService()

        try:
            file_path = file_service.process_uploaded_file(
                uploaded_file.stream, filename
            )
        except Exception as e:
            log_structured(
                "error",
                "Failed to process uploaded file",
                user_id=get_user_id_from_auth(),
                filename=filename,
                error=str(e),
            )
            return jsonify({"error": f"Failed to process uploaded file: {str(e)}"}), 500

        # Read the parsed content (CSV for xlsx files)
        parsed_data = None
        try:
            with open(file_path, "r", encoding="utf-8") as f:
                parsed_data = f.read()
        except Exception as e:
            log_structured(
                "warning",
                "Failed to read parsed file content",
                user_id=get_user_id_from_auth(),
                error=str(e),
            )

        try:
            gcs_result = upload_file_to_gcs(
                file_path, filename, get_user_id_from_auth()
            )
            file_entry = {
                "id": f"uploaded_{filename}",
                "name": filename,
                "gcsUrl": gcs_result.get("gcs_url")
                if isinstance(gcs_result, dict)
                else str(gcs_result),
            }
            # Include parsed data if available
            if parsed_data:
                file_entry["parsedData"] = parsed_data
            linked_files.append(file_entry)
        except Exception as e:
            log_structured(
                "warning",
                "Failed to upload file to GCS",
                user_id=get_user_id_from_auth(),
                error=str(e),
            )
        finally:
            try:
                os.remove(file_path)
            except Exception:
                pass

    # No validation needed - empty tags are allowed

    # Enrich linked files with parsed data if not already present
    if linked_files:
        linked_files = enrich_linked_files_with_parsed_data(
            linked_files, get_user_id_from_auth()
        )

    try:
        log_structured(
            "info",
            "Starting LLM tag chat request",
            user_id=get_user_id_from_auth(),
            tags_count=len(tags),
            linked_files_count=len(linked_files),
        )

        from llm import tag_chat_llm

        # Get user_id for usage tracking
        user_id = get_user_id_from_auth() or "anonymous"
        result = tag_chat_llm(
            tags, user_text, linked_files, action=action, user_id=user_id
        )

        # Check if result contains error (no updates found scenario)
        if result.get("error") and not result.get("updated_tags"):
            log_structured(
                "info",
                "LLM tag chat completed with no updates found",
                user_id=get_user_id_from_auth(),
                error_message=result["error"],
            )
            return jsonify(
                result
            ), 422  # Unprocessable Entity - valid request but couldn't process

        log_structured(
            "info",
            "LLM tag chat completed successfully",
            user_id=get_user_id_from_auth(),
            updated_tags_count=len(result.get("updated_tags", [])),
        )

    except Exception as e:
        log_structured(
            "error",
            "LLM tag chat failed",
            user_id=get_user_id_from_auth(),
            error=str(e),
            error_type=type(e).__name__,
        )
        return jsonify({"error": str(e), "updated_tags": []}), 500

    return jsonify(result)


@tag_bp.route("/tag-chat/continue", methods=["POST"])
@cross_origin(origins="*")
@require_auth
def tag_chat_continue():
    """
    Continue a chart update after user answers a clarifying question.

    This endpoint is called when the frontend receives a responseType='question'
    and the user clicks one of the option buttons to answer.
    """
    data = request.get_json()
    if data is None:
        return jsonify({"error": "No data provided"}), 400

    # Required fields
    shape_id = data.get("shapeId")
    selected_option = data.get("selectedOption")  # The option label the user chose
    pending_shape_data = data.get("pendingShapeData")  # Original shape data
    linked_files = data.get("linked_files", [])
    tag_id = data.get("tagId")

    if not shape_id or not selected_option or not pending_shape_data:
        return jsonify(
            {
                "error": "Missing required fields: shapeId, selectedOption, pendingShapeData"
            }
        ), 400

    # Enrich linked files with parsed data if not already present
    if linked_files:
        linked_files = enrich_linked_files_with_parsed_data(
            linked_files, get_user_id_from_auth()
        )

    try:
        log_structured(
            "info",
            "Continuing chart update after question",
            user_id=get_user_id_from_auth(),
            shape_id=shape_id,
            selected_option=selected_option,
        )

        from services.tag_service import TagService

        # Get user_id for usage tracking
        user_id = get_user_id_from_auth() or "anonymous"

        # Process the chart with the user's answer
        with TagService() as tag_service:
            result = tag_service.continue_chart_update(
                shape_id=shape_id,
                selected_option=selected_option,
                pending_shape_data=pending_shape_data,
                linked_files=linked_files,
                tag_id=tag_id,
                user_id=user_id,
            )

        log_structured(
            "info",
            "Chart update continuation completed",
            user_id=get_user_id_from_auth(),
            success="error" not in result,
        )

        return jsonify(result)

    except Exception as e:
        log_structured(
            "error",
            "Chart update continuation failed",
            user_id=get_user_id_from_auth(),
            error=str(e),
            error_type=type(e).__name__,
        )
        return jsonify({"error": str(e), "updated_tags": []}), 500


@tag_bp.route("/tag-suggestions", methods=["POST"])
@cross_origin(origins="*")
@require_auth
def tag_suggestions():
    """Generate AI-powered message suggestions based on attached tags and files."""
    data = request.get_json()
    if data is None:
        return jsonify({"error": "No data provided"}), 400

    tags = data.get("tags", [])
    linked_files = data.get("linked_files", [])

    # Require at least one tag or file
    if not tags and not linked_files:
        return jsonify(
            {"error": "At least one tag or file is required", "suggestions": []}
        ), 400

    try:
        log_structured(
            "info",
            "Generating message suggestions",
            user_id=get_user_id_from_auth(),
            tags_count=len(tags),
            files_count=len(linked_files),
        )

        from services.suggestion_service import SuggestionService

        suggestion_service = SuggestionService()

        suggestions = suggestion_service.generate_suggestions(
            tags=tags, linked_files=linked_files
        )

        log_structured(
            "info",
            "Message suggestions generated successfully",
            user_id=get_user_id_from_auth(),
            suggestions_count=len(suggestions),
        )

        return jsonify({"suggestions": suggestions, "cached": False})

    except Exception as e:
        log_structured(
            "error",
            "Message suggestion generation failed",
            user_id=get_user_id_from_auth(),
            error=str(e),
            error_type=type(e).__name__,
        )
        return jsonify({"error": str(e), "suggestions": []}), 500
