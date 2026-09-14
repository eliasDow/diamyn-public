"""
ABOUTME: Early access code service for managing access code generation, validation, and redemption.
ABOUTME: Integrates with Firestore for persistent storage and user access control.
"""

import secrets
import string
from datetime import datetime, timedelta
from typing import Dict, List, Tuple

from google.cloud import firestore

from utils.logging import log_structured


class AccessCodeService:
    """Service for managing early access codes with Firestore integration."""

    def __init__(self, db_client=None):
        """Initialize the service with optional database client."""
        self._db_client = db_client
        self._db = None
        self.access_codes_collection = "access_codes"
        self.users_collection = "users"

    @property
    def db(self):
        """Lazy-load Firestore client to avoid import-time initialization."""
        if self._db is None:
            self._db = self._db_client or firestore.Client()
        return self._db

    def _normalize_datetime(self, dt):
        """
        Normalize datetime to naive UTC for consistent comparisons.

        Args:
            dt: datetime object (either naive or timezone-aware)

        Returns:
            datetime: Naive UTC datetime
        """
        if dt is None:
            return None

        if hasattr(dt, "tzinfo") and dt.tzinfo is not None:
            # Convert timezone-aware to naive UTC
            return dt.replace(tzinfo=None)

        return dt

    def generate_code(self, length: int = 10) -> str:
        """
        Generate a secure random access code.

        Args:
            length: Length of the code to generate (default 10)

        Returns:
            str: Generated access code
        """
        # Use uppercase letters and numbers for readability, excluding visually similar characters
        alphabet = "".join(
            c for c in string.ascii_uppercase + string.digits if c not in "0O1I"
        )

        return "".join(secrets.choice(alphabet) for _ in range(length))

    def create_access_code(
        self, max_uses: int = 1, expires_in_days: int = 30, metadata: Dict = None
    ) -> Dict:
        """
        Create a new access code in the database.

        Args:
            max_uses: Maximum number of times the code can be used
            expires_in_days: Number of days until expiration
            metadata: Optional metadata for the code

        Returns:
            dict: Created access code document

        Raises:
            Exception: If code creation fails
        """
        try:
            code = self.generate_code()
            expires_at = datetime.utcnow() + timedelta(days=expires_in_days)

            access_code_doc = {
                "code": code,
                "status": "active",
                "maxUses": max_uses,
                "usedCount": 0,
                "expiresAt": expires_at,
                "createdAt": datetime.utcnow(),
                "metadata": metadata or {},
            }

            # Ensure code is unique
            existing = (
                self.db.collection(self.access_codes_collection)
                .where("code", "==", code)
                .limit(1)
                .get()
            )
            if len(list(existing)) > 0:
                # If by chance we generated a duplicate, try again
                return self.create_access_code(max_uses, expires_in_days, metadata)

            doc_ref = self.db.collection(self.access_codes_collection).document()
            doc_ref.set(access_code_doc)

            access_code_doc["id"] = doc_ref.id

            log_structured(
                "info",
                "Access code created",
                code_id=doc_ref.id,
                max_uses=max_uses,
                expires_in_days=expires_in_days,
            )

            return access_code_doc

        except Exception as e:
            log_structured("error", "Failed to create access code", error=str(e))
            raise

    def validate_access_code(self, code: str, user_id: str) -> Tuple[bool, str]:
        """
        Validate an access code and redeem it for a user.

        Args:
            code: Access code to validate
            user_id: Firebase user ID

        Returns:
            tuple: (success: bool, message: str)
        """
        try:
            # Normalize code to uppercase
            code = code.upper().strip()

            # Check if user already has access
            if self.user_has_early_access(user_id):
                return False, "User already has early access"

            # Find the access code
            query = (
                self.db.collection(self.access_codes_collection)
                .where("code", "==", code)
                .limit(1)
            )
            docs = list(query.get())

            if not docs:
                log_structured(
                    "warning",
                    "Invalid access code attempted",
                    code=code,
                    user_id=user_id,
                )
                return False, "Invalid access code"

            code_doc = docs[0]
            code_data = code_doc.to_dict()

            # Check if code is active
            if code_data["status"] != "active":
                return False, "Access code is no longer active"

            # Check if code has expired
            expires_at = self._normalize_datetime(code_data["expiresAt"])
            if datetime.utcnow() > expires_at:
                # Mark as expired
                code_doc.reference.update({"status": "expired"})
                return False, "Access code has expired"

            # Check if code has reached max uses
            if code_data["usedCount"] >= code_data["maxUses"]:
                # Mark as used up
                code_doc.reference.update({"status": "used"})
                return False, "Access code has been fully redeemed"

            # Redeem the code
            self._redeem_code(code_doc, user_id)

            log_structured(
                "info",
                "Access code successfully redeemed",
                code=code,
                user_id=user_id,
                code_id=code_doc.id,
            )

            return True, "Early access granted successfully"

        except Exception as e:
            log_structured(
                "error",
                "Error validating access code",
                code=code,
                user_id=user_id,
                error=str(e),
            )
            return False, "An error occurred while validating the code"

    def _redeem_code(self, code_doc, user_id: str):
        """
        Redeem a code for a user (internal method).

        Args:
            code_doc: Firestore document reference for the code
            user_id: Firebase user ID
        """
        batch = self.db.batch()

        # Increment used count
        code_data = code_doc.to_dict()
        new_used_count = code_data["usedCount"] + 1

        batch.update(
            code_doc.reference,
            {
                "usedCount": new_used_count,
                "status": "used"
                if new_used_count >= code_data["maxUses"]
                else "active",
            },
        )

        # Grant access to user
        user_ref = self.db.collection(self.users_collection).document(user_id)
        batch.set(
            user_ref,
            {
                "earlyAccess": {
                    "hasAccess": True,
                    "accessCode": code_data["code"],
                    "grantedAt": datetime.utcnow(),
                    "accessTier": "early_access",
                }
            },
            merge=True,
        )

        batch.commit()

    def user_has_early_access(self, user_id: str) -> bool:
        """
        Check if a user has early access.

        Args:
            user_id: Firebase user ID

        Returns:
            bool: True if user has early access
        """
        try:
            user_doc = self.db.collection(self.users_collection).document(user_id).get()

            if not user_doc.exists:
                return False

            user_data = user_doc.to_dict()
            early_access = user_data.get("earlyAccess", {})

            return early_access.get("hasAccess", False)

        except Exception as e:
            log_structured(
                "error",
                "Error checking user early access",
                user_id=user_id,
                error=str(e),
            )
            return False

    def get_user_access_info(self, user_id: str) -> Dict:
        """
        Get detailed access information for a user.

        Args:
            user_id: Firebase user ID

        Returns:
            dict: User access information
        """
        try:
            user_doc = self.db.collection(self.users_collection).document(user_id).get()

            if not user_doc.exists:
                return {
                    "hasAccess": False,
                    "accessTier": None,
                    "grantedAt": None,
                    "accessCode": None,
                }

            user_data = user_doc.to_dict()
            early_access = user_data.get("earlyAccess", {})

            return {
                "hasAccess": early_access.get("hasAccess", False),
                "accessTier": early_access.get("accessTier", None),
                "grantedAt": early_access.get("grantedAt", None),
                "accessCode": early_access.get("accessCode", None),
            }

        except Exception as e:
            log_structured(
                "error", "Error getting user access info", user_id=user_id, error=str(e)
            )
            return {
                "hasAccess": False,
                "accessTier": None,
                "grantedAt": None,
                "accessCode": None,
            }

    def list_access_codes(self, limit: int = 50, status: str = None) -> List[Dict]:
        """
        List access codes (admin function).

        Args:
            limit: Maximum number of codes to return
            status: Filter by status ('active', 'used', 'expired')

        Returns:
            list: List of access code documents
        """
        try:
            query = self.db.collection(self.access_codes_collection)

            if status:
                query = query.where("status", "==", status)

            query = query.order_by(
                "createdAt", direction=firestore.Query.DESCENDING
            ).limit(limit)

            codes = []
            for doc in query.get():
                code_data = doc.to_dict()
                code_data["id"] = doc.id
                codes.append(code_data)

            return codes

        except Exception as e:
            log_structured("error", "Error listing access codes", error=str(e))
            return []

    def get_access_code_stats(self) -> Dict:
        """
        Get statistics about access codes.

        Returns:
            dict: Access code statistics
        """
        try:
            # Get counts by status
            active_count = len(
                list(
                    self.db.collection(self.access_codes_collection)
                    .where("status", "==", "active")
                    .get()
                )
            )
            used_count = len(
                list(
                    self.db.collection(self.access_codes_collection)
                    .where("status", "==", "used")
                    .get()
                )
            )
            expired_count = len(
                list(
                    self.db.collection(self.access_codes_collection)
                    .where("status", "==", "expired")
                    .get()
                )
            )

            # Get total redemptions
            total_redemptions = 0
            for doc in self.db.collection(self.access_codes_collection).get():
                data = doc.to_dict()
                total_redemptions += data.get("usedCount", 0)

            # Get users with early access
            users_with_access = len(
                list(
                    self.db.collection(self.users_collection)
                    .where("earlyAccess.hasAccess", "==", True)
                    .get()
                )
            )

            return {
                "totalCodes": active_count + used_count + expired_count,
                "activeCodes": active_count,
                "usedCodes": used_count,
                "expiredCodes": expired_count,
                "totalRedemptions": total_redemptions,
                "usersWithAccess": users_with_access,
            }

        except Exception as e:
            log_structured("error", "Error getting access code stats", error=str(e))
            return {}


# Create singleton instance
access_code_service = AccessCodeService()
