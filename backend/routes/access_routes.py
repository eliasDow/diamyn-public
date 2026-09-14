"""
ABOUTME: API routes for early access code management and validation.
ABOUTME: Provides endpoints for code validation, user access status, and admin management.
"""

import time

from flask import Blueprint, jsonify, request
from flask_cors import cross_origin

from middleware.admin_auth import require_admin
from middleware.auth import get_user_id_from_auth, require_auth
from services.access_code_service import access_code_service
from utils.logging import log_structured

# Create blueprint for access code routes
access_bp = Blueprint("access", __name__)

# Rate limiting for code validation (simple in-memory store)
_validation_attempts = {}
MAX_ATTEMPTS_PER_MINUTE = 5


def _check_rate_limit(user_id: str) -> bool:
    """Check if user is within rate limit for validation attempts."""
    now = time.time()
    minute_ago = now - 60

    # Clean old attempts
    if user_id in _validation_attempts:
        _validation_attempts[user_id] = [
            timestamp
            for timestamp in _validation_attempts[user_id]
            if timestamp > minute_ago
        ]
    else:
        _validation_attempts[user_id] = []

    # Check if under limit
    if len(_validation_attempts[user_id]) >= MAX_ATTEMPTS_PER_MINUTE:
        return False

    # Record this attempt
    _validation_attempts[user_id].append(now)
    return True


@access_bp.route("/access-codes/validate", methods=["POST"])
@cross_origin(origins="*")
@require_auth
def validate_access_code():
    """Validate and redeem an early access code."""

    user_id = get_user_id_from_auth()
    if not user_id:
        return jsonify({"error": "Unable to identify user"}), 400

    # Rate limiting
    if not _check_rate_limit(user_id):
        log_structured(
            "warning", "Access code validation rate limit exceeded", user_id=user_id
        )
        return jsonify(
            {"error": "Too many validation attempts. Please wait before trying again."}
        ), 429

    try:
        data = request.get_json()
        if not data or "code" not in data:
            return jsonify({"error": "Access code is required"}), 400

        code = data["code"]
        if not code or not isinstance(code, str):
            return jsonify({"error": "Invalid access code format"}), 400

        # Validate the code
        success, message = access_code_service.validate_access_code(code, user_id)

        if success:
            # Get user's updated access info
            access_info = access_code_service.get_user_access_info(user_id)

            # Format dates for JSON serialization
            if access_info.get("grantedAt") and hasattr(
                access_info["grantedAt"], "isoformat"
            ):
                access_info["grantedAt"] = access_info["grantedAt"].isoformat()

            return jsonify(
                {"success": True, "message": message, "accessInfo": access_info}
            )
        else:
            return jsonify({"success": False, "error": message}), 400

    except Exception as e:
        log_structured(
            "error",
            "Error in access code validation endpoint",
            user_id=user_id,
            error=str(e),
        )
        return jsonify({"error": "An unexpected error occurred"}), 500


@access_bp.route("/users/access-status", methods=["GET"])
@cross_origin(origins="*")
@require_auth
def get_user_access_status():
    """Get the current user's early access status."""

    user_id = get_user_id_from_auth()
    if not user_id:
        return jsonify({"error": "Unable to identify user"}), 400

    try:
        access_info = access_code_service.get_user_access_info(user_id)

        # Format dates for JSON serialization
        if access_info["grantedAt"]:
            access_info["grantedAt"] = access_info["grantedAt"].isoformat()

        return jsonify({"success": True, "accessInfo": access_info})

    except Exception as e:
        log_structured(
            "error", "Error getting user access status", user_id=user_id, error=str(e)
        )
        return jsonify({"error": "An unexpected error occurred"}), 500


# Admin endpoints (Firebase auth with admin role check)
@access_bp.route("/admin/access-codes", methods=["POST"])
@cross_origin(origins="*")
@require_admin
def create_access_codes():
    """Create new access codes (Admin only)."""

    try:
        data = request.get_json()
        count = data.get("count", 1)
        max_uses = data.get("maxUses", 1)
        expires_in_days = data.get("expiresInDays", 30)
        metadata = data.get("metadata", {})

        # Validate parameters
        if not isinstance(count, int) or count < 1 or count > 100:
            return jsonify({"error": "Count must be between 1 and 100"}), 400

        if not isinstance(max_uses, int) or max_uses < 1:
            return jsonify({"error": "Max uses must be at least 1"}), 400

        if not isinstance(expires_in_days, int) or expires_in_days < 1:
            return jsonify({"error": "Expiration days must be at least 1"}), 400

        # Create the codes
        created_codes = []
        for _ in range(count):
            code_doc = access_code_service.create_access_code(
                max_uses=max_uses, expires_in_days=expires_in_days, metadata=metadata
            )

            # Format for JSON response
            code_doc["createdAt"] = code_doc["createdAt"].isoformat()
            code_doc["expiresAt"] = code_doc["expiresAt"].isoformat()
            created_codes.append(code_doc)

        log_structured(
            "info",
            "Admin created access codes",
            count=count,
            max_uses=max_uses,
            expires_in_days=expires_in_days,
        )

        return jsonify(
            {
                "success": True,
                "message": f"Created {count} access codes",
                "codes": created_codes,
            }
        )

    except Exception as e:
        log_structured("error", "Error creating access codes", error=str(e))
        return jsonify({"error": "An unexpected error occurred"}), 500


@access_bp.route("/admin/access-codes", methods=["GET"])
@cross_origin(origins="*")
@require_admin
def list_access_codes():
    """List access codes (Admin only)."""

    try:
        # Get query parameters
        limit = min(int(request.args.get("limit", 50)), 100)
        status = request.args.get("status", None)

        codes = access_code_service.list_access_codes(limit=limit, status=status)

        # Format dates for JSON serialization
        for code in codes:
            if code.get("createdAt"):
                code["createdAt"] = code["createdAt"].isoformat()
            if code.get("expiresAt"):
                code["expiresAt"] = code["expiresAt"].isoformat()

        return jsonify({"success": True, "codes": codes, "count": len(codes)})

    except Exception as e:
        log_structured("error", "Error listing access codes", error=str(e))
        return jsonify({"error": "An unexpected error occurred"}), 500


@access_bp.route("/admin/access-codes/stats", methods=["GET"])
@cross_origin(origins="*")
@require_admin
def get_access_code_stats():
    """Get access code statistics (Admin only)."""

    try:
        stats = access_code_service.get_access_code_stats()

        return jsonify({"success": True, "stats": stats})

    except Exception as e:
        log_structured("error", "Error getting access code stats", error=str(e))
        return jsonify({"error": "An unexpected error occurred"}), 500
