"""
Core API routes for autocomplete, text refinement, and tag processing.
Contains the main LLM-based processing endpoints.
"""

import json
import os

from flask import Blueprint, jsonify, request, send_from_directory
from flask_cors import cross_origin

from middleware.auth import get_user_id_from_auth, require_auth
from utils.logging import log_structured

# Create blueprint for core API routes
api_bp = Blueprint("api", __name__)

# Import test runner blueprint


@api_bp.route("/health", methods=["GET"])
@cross_origin(origins="*")
def health():
    """Health check endpoint."""
    return jsonify({"status": "ok"})


@api_bp.route("/healthz", methods=["GET"])
@cross_origin(origins="*")
def healthz():
    """Health check endpoint (alternative path)."""
    return jsonify({"status": "ok"})


@api_bp.route("/healthz-protected", methods=["GET"])
@cross_origin(origins="*")
@require_auth
def healthz_protected():
    """Protected health check endpoint."""
    return jsonify({"status": "ok"})


@api_bp.route("/mobile_test_interface.html", methods=["GET"])
@cross_origin(origins="*")
def mobile_test_interface():
    """Serve the mobile test interface HTML file. EPHEMERAL ENVIRONMENTS ONLY."""
    # Security check: Only allow in ephemeral environments
    if os.getenv("ENVIRONMENT") != "ephemeral":
        return jsonify(
            {"error": "Mobile test interface only available in ephemeral environments"}
        ), 403

    try:
        # Send the HTML file from the api directory
        return send_from_directory("/app", "mobile_test_interface.html")
    except FileNotFoundError:
        return jsonify({"error": "Mobile test interface not found"}), 404


@api_bp.route("/autocomplete", methods=["POST"])
@cross_origin(origins="*")
@require_auth
def autocomplete():
    """Table autocomplete endpoint using LLM."""

    # Accept both JSON and form-data (for file upload)
    if request.content_type and "multipart/form-data" in request.content_type:
        table_context = request.form.get("table_context")
        if table_context:
            table_context = json.loads(table_context)
        else:
            table_context = []
        mode = request.form.get("mode", "text")
        user_spec = request.form.get("user_text", None)
        file = request.files.get("file", None)
    else:
        data = request.get_json()
        table_context = data.get("table_context", [])
        mode = data.get("mode", "text")
        user_spec = data.get("user_text", None)
        file = None

    file_path = None
    filename = None
    gcs_url = None

    # Check for GCS URL in JSON payload (new approach)
    if not file and request.get_json():
        gcs_url = request.get_json().get("gcs_url")
    if file:
        filename = file.filename
        # Use FileService for consistent file processing
        from services.file_service import FileService

        file_service = FileService()
        file_path = file_service.process_uploaded_file(file.stream, filename)

    try:
        log_structured(
            "info",
            "Starting LLM autocomplete request",
            user_id=get_user_id_from_auth(),
            mode=mode,
            has_file=file_path is not None,
            has_gcs_url=gcs_url is not None,
        )

        from llm import autocomplete_llm

        # Get user_id for usage tracking
        user_id = get_user_id_from_auth() or "anonymous"
        suggestions = autocomplete_llm(
            table_context,
            mode,
            user_spec,
            file_path=file_path,
            gcs_url=gcs_url,
            user_id=user_id,
        )
        if isinstance(suggestions, str):
            suggestions = [suggestions]

        log_structured(
            "info",
            "LLM autocomplete completed successfully",
            user_id=get_user_id_from_auth(),
            suggestions_count=len(suggestions),
        )

    except Exception as e:
        log_structured(
            "error",
            "LLM autocomplete failed",
            user_id=get_user_id_from_auth(),
            error=str(e),
            error_type=type(e).__name__,
        )
        return jsonify({"error": str(e), "suggestions": []}), 500
    finally:
        if file_path:
            try:
                os.remove(file_path)
            except Exception:
                pass
    return jsonify(suggestions)


@api_bp.route("/text-refine", methods=["POST"])
@cross_origin(origins="*")
@require_auth
def refine_slides():
    """Slide text refinement endpoint using LLM."""

    # Accept both JSON and form-data (for file upload)
    if request.content_type and "multipart/form-data" in request.content_type:
        slide_text = request.form.get("slide_text")
        if slide_text:
            slide_text = json.loads(slide_text)
        else:
            slide_text = []
        user_text = request.form.get("user_text", None)
        file = request.files.get("file", None)
    else:
        data = request.get_json()
        slide_text = data.get("slide_text", [])
        user_text = data.get("user_text", None)
        file = None

    file_path = None
    filename = None
    gcs_url = None

    # Check for GCS URL in JSON payload (new approach)
    if not file and request.get_json():
        gcs_url = request.get_json().get("gcs_url")
    if file:
        filename = file.filename
        # Use FileService for consistent file processing
        from services.file_service import FileService

        file_service = FileService()
        file_path = file_service.process_uploaded_file(file.stream, filename)

    try:
        log_structured(
            "info",
            "Starting LLM slide refinement request",
            user_id=get_user_id_from_auth(),
            shapes_count=len(slide_text),
            has_file=file_path is not None,
            has_gcs_url=gcs_url is not None,
        )

        from llm import refine_slides_llm

        # Get user_id for usage tracking
        user_id = get_user_id_from_auth() or "anonymous"
        result = refine_slides_llm(
            slide_text, user_text, file_path=file_path, gcs_url=gcs_url, user_id=user_id
        )

        log_structured(
            "info",
            "LLM slide refinement completed successfully",
            user_id=get_user_id_from_auth(),
            refinements_count=len(result.get("refinements", [])),
        )

    except Exception as e:
        log_structured(
            "error",
            "LLM slide refinement failed",
            user_id=get_user_id_from_auth(),
            error=str(e),
            error_type=type(e).__name__,
        )
        return jsonify({"error": str(e), "refinements": [], "summary": ""}), 500
    finally:
        if file_path:
            try:
                os.remove(file_path)
            except Exception:
                pass
    return jsonify(result)
