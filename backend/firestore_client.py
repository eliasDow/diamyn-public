from datetime import datetime
from typing import Dict, List, Optional

from google.cloud import firestore


class FirestoreClient:
    def __init__(self):
        self._db = None

    @property
    def db(self):
        if self._db is None:
            self._db = firestore.Client()
        return self._db

    def create_conversation(self, user_id: str, title: str = None) -> str:
        doc_ref = self.db.collection("conversations").document()
        conversation_data = {
            "userId": user_id,
            "title": title
            or f"Conversation {datetime.now().strftime('%Y-%m-%d %H:%M')}",
            "createdAt": firestore.SERVER_TIMESTAMP,
            "updatedAt": firestore.SERVER_TIMESTAMP,
        }
        doc_ref.set(conversation_data)
        return doc_ref.id

    def get_conversations_by_user(self, user_id: str, limit: int = 50) -> List[Dict]:
        print(user_id)
        conversations = []
        query = (
            self.db.collection("conversations")
            .where("userId", "==", user_id)
            .order_by("updatedAt", direction=firestore.Query.DESCENDING)
            .limit(limit)
        )

        docs = list(query.stream())

        for doc in docs:
            conversation = doc.to_dict()
            conversation["id"] = doc.id
            conversations.append(conversation)

        return conversations

    def get_conversation(self, conversation_id: str, user_id: str) -> Optional[Dict]:
        doc_ref = self.db.collection("conversations").document(conversation_id)
        doc = doc_ref.get()

        if not doc.exists:
            return None

        conversation = doc.to_dict()
        if conversation.get("userId") != user_id:
            return None

        conversation["id"] = doc.id
        return conversation

    def add_message(
        self,
        conversation_id: str,
        content: str,
        role: str,
        attachments: List[str] = None,
        user_id: str = None,
    ) -> str:
        if user_id:
            conversation = self.get_conversation(conversation_id, user_id)
            if not conversation:
                raise ValueError("Conversation not found or access denied")

        doc_ref = (
            self.db.collection("conversations")
            .document(conversation_id)
            .collection("messages")
            .document()
        )

        message_data = {
            "content": content,
            "role": role,
            "attachments": attachments or [],
            "createdAt": firestore.SERVER_TIMESTAMP,
        }
        doc_ref.set(message_data)

        self.db.collection("conversations").document(conversation_id).update(
            {"updatedAt": firestore.SERVER_TIMESTAMP}
        )

        return doc_ref.id

    def get_messages(
        self, conversation_id: str, user_id: str, limit: int = 100
    ) -> List[Dict]:
        conversation = self.get_conversation(conversation_id, user_id)
        if not conversation:
            return []

        messages = []
        query = (
            self.db.collection("conversations")
            .document(conversation_id)
            .collection("messages")
            .order_by("createdAt", direction=firestore.Query.ASCENDING)
            .limit(limit)
        )

        for doc in query.stream():
            message = doc.to_dict()
            message["id"] = doc.id
            messages.append(message)

        return messages


firestore_client = FirestoreClient()
