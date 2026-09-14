"""
Unit tests for AdminService.
Tests database-driven role management and caching functionality.
"""

import time
from datetime import datetime
from unittest.mock import Mock, patch

import pytest

from services.admin_service import AdminService


@pytest.fixture
def mock_db():
    """Mock Firestore database client."""
    return Mock()


@pytest.fixture
def admin_service(mock_db):
    """AdminService instance with mocked database."""
    return AdminService(db_client=mock_db, cache_ttl=60)  # 1 minute cache for tests


@pytest.fixture
def sample_user_data():
    """Sample user data for testing."""
    return {
        "roles": ["admin", "early_access"],
        "updatedAt": datetime.utcnow(),
        "adminMetadata": {
            "grantedAt": datetime.utcnow(),
            "grantedBy": "super_admin_user_id",
        },
    }


class TestAdminService:
    """Test cases for AdminService."""

    def test_init_default(self):
        """Test AdminService initialization with defaults."""
        with patch("services.admin_service.firestore.Client"):
            service = AdminService()
            assert service.db is not None
            assert service.users_collection == "users"
            assert service.cache_ttl == 300  # default 5 minutes

    def test_init_custom(self, mock_db):
        """Test AdminService initialization with custom parameters."""
        service = AdminService(db_client=mock_db, cache_ttl=120)
        assert service.db == mock_db
        assert service.cache_ttl == 120

    def test_cache_roles(self, admin_service):
        """Test role caching functionality."""
        user_id = "test_user"
        roles = {"admin", "moderator"}

        # Cache roles
        admin_service._cache_roles(user_id, roles)

        # Check cache
        cached_roles = admin_service._get_cached_roles(user_id)
        assert cached_roles == roles

    def test_cache_expiry(self, admin_service):
        """Test cache expiry functionality."""
        user_id = "test_user"
        roles = {"admin"}

        # Set very short cache TTL
        admin_service.cache_ttl = 0.1

        # Cache roles
        admin_service._cache_roles(user_id, roles)

        # Should be in cache immediately
        cached_roles = admin_service._get_cached_roles(user_id)
        assert cached_roles == roles

        # Wait for cache to expire
        time.sleep(0.2)

        # Should be expired
        cached_roles = admin_service._get_cached_roles(user_id)
        assert cached_roles is None

    def test_invalidate_cache(self, admin_service):
        """Test cache invalidation."""
        user_id = "test_user"
        roles = {"admin"}

        # Cache roles
        admin_service._cache_roles(user_id, roles)
        assert admin_service._get_cached_roles(user_id) == roles

        # Invalidate cache
        admin_service._invalidate_cache(user_id)
        assert admin_service._get_cached_roles(user_id) is None

    def test_get_user_roles_from_db(self, admin_service, mock_db, sample_user_data):
        """Test getting user roles from database."""
        user_id = "test_user"

        # Mock database response
        mock_doc = Mock()
        mock_doc.exists = True
        mock_doc.to_dict.return_value = sample_user_data
        mock_db.collection.return_value.document.return_value.get.return_value = (
            mock_doc
        )

        # Get roles
        roles = admin_service.get_user_roles(user_id)

        # Check results
        assert roles == {"admin", "early_access"}

        # Verify database calls
        mock_db.collection.assert_called_with("users")
        mock_db.collection.return_value.document.assert_called_with(user_id)

    def test_get_user_roles_user_not_exists(self, admin_service, mock_db):
        """Test getting roles for non-existent user."""
        user_id = "nonexistent_user"

        # Mock database response - user doesn't exist
        mock_doc = Mock()
        mock_doc.exists = False
        mock_db.collection.return_value.document.return_value.get.return_value = (
            mock_doc
        )

        # Get roles
        roles = admin_service.get_user_roles(user_id)

        # Should return empty set
        assert roles == set()

    def test_get_user_roles_cached(self, admin_service):
        """Test getting user roles from cache."""
        user_id = "test_user"
        cached_roles = {"admin", "moderator"}

        # Pre-populate cache
        admin_service._cache_roles(user_id, cached_roles)

        # Get roles (should use cache, not database)
        roles = admin_service.get_user_roles(user_id)

        # Should return cached roles
        assert roles == cached_roles

    def test_user_has_role_true(self, admin_service):
        """Test user_has_role returns True when user has role."""
        user_id = "test_user"

        # Mock get_user_roles to return roles including 'admin'
        admin_service.get_user_roles = Mock(return_value={"admin", "moderator"})

        # Check role
        result = admin_service.user_has_role(user_id, "admin")
        assert result is True

    def test_user_has_role_false(self, admin_service):
        """Test user_has_role returns False when user doesn't have role."""
        user_id = "test_user"

        # Mock get_user_roles to return roles not including 'admin'
        admin_service.get_user_roles = Mock(return_value={"moderator"})

        # Check role
        result = admin_service.user_has_role(user_id, "admin")
        assert result is False

    def test_user_is_admin_true(self, admin_service):
        """Test user_is_admin returns True for admin user."""
        user_id = "admin_user"

        # Mock user_has_role to return True for 'admin'
        admin_service.user_has_role = Mock(return_value=True)

        result = admin_service.user_is_admin(user_id)
        assert result is True
        admin_service.user_has_role.assert_called_with(user_id, "admin")

    def test_user_is_admin_false(self, admin_service):
        """Test user_is_admin returns False for non-admin user."""
        user_id = "regular_user"

        # Mock user_has_role to return False for 'admin'
        admin_service.user_has_role = Mock(return_value=False)

        result = admin_service.user_is_admin(user_id)
        assert result is False
        admin_service.user_has_role.assert_called_with(user_id, "admin")

    def test_user_has_any_role_true(self, admin_service):
        """Test user_has_any_role returns True when user has one of the roles."""
        user_id = "test_user"

        # Mock get_user_roles
        admin_service.get_user_roles = Mock(return_value={"moderator", "editor"})

        # Check for roles including one the user has
        result = admin_service.user_has_any_role(user_id, ["admin", "moderator"])
        assert result is True

    def test_user_has_any_role_false(self, admin_service):
        """Test user_has_any_role returns False when user has none of the roles."""
        user_id = "test_user"

        # Mock get_user_roles
        admin_service.get_user_roles = Mock(return_value={"viewer"})

        # Check for roles the user doesn't have
        result = admin_service.user_has_any_role(user_id, ["admin", "moderator"])
        assert result is False

    def test_grant_role_new_user(self, admin_service, mock_db):
        """Test granting role to new user."""
        user_id = "new_user"
        role = "moderator"
        granted_by = "admin_user"

        # Mock database - user doesn't exist
        mock_doc = Mock()
        mock_doc.exists = False
        mock_user_ref = Mock()
        mock_db.collection.return_value.document.return_value = mock_user_ref
        mock_user_ref.get.return_value = mock_doc

        # Grant role
        result = admin_service.grant_role(user_id, role, granted_by)

        # Should succeed
        assert result is True

        # Should call set with correct data
        {"roles": [role], "updatedAt": datetime.utcnow()}
        mock_user_ref.set.assert_called_once()
        call_args = mock_user_ref.set.call_args[0][0]
        assert call_args["roles"] == [role]
        assert "updatedAt" in call_args

    def test_grant_role_existing_user(self, admin_service, mock_db):
        """Test granting role to existing user."""
        user_id = "existing_user"
        role = "admin"
        granted_by = "super_admin"

        # Mock database - user exists with current roles
        mock_doc = Mock()
        mock_doc.exists = True
        mock_doc.to_dict.return_value = {"roles": ["moderator"]}
        mock_user_ref = Mock()
        mock_db.collection.return_value.document.return_value = mock_user_ref
        mock_user_ref.get.return_value = mock_doc

        # Grant role
        result = admin_service.grant_role(user_id, role, granted_by)

        # Should succeed
        assert result is True

        # Should update with new role added
        call_args = mock_user_ref.set.call_args[0][0]
        assert set(call_args["roles"]) == {"moderator", "admin"}
        assert "adminMetadata" in call_args  # Should add admin metadata for admin role

    def test_grant_role_already_has(self, admin_service, mock_db):
        """Test granting role user already has."""
        user_id = "existing_user"
        role = "moderator"

        # Mock database - user already has the role
        mock_doc = Mock()
        mock_doc.exists = True
        mock_doc.to_dict.return_value = {"roles": ["moderator", "editor"]}
        mock_user_ref = Mock()
        mock_db.collection.return_value.document.return_value = mock_user_ref
        mock_user_ref.get.return_value = mock_doc

        # Grant role
        result = admin_service.grant_role(user_id, role)

        # Should succeed (idempotent)
        assert result is True

    def test_revoke_role_success(self, admin_service, mock_db):
        """Test revoking role from user."""
        user_id = "existing_user"
        role = "moderator"
        revoked_by = "admin_user"

        # Mock database - user exists with the role
        mock_doc = Mock()
        mock_doc.exists = True
        mock_doc.to_dict.return_value = {"roles": ["admin", "moderator"]}
        mock_user_ref = Mock()
        mock_db.collection.return_value.document.return_value = mock_user_ref
        mock_user_ref.get.return_value = mock_doc

        # Revoke role
        result = admin_service.revoke_role(user_id, role, revoked_by)

        # Should succeed
        assert result is True

        # Should update with role removed
        call_args = mock_user_ref.set.call_args[0][0]
        assert call_args["roles"] == ["admin"]

    def test_revoke_role_user_not_exists(self, admin_service, mock_db):
        """Test revoking role from non-existent user."""
        user_id = "nonexistent_user"
        role = "moderator"

        # Mock database - user doesn't exist
        mock_doc = Mock()
        mock_doc.exists = False
        mock_user_ref = Mock()
        mock_db.collection.return_value.document.return_value = mock_user_ref
        mock_user_ref.get.return_value = mock_doc

        # Revoke role
        result = admin_service.revoke_role(user_id, role)

        # Should succeed (idempotent)
        assert result is True

    def test_revoke_role_user_doesnt_have(self, admin_service, mock_db):
        """Test revoking role user doesn't have."""
        user_id = "existing_user"
        role = "admin"

        # Mock database - user exists but doesn't have the role
        mock_doc = Mock()
        mock_doc.exists = True
        mock_doc.to_dict.return_value = {"roles": ["moderator"]}
        mock_user_ref = Mock()
        mock_db.collection.return_value.document.return_value = mock_user_ref
        mock_user_ref.get.return_value = mock_doc

        # Revoke role
        result = admin_service.revoke_role(user_id, role)

        # Should succeed (idempotent)
        assert result is True

    def test_list_users_with_role(self, admin_service, mock_db):
        """Test listing users with specific role."""
        role = "admin"

        # Mock database response
        mock_doc1 = Mock()
        mock_doc1.id = "user1"
        mock_doc1.to_dict.return_value = {"roles": ["admin"], "name": "User 1"}

        mock_doc2 = Mock()
        mock_doc2.id = "user2"
        mock_doc2.to_dict.return_value = {
            "roles": ["admin", "moderator"],
            "name": "User 2",
        }

        mock_query = Mock()
        mock_query.get.return_value = [mock_doc1, mock_doc2]
        mock_db.collection.return_value.where.return_value.limit.return_value = (
            mock_query
        )

        # List users
        users = admin_service.list_users_with_role(role, limit=50)

        # Check results
        assert len(users) == 2
        assert users[0]["id"] == "user1"
        assert users[1]["id"] == "user2"

        # Verify database calls
        mock_db.collection.assert_called_with("users")
        mock_db.collection.return_value.where.assert_called_with(
            "roles", "array_contains", role
        )

    def test_list_admins(self, admin_service):
        """Test listing admin users."""
        # Mock list_users_with_role
        expected_admins = [{"id": "admin1"}, {"id": "admin2"}]
        admin_service.list_users_with_role = Mock(return_value=expected_admins)

        # List admins
        admins = admin_service.list_admins(limit=25)

        # Should call list_users_with_role with 'admin'
        admin_service.list_users_with_role.assert_called_with("admin", 25)
        assert admins == expected_admins

    @patch("services.admin_service.log_structured")
    def test_error_handling(self, mock_log, admin_service, mock_db):
        """Test error handling in AdminService methods."""
        user_id = "test_user"

        # Mock database to raise exception
        mock_db.collection.side_effect = Exception("Database error")

        # Test get_user_roles error handling
        roles = admin_service.get_user_roles(user_id)
        assert roles == set()
        mock_log.assert_called()

        # Test user_has_role error handling
        admin_service.get_user_roles = Mock(side_effect=Exception("Test error"))
        result = admin_service.user_has_role(user_id, "admin")
        assert result is False
