import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from google.cloud import firestore

# Helper to get collection references


def get_user_workspace_ref(db, user_workspace_id):
    return db.collection("userWorkspaces").document(user_workspace_id)


def get_files_ref(db, user_workspace_id):
    return get_user_workspace_ref(db, user_workspace_id).collection("files")


def get_tags_ref(db):
    return db.collection("tags")


def get_conversations_ref(db, user_workspace_id):
    return get_user_workspace_ref(db, user_workspace_id).collection("conversations")


# FILES


def fetch_files(db, user_workspace_id) -> List[Dict[str, Any]]:
    files = get_files_ref(db, user_workspace_id).stream()
    return [f.to_dict() | {"id": f.id} for f in files]


def create_file(db, user_workspace_id, file_data: dict) -> str:
    ref = get_files_ref(db, user_workspace_id).document()
    now = datetime.now(timezone.utc)
    ref.set(file_data | {"created": now, "updated": now})
    return ref.id


def get_file(db, user_workspace_id, file_id: str) -> Optional[Dict[str, Any]]:
    """Get a single file by ID."""
    file_ref = get_files_ref(db, user_workspace_id).document(file_id)
    file_doc = file_ref.get()
    if not file_doc.exists:
        return None
    return file_doc.to_dict() | {"id": file_id}


def delete_file(db, user_workspace_id, file_id: str):
    get_files_ref(db, user_workspace_id).document(file_id).delete()


def patch_file(db, user_workspace_id, file_id: str, update_data: dict):
    allowed_fields = {
        "url",
        "name",
        "extension",
        "size",
        "updated",
        "replaced",
        "sourceUrl",
        "sourceType",
        "originalName",
        "parsedData",
    }
    update_fields = {k: v for k, v in update_data.items() if k in allowed_fields}
    if not update_fields:
        return None
    from datetime import datetime, timezone

    update_fields["updated"] = datetime.now(timezone.utc)
    file_ref = get_files_ref(db, user_workspace_id).document(file_id)
    file_ref.update(update_fields)
    updated_file = file_ref.get().to_dict() or {}
    updated_file["id"] = file_id
    return updated_file


# TAGS


def fetch_tags(db, user_workspace_id) -> List[Dict[str, Any]]:
    tags = get_tags_ref(db).where("userWorkspaceId", "==", user_workspace_id).stream()
    return [t.to_dict() | {"id": t.id} for t in tags]


# Helper to make firestore safe
def make_firestore_safe(value):
    if isinstance(value, dict):
        return {k: make_firestore_safe(v) for k, v in value.items()}
    elif isinstance(value, list):
        return [make_firestore_safe(v) for v in value]
    elif isinstance(value, (int, float, str, bool)) or value is None:
        return value
    else:
        return str(value)  # fallback: convert unknown types to string


def create_tag(db, user_workspace_id, tag_data: dict) -> str:
    ref = get_tags_ref(db).document()
    now = datetime.now(timezone.utc)
    content_items = tag_data.get("content")
    if isinstance(content_items, list) and content_items:
        print("tag_data sample:", content_items[0])
    else:
        print("tag_data contains no content items")
    print(json.dumps(tag_data, indent=2))
    # Convert nested arrays to array of objects for Firestore compatibility
    content_objects = []
    if isinstance(content_items, list):
        for item in content_items:
            if "content" in item and isinstance(item["content"], list):
                # Convert nested array to objects with row/column structure
                rows = []
                for row_index, row in enumerate(item["content"]):
                    if isinstance(row, list):
                        row_obj = {"rowIndex": row_index, "cells": []}
                        for col_index, cell in enumerate(row):
                            if (
                                isinstance(cell, dict)
                                and "text" in cell
                                and "hasImage" in cell
                            ):
                                row_obj["cells"].append(
                                    {"columnIndex": col_index, "value": cell}
                                )
                            else:
                                row_obj["cells"].append(
                                    {"columnIndex": col_index, "value": str(cell)}
                                )
                        rows.append(row_obj)
                    else:
                        rows.append({"rowIndex": row_index, "value": str(row)})
                item_copy = {k: v for k, v in item.items() if k != "content"}
                item_copy["contentRows"] = rows
                content_objects.append(item_copy)
            else:
                content_objects.append(item)

    tag_data_copy = {k: v for k, v in tag_data.items() if k != "content"}
    tag_data_copy["content"] = content_objects

    ref.set(
        tag_data_copy
        | {"userWorkspaceId": user_workspace_id, "created": now, "updated": now}
    )
    return ref.id


def update_tag(db, user_workspace_id, tag_id: str, tag_data: dict):
    now = datetime.now(timezone.utc)
    get_tags_ref(db).document(tag_id).update(tag_data | {"updated": now})


def delete_tag(db, user_workspace_id, tag_id: str):
    get_tags_ref(db).document(tag_id).delete()


# FILE-TAG LINKING


def link_files_to_tag(db, user_workspace_id, tag_id: str, file_ids: List[str]):
    tag_ref = get_tags_ref(db).document(tag_id)
    now = datetime.now(timezone.utc)
    tag_ref.update({"fileIds": firestore.ArrayUnion(file_ids), "updated": now})
    return tag_ref.get().to_dict() | {"id": tag_id}


def unlink_files_from_tag(db, user_workspace_id, tag_id: str, file_ids: List[str]):
    tag_ref = get_tags_ref(db).document(tag_id)
    now = datetime.now(timezone.utc)
    tag_ref.update({"fileIds": firestore.ArrayRemove(file_ids), "updated": now})
    return tag_ref.get().to_dict() | {"id": tag_id}


# WORKSPACE


def fetch_or_create_workspace(
    db, user_id: str, file_hash: str, file_name: Optional[str] = None
) -> dict:
    ws_query = (
        db.collection("userWorkspaces")
        .where("userId", "==", user_id)
        .where("fileHash", "==", file_hash)
        .limit(1)
        .stream()
    )
    ws = next(ws_query, None)
    if ws:
        return ws.to_dict() | {"id": ws.id}
    ref = db.collection("userWorkspaces").document()
    now = datetime.now(timezone.utc)
    data = {"userId": user_id, "fileHash": file_hash, "created": now, "updated": now}
    if file_name is not None:
        data["fileName"] = file_name
    ref.set(data)
    return data | {"id": ref.id}


# CONVERSATIONS


def add_conversation_to_workspace(db, user_workspace_id: str, conversation_id: str):
    ref = get_conversations_ref(db, user_workspace_id).document(conversation_id)
    now = datetime.now(timezone.utc)
    ref.set({"created": now})
    return True
