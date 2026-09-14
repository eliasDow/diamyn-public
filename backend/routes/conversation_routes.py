"""
Conversation management routes.
Handles conversation CRUD operations and message management.
"""

from flask import Blueprint, jsonify, request
from flask_cors import cross_origin

from firestore_client import firestore_client
from middleware.auth import get_user_id_from_auth, require_auth

# Create blueprint for conversation routes
conversation_bp = Blueprint("conversations", __name__)


@conversation_bp.route("/conversations", methods=["POST"])
@cross_origin(origins="*")
@require_auth
def create_conversation():
    """Create a new conversation."""

    user_id = get_user_id_from_auth()
    if not user_id:
        return jsonify({"error": "Invalid authentication"}), 401

    data = request.get_json() or {}
    title = data.get("title")

    try:
        conversation_id = firestore_client.create_conversation(user_id, title)
        return jsonify({"id": conversation_id, "userId": user_id, "title": title})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@conversation_bp.route("/conversations", methods=["GET"])
@cross_origin(origins="*")
@require_auth
def get_conversations():
    """Get user conversations."""

    user_id = get_user_id_from_auth()
    if not user_id:
        return jsonify({"error": "Invalid authentication"}), 401

    limit = request.args.get("limit", 50, type=int)

    try:
        conversations = firestore_client.get_conversations_by_user(user_id, limit)
        return jsonify({"conversations": conversations})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@conversation_bp.route("/conversations/<conversation_id>", methods=["GET"])
@cross_origin(origins="*")
@require_auth
def get_conversation(conversation_id):
    """Get a specific conversation."""

    user_id = get_user_id_from_auth()
    if not user_id:
        return jsonify({"error": "Invalid authentication"}), 401

    try:
        conversation = firestore_client.get_conversation(conversation_id, user_id)
        if not conversation:
            return jsonify({"error": "Conversation not found"}), 404
        return jsonify(conversation)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@conversation_bp.route("/conversations/<conversation_id>/messages", methods=["POST"])
@cross_origin(origins="*")
@require_auth
def add_message(conversation_id):
    """Add a message to a conversation."""

    user_id = get_user_id_from_auth()
    if not user_id:
        return jsonify({"error": "Invalid authentication"}), 401

    data = request.get_json()
    if not data:
        return jsonify({"error": "No data provided"}), 400

    content = data.get("content")
    role = data.get("role", "user")
    attachments = data.get("attachments", [])

    if not content:
        return jsonify({"error": "Content is required"}), 400

    try:
        message_id = firestore_client.add_message(
            conversation_id, content, role, attachments, user_id
        )
        return jsonify(
            {
                "id": message_id,
                "conversationId": conversation_id,
                "content": content,
                "role": role,
                "attachments": attachments,
            }
        )
    except ValueError as e:
        return jsonify({"error": str(e)}), 404
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@conversation_bp.route("/conversations/<conversation_id>/messages", methods=["GET"])
@cross_origin(origins="*")
@require_auth
def get_messages(conversation_id):
    """Get messages for a conversation."""

    user_id = get_user_id_from_auth()
    if not user_id:
        return jsonify({"error": "Invalid authentication"}), 401

    limit = request.args.get("limit", 100, type=int)

    try:
        messages = firestore_client.get_messages(conversation_id, user_id, limit)
        return jsonify({"messages": messages})
    except Exception as e:
        return jsonify({"error": str(e)}), 500
