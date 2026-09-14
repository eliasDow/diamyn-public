from flask import Blueprint, jsonify, request
from flask_cors import cross_origin

from firestore_client import firestore_client
from middleware.auth import get_user_id_from_auth, require_auth

from . import crud

content_manager_bp = Blueprint(
    "content_manager", __name__, url_prefix="/userWorkspaces"
)


def get_db():
    return firestore_client.db


# 1. FILES
@content_manager_bp.route("/<user_workspace_id>/files", methods=["GET"])
@cross_origin(origin="*")
@require_auth
def fetch_files(user_workspace_id):
    db = get_db()
    files = crud.fetch_files(db, user_workspace_id)
    return jsonify(files)


@content_manager_bp.route("/<user_workspace_id>/files", methods=["POST"])
@cross_origin(origin="*")
@require_auth
def register_file(user_workspace_id):
    db = get_db()
    file_data = request.get_json()
    file_id = crud.create_file(db, user_workspace_id, file_data)
    # Fetch and return the full file object
    file_ref = crud.get_files_ref(db, user_workspace_id).document(file_id)
    file_obj = file_ref.get().to_dict() or {}
    file_obj["id"] = file_id
    return jsonify(file_obj)


@content_manager_bp.route("/<user_workspace_id>/files/<file_id>", methods=["DELETE"])
@cross_origin(origin="*")
@require_auth
def delete_file(user_workspace_id, file_id):
    db = get_db()
    crud.delete_file(db, user_workspace_id, file_id)
    return jsonify({"success": True})


@content_manager_bp.route("/<user_workspace_id>/files/<file_id>", methods=["PATCH"])
@require_auth
def patch_file(user_workspace_id, file_id):
    db = get_db()
    update_data = request.get_json()
    updated_file = crud.patch_file(db, user_workspace_id, file_id, update_data)
    if not updated_file:
        return jsonify({"error": "No valid fields to update or file not found"}), 404
    return jsonify(updated_file)


@content_manager_bp.route("/<user_workspace_id>/files/<file_id>/sync", methods=["POST"])
@cross_origin(origin="*")
@require_auth
def sync_file(user_workspace_id, file_id):
    """
    Sync a file from its cloud source (OneDrive, SharePoint, Google Drive).
    Only works for files with sourceType != 'local'.
    """
    from services.file_sync_service import FileSyncService

    db = get_db()

    # Get the file
    file_data = crud.get_file(db, user_workspace_id, file_id)
    if not file_data:
        return jsonify({"error": "File not found"}), 404

    # Check if file has a cloud source
    source_type = file_data.get("sourceType")
    source_url = file_data.get("sourceUrl")

    if not source_type or source_type == "local":
        return jsonify(
            {"error": "File does not have a cloud source. Use Replace instead."}
        ), 400

    if not source_url:
        return jsonify({"error": "File source URL not found"}), 400

    try:
        # Get user ID for GCS path
        user_id = get_user_id_from_auth()

        # Sync the file from its source
        sync_service = FileSyncService()
        updated_file = sync_service.sync_from_source(
            user_workspace_id=user_workspace_id,
            file_id=file_id,
            source_type=source_type,
            source_url=source_url,
            user_id=user_id,
            db=db,
        )

        return jsonify(updated_file)
    except Exception as e:
        return jsonify({"error": f"Failed to sync file: {str(e)}"}), 500


# 2. TAGS
@content_manager_bp.route("/<user_workspace_id>/tags", methods=["GET"])
@require_auth
def fetch_tags(user_workspace_id):
    db = get_db()
    tags = crud.fetch_tags(db, user_workspace_id)
    return jsonify(tags)


@content_manager_bp.route("/<user_workspace_id>/tags", methods=["POST"])
@require_auth
def create_tag(user_workspace_id):
    db = get_db()
    tag_data = request.get_json()

    # Validate and filter allowed fields - now including PowerPoint content fields
    allowed_fields = {
        "name",
        "label",
        "color",
        "fileIds",
        "content",
        "source",
        "createdAt",
        "slideMetadata",
        "userWorkspaceId",
    }
    filtered_data = {k: v for k, v in tag_data.items() if k in allowed_fields}

    # Ensure required fields
    if "fileIds" not in filtered_data:
        filtered_data["fileIds"] = []

    tag_id = crud.create_tag(db, user_workspace_id, filtered_data)
    tag_ref = crud.get_tags_ref(db).document(tag_id)
    tag_obj = tag_ref.get().to_dict() or {}
    tag_obj["id"] = tag_id
    return jsonify(tag_obj)


@content_manager_bp.route("/<user_workspace_id>/tags/<tag_id>", methods=["PUT"])
@require_auth
def update_tag(user_workspace_id, tag_id):
    db = get_db()
    tag_data = request.get_json()
    crud.update_tag(db, user_workspace_id, tag_id, tag_data)
    return jsonify({"success": True})


@content_manager_bp.route("/<user_workspace_id>/tags/<tag_id>", methods=["DELETE"])
@require_auth
def delete_tag(user_workspace_id, tag_id):
    db = get_db()
    crud.delete_tag(db, user_workspace_id, tag_id)
    return jsonify({"success": True})


# 3. FILE-TAG LINKING
@content_manager_bp.route(
    "/<user_workspace_id>/tags/<tag_id>/link-files", methods=["POST"]
)
@require_auth
def link_files(user_workspace_id, tag_id):
    db = get_db()
    req = request.get_json()
    tag = crud.link_files_to_tag(db, user_workspace_id, tag_id, req.get("fileIds", []))
    return jsonify({"tag": tag})


@content_manager_bp.route(
    "/<user_workspace_id>/tags/<tag_id>/unlink-files", methods=["POST"]
)
@require_auth
def unlink_files(user_workspace_id, tag_id):
    db = get_db()
    req = request.get_json()
    tag = crud.unlink_files_from_tag(
        db, user_workspace_id, tag_id, req.get("fileIds", [])
    )
    return jsonify({"tag": tag})


@content_manager_bp.route("/<user_workspace_id>/tags/bulk-link-files", methods=["POST"])
@require_auth
def bulk_link_files(user_workspace_id):
    # Not implemented: batch/transaction logic
    return jsonify({"results": []})


# 4. USER WORKSPACE
@content_manager_bp.route("/fetch-or-create", methods=["POST"])
@cross_origin(origin="*")
@require_auth
def fetch_or_create_workspace():
    db = get_db()
    req = request.get_json()
    # Use authenticated user ID instead of trusting client
    user_id = get_user_id_from_auth() or req.get("userId")
    ws = crud.fetch_or_create_workspace(
        db, user_id, req["fileHash"], req.get("fileName")
    )
    return jsonify(ws)


# 5. ADD CONVERSATION
@content_manager_bp.route("/<user_workspace_id>/conversations/add", methods=["POST"])
@cross_origin(origin="*")
@require_auth
def add_conversation(user_workspace_id):
    db = get_db()
    req = request.get_json()
    crud.add_conversation_to_workspace(db, user_workspace_id, req["conversationId"])
    return jsonify({"success": True})
