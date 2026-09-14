"""
ABOUTME: Admin service for database-driven role management and access control.
ABOUTME: Provides role checking, admin management, and caching for better performance.
"""

import time
from datetime import datetime
from typing import Dict, List, Optional, Set

from google.cloud import firestore

from utils.logging import log_structured


class AdminService:
    """Service for managing admin roles and permissions with Firestore integration."""

    def __init__(self, db_client=None, cache_ttl=300):
        """
        Initialize the service with optional database client and cache settings.

        Args:
            db_client: Firestore client (optional, creates new if None)
            cache_ttl: Cache time-to-live in seconds (default 5 minutes)
        """
        self._db_client = db_client
        self._db = None
        self.users_collection = "users"
        self.cache_ttl = cache_ttl

        # In-memory cache for user roles
        self._role_cache = {}  # {user_id: {'roles': set, 'cached_at': timestamp}}

    @property
    def db(self):
        """Lazy-load Firestore client to avoid import-time initialization."""
        if self._db is None:
            self._db = self._db_client or firestore.Client()
        return self._db

    def _get_cached_roles(self, user_id: str) -> Optional[Set[str]]:
        """
        Get cached roles for a user if still valid.

        Args:
            user_id: Firebase user ID

        Returns:
            set: User roles if cached and valid, None otherwise
        """
        if user_id not in self._role_cache:
            return None

        cache_entry = self._role_cache[user_id]
        if time.time() - cache_entry["cached_at"] > self.cache_ttl:
            # Cache expired
            del self._role_cache[user_id]
            return None

        return cache_entry["roles"]

    def _cache_roles(self, user_id: str, roles: Set[str]):
        """
        Cache roles for a user.

        Args:
            user_id: Firebase user ID
            roles: Set of user roles
        """
        self._role_cache[user_id] = {"roles": roles, "cached_at": time.time()}

    def _invalidate_cache(self, user_id: str):
        """
        Invalidate cached roles for a user.

        Args:
            user_id: Firebase user ID
        """
        if user_id in self._role_cache:
            del self._role_cache[user_id]

    def get_user_roles(self, user_id: str) -> Set[str]:
        """
        Get roles for a user, using cache when possible.

        Args:
            user_id: Firebase user ID

        Returns:
            set: Set of role strings for the user
        """
        try:
            # Check cache first
            cached_roles = self._get_cached_roles(user_id)
            if cached_roles is not None:
                return cached_roles

            # Fetch from database
            user_doc = self.db.collection(self.users_collection).document(user_id).get()

            if not user_doc.exists:
                roles = set()
            else:
                user_data = user_doc.to_dict()
                roles = set(user_data.get("roles", []))

            # Cache the result
            self._cache_roles(user_id, roles)

            return roles

        except Exception as e:
            log_structured(
                "error", "Error getting user roles", user_id=user_id, error=str(e)
            )
            return set()

    def user_has_role(self, user_id: str, role: str) -> bool:
        """
        Check if a user has a specific role.

        Args:
            user_id: Firebase user ID
            role: Role to check for

        Returns:
            bool: True if user has the role
        """
        try:
            user_roles = self.get_user_roles(user_id)
            return role in user_roles
        except Exception as e:
            log_structured(
                "error",
                "Error checking user role",
                user_id=user_id,
                role=role,
                error=str(e),
            )
            return False

    def user_is_admin(self, user_id: str) -> bool:
        """
        Check if a user has admin role.

        Args:
            user_id: Firebase user ID

        Returns:
            bool: True if user is an admin
        """
        return self.user_has_role(user_id, "admin")

    def user_has_any_role(self, user_id: str, roles: List[str]) -> bool:
        """
        Check if a user has any of the specified roles.

        Args:
            user_id: Firebase user ID
            roles: List of roles to check for

        Returns:
            bool: True if user has at least one of the roles
        """
        try:
            user_roles = self.get_user_roles(user_id)
            return bool(user_roles.intersection(set(roles)))
        except Exception as e:
            log_structured(
                "error",
                "Error checking user roles",
                user_id=user_id,
                roles=roles,
                error=str(e),
            )
            return False

    def grant_role(self, user_id: str, role: str, granted_by: str = None) -> bool:
        """
        Grant a role to a user.

        Args:
            user_id: Firebase user ID to grant role to
            role: Role to grant
            granted_by: User ID of who granted the role (optional)

        Returns:
            bool: True if role was granted successfully
        """
        try:
            user_ref = self.db.collection(self.users_collection).document(user_id)

            # Get current user data
            user_doc = user_ref.get()
            if user_doc.exists:
                user_data = user_doc.to_dict()
                current_roles = set(user_data.get("roles", []))
            else:
                current_roles = set()

            # Add the new role
            if role in current_roles:
                log_structured(
                    "info", "User already has role", user_id=user_id, role=role
                )
                return True

            current_roles.add(role)

            # Prepare update data
            update_data = {"roles": list(current_roles), "updatedAt": datetime.utcnow()}

            # Add role grant metadata if this is an admin role
            if role == "admin":
                admin_metadata = {
                    "grantedAt": datetime.utcnow(),
                    "grantedBy": granted_by,
                }
                update_data["adminMetadata"] = admin_metadata

            # Update the document
            user_ref.set(update_data, merge=True)

            # Invalidate cache
            self._invalidate_cache(user_id)

            log_structured(
                "info",
                "Role granted to user",
                user_id=user_id,
                role=role,
                granted_by=granted_by,
            )

            return True

        except Exception as e:
            log_structured(
                "error",
                "Error granting role to user",
                user_id=user_id,
                role=role,
                error=str(e),
            )
            return False

    def revoke_role(self, user_id: str, role: str, revoked_by: str = None) -> bool:
        """
        Revoke a role from a user.

        Args:
            user_id: Firebase user ID to revoke role from
            role: Role to revoke
            revoked_by: User ID of who revoked the role (optional)

        Returns:
            bool: True if role was revoked successfully
        """
        try:
            user_ref = self.db.collection(self.users_collection).document(user_id)

            # Get current user data
            user_doc = user_ref.get()
            if not user_doc.exists:
                log_structured(
                    "info",
                    "User does not exist, cannot revoke role",
                    user_id=user_id,
                    role=role,
                )
                return True

            user_data = user_doc.to_dict()
            current_roles = set(user_data.get("roles", []))

            # Remove the role
            if role not in current_roles:
                log_structured(
                    "info",
                    "User does not have role to revoke",
                    user_id=user_id,
                    role=role,
                )
                return True

            current_roles.remove(role)

            # Prepare update data
            update_data = {"roles": list(current_roles), "updatedAt": datetime.utcnow()}

            # Add role revoke metadata if this is an admin role
            if role == "admin":
                admin_metadata = user_data.get("adminMetadata", {})
                admin_metadata.update(
                    {"revokedAt": datetime.utcnow(), "revokedBy": revoked_by}
                )
                update_data["adminMetadata"] = admin_metadata

            # Update the document
            user_ref.set(update_data, merge=True)

            # Invalidate cache
            self._invalidate_cache(user_id)

            log_structured(
                "info",
                "Role revoked from user",
                user_id=user_id,
                role=role,
                revoked_by=revoked_by,
            )

            return True

        except Exception as e:
            log_structured(
                "error",
                "Error revoking role from user",
                user_id=user_id,
                role=role,
                error=str(e),
            )
            return False

    def list_users_with_role(self, role: str, limit: int = 100) -> List[Dict]:
        """
        List users with a specific role.

        Args:
            role: Role to search for
            limit: Maximum number of users to return

        Returns:
            list: List of user documents with the role
        """
        try:
            query = (
                self.db.collection(self.users_collection)
                .where("roles", "array_contains", role)
                .limit(limit)
            )

            users = []
            for doc in query.get():
                user_data = doc.to_dict()
                user_data["id"] = doc.id
                users.append(user_data)

            return users

        except Exception as e:
            log_structured(
                "error", "Error listing users with role", role=role, error=str(e)
            )
            return []

    def list_admins(self, limit: int = 100) -> List[Dict]:
        """
        List all admin users.

        Args:
            limit: Maximum number of admins to return

        Returns:
            list: List of admin user documents
        """
        return self.list_users_with_role("admin", limit)

    def get_role_stats(self) -> Dict:
        """
        Get statistics about roles in the system.

        Returns:
            dict: Role statistics
        """
        try:
            # Count users with admin role
            admin_count = len(
                list(
                    self.db.collection(self.users_collection)
                    .where("roles", "array_contains", "admin")
                    .get()
                )
            )

            # Count users with early access
            early_access_count = len(
                list(
                    self.db.collection(self.users_collection)
                    .where("earlyAccess.hasAccess", "==", True)
                    .get()
                )
            )

            # Total users with any roles
            users_with_roles = len(
                list(
                    self.db.collection(self.users_collection)
                    .where("roles", "!=", [])
                    .get()
                )
            )

            return {
                "adminUsers": admin_count,
                "earlyAccessUsers": early_access_count,
                "usersWithRoles": users_with_roles,
            }

        except Exception as e:
            log_structured("error", "Error getting role stats", error=str(e))
            return {}


# Create singleton instance
admin_service = AdminService()
