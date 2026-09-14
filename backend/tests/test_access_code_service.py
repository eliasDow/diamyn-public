"""
Tests for the early access code service.
Covers code generation, validation, redemption, and user access management.
"""

from datetime import datetime, timedelta
from unittest.mock import Mock, patch

import pytest

from services.access_code_service import AccessCodeService


class TestAccessCodeService:
    @pytest.fixture
    def mock_db_client(self):
        """Mock Firestore client."""
        mock_client = Mock()
        mock_collection = Mock()
        mock_client.collection.return_value = mock_collection
        return mock_client

    @pytest.fixture
    def service(self, mock_db_client):
        """Create service instance with mocked database."""
        return AccessCodeService(db_client=mock_db_client)

    def test_generate_code(self, service):
        """Test access code generation."""
        code = service.generate_code()

        # Check code properties
        assert isinstance(code, str)
        assert len(code) == 10  # Default length
        assert code.isupper()
        assert code.isalnum()
        # Should not contain visually similar characters
        assert "0" not in code and "O" not in code
        assert "1" not in code and "I" not in code

    def test_generate_code_custom_length(self, service):
        """Test code generation with custom length."""
        code = service.generate_code(length=8)
        assert len(code) == 8

        code = service.generate_code(length=15)
        assert len(code) == 15

    @patch("services.access_code_service.datetime")
    def test_create_access_code(self, mock_datetime, service, mock_db_client):
        """Test creating an access code."""
        # Mock datetime
        mock_now = datetime(2023, 12, 1, 12, 0, 0)
        mock_datetime.utcnow.return_value = mock_now

        # Mock Firestore operations
        mock_doc_ref = Mock()
        mock_doc_ref.id = "test_doc_id"
        mock_collection = mock_db_client.collection.return_value
        mock_collection.where.return_value.limit.return_value.get.return_value = []
        mock_collection.document.return_value = mock_doc_ref

        # Create access code
        result = service.create_access_code(
            max_uses=1, expires_in_days=30, metadata={"test": "data"}
        )

        # Verify result
        assert "code" in result
        assert result["status"] == "active"
        assert result["maxUses"] == 1
        assert result["usedCount"] == 0
        assert result["metadata"] == {"test": "data"}
        assert result["id"] == "test_doc_id"

        # Verify Firestore calls
        mock_doc_ref.set.assert_called_once()
        call_args = mock_doc_ref.set.call_args[0][0]
        assert call_args["status"] == "active"
        assert call_args["maxUses"] == 1
        assert call_args["usedCount"] == 0

    def test_validate_access_code_invalid_code(self, service, mock_db_client):
        """Test validation with invalid code."""
        # Mock empty result from Firestore
        mock_collection = mock_db_client.collection.return_value
        mock_collection.where.return_value.limit.return_value.get.return_value = []

        # Mock user access check
        with patch.object(service, "user_has_early_access", return_value=False):
            success, message = service.validate_access_code("INVALID", "user123")

        assert success is False
        assert "Invalid access code" in message

    def test_validate_access_code_already_has_access(self, service):
        """Test validation when user already has access."""
        with patch.object(service, "user_has_early_access", return_value=True):
            success, message = service.validate_access_code("TESTCODE", "user123")

        assert success is False
        assert "already has early access" in message

    def test_validate_access_code_expired(self, service, mock_db_client):
        """Test validation with expired code."""
        # Mock expired code document
        mock_doc = Mock()
        mock_doc.to_dict.return_value = {
            "status": "active",
            "maxUses": 1,
            "usedCount": 0,
            "expiresAt": datetime.utcnow() - timedelta(days=1),  # Expired
            "code": "EXPIRED",
        }
        mock_doc.reference = Mock()

        mock_collection = mock_db_client.collection.return_value
        mock_collection.where.return_value.limit.return_value.get.return_value = [
            mock_doc
        ]

        with patch.object(service, "user_has_early_access", return_value=False):
            success, message = service.validate_access_code("EXPIRED", "user123")

        assert success is False
        assert "expired" in message
        # Should mark code as expired
        mock_doc.reference.update.assert_called_with({"status": "expired"})

    def test_validate_access_code_max_uses_reached(self, service, mock_db_client):
        """Test validation with fully used code."""
        # Mock fully used code document
        mock_doc = Mock()
        mock_doc.to_dict.return_value = {
            "status": "active",
            "maxUses": 1,
            "usedCount": 1,  # Already at max uses
            "expiresAt": datetime.utcnow() + timedelta(days=30),
            "code": "MAXUSED",
        }
        mock_doc.reference = Mock()

        mock_collection = mock_db_client.collection.return_value
        mock_collection.where.return_value.limit.return_value.get.return_value = [
            mock_doc
        ]

        with patch.object(service, "user_has_early_access", return_value=False):
            success, message = service.validate_access_code("MAXUSED", "user123")

        assert success is False
        assert "fully redeemed" in message
        # Should mark code as used
        mock_doc.reference.update.assert_called_with({"status": "used"})

    def test_validate_access_code_success(self, service, mock_db_client):
        """Test successful code validation and redemption."""
        # Mock valid code document
        mock_doc = Mock()
        mock_doc.to_dict.return_value = {
            "status": "active",
            "maxUses": 1,
            "usedCount": 0,
            "expiresAt": datetime.utcnow() + timedelta(days=30),
            "code": "VALIDCODE",
        }
        mock_doc.reference = Mock()

        mock_collection = mock_db_client.collection.return_value
        mock_collection.where.return_value.limit.return_value.get.return_value = [
            mock_doc
        ]

        # Mock batch operations
        mock_batch = Mock()
        mock_db_client.batch.return_value = mock_batch
        mock_db_client.collection.return_value.document.return_value = Mock()

        with patch.object(service, "user_has_early_access", return_value=False):
            success, message = service.validate_access_code("validcode", "user123")

        assert success is True
        assert "granted successfully" in message

        # Verify batch operations were called
        mock_batch.update.assert_called()
        mock_batch.commit.assert_called_once()

    def test_user_has_early_access_true(self, service, mock_db_client):
        """Test checking user access when user has access."""
        # Mock user document with early access
        mock_doc = Mock()
        mock_doc.exists = True
        mock_doc.to_dict.return_value = {"earlyAccess": {"hasAccess": True}}

        mock_collection = mock_db_client.collection.return_value
        mock_collection.document.return_value.get.return_value = mock_doc

        result = service.user_has_early_access("user123")
        assert result is True

    def test_user_has_early_access_false(self, service, mock_db_client):
        """Test checking user access when user doesn't have access."""
        # Mock user document without early access
        mock_doc = Mock()
        mock_doc.exists = True
        mock_doc.to_dict.return_value = {}

        mock_collection = mock_db_client.collection.return_value
        mock_collection.document.return_value.get.return_value = mock_doc

        result = service.user_has_early_access("user123")
        assert result is False

    def test_user_has_early_access_no_user(self, service, mock_db_client):
        """Test checking access for non-existent user."""
        # Mock non-existent user
        mock_doc = Mock()
        mock_doc.exists = False

        mock_collection = mock_db_client.collection.return_value
        mock_collection.document.return_value.get.return_value = mock_doc

        result = service.user_has_early_access("nonexistent")
        assert result is False

    def test_get_user_access_info(self, service, mock_db_client):
        """Test getting detailed user access information."""
        # Mock user document with full access info
        mock_doc = Mock()
        mock_doc.exists = True
        mock_doc.to_dict.return_value = {
            "earlyAccess": {
                "hasAccess": True,
                "accessCode": "TESTCODE",
                "grantedAt": datetime(2023, 12, 1, 12, 0, 0),
                "accessTier": "early_access",
            }
        }

        mock_collection = mock_db_client.collection.return_value
        mock_collection.document.return_value.get.return_value = mock_doc

        result = service.get_user_access_info("user123")

        assert result["hasAccess"] is True
        assert result["accessCode"] == "TESTCODE"
        assert result["accessTier"] == "early_access"
        assert isinstance(result["grantedAt"], datetime)

    def test_get_access_code_stats(self, service, mock_db_client):
        """Test getting access code statistics."""
        # Mock Firestore queries for stats
        mock_collection = mock_db_client.collection.return_value

        # Mock different status queries
        mock_active = [Mock() for _ in range(10)]
        mock_used = [Mock() for _ in range(5)]
        mock_expired = [Mock() for _ in range(2)]

        def mock_where_query(field, op, value):
            mock_query = Mock()
            if value == "active":
                mock_query.get.return_value = mock_active
            elif value == "used":
                mock_query.get.return_value = mock_used
            elif value == "expired":
                mock_query.get.return_value = mock_expired
            return mock_query

        mock_collection.where = mock_where_query

        # Mock all codes query for redemption count
        mock_all_codes = []
        for i in range(17):  # Total codes
            mock_doc = Mock()
            mock_doc.to_dict.return_value = {"usedCount": 1 if i < 5 else 0}
            mock_all_codes.append(mock_doc)
        mock_collection.get.return_value = mock_all_codes

        # Mock users with access
        mock_users = [Mock() for _ in range(8)]

        def mock_collection_call(name):
            if name == "access_codes":
                return mock_collection
            elif name == "users":
                mock_users_collection = Mock()
                mock_users_collection.where.return_value.get.return_value = mock_users
                return mock_users_collection

        mock_db_client.collection = mock_collection_call

        stats = service.get_access_code_stats()

        assert stats["totalCodes"] == 17
        assert stats["activeCodes"] == 10
        assert stats["usedCodes"] == 5
        assert stats["expiredCodes"] == 2
        assert stats["totalRedemptions"] == 5
        assert stats["usersWithAccess"] == 8
