"""
Unit tests for admin authentication decorators.
Tests role-based access control decorators.
"""

from unittest.mock import patch

import pytest
from flask import Flask, jsonify

from middleware.admin_auth import (
    require_admin,
    require_admin_or_self,
    require_any_role,
    require_role,
)


@pytest.fixture
def app():
    """Flask app for testing."""
    app = Flask(__name__)
    return app


@pytest.fixture
def client(app):
    """Flask test client."""
    return app.test_client()


class TestRequireAdminDecorator:
    """Test cases for @require_admin decorator."""

    def test_require_admin_success(self, app, client):
        """Test successful admin access."""

        @app.route("/admin-endpoint")
        @require_admin
        def admin_endpoint():
            return jsonify({"message": "Admin access granted"})

        with (
            patch("middleware.admin_auth.require_auth", return_value=None),
            patch(
                "middleware.admin_auth.get_user_id_from_auth", return_value="admin_user"
            ),
            patch("middleware.admin_auth.admin_service") as mock_service,
        ):
            mock_service.user_is_admin.return_value = True

            response = client.get("/admin-endpoint")

            assert response.status_code == 200
            assert response.json["message"] == "Admin access granted"
            mock_service.user_is_admin.assert_called_with("admin_user")

    def test_require_admin_auth_failed(self, app, client):
        """Test admin endpoint with authentication failure."""

        @app.route("/admin-endpoint")
        @require_admin
        def admin_endpoint():
            return jsonify({"message": "Should not reach here"})

        with app.app_context():
            with patch("middleware.admin_auth.require_auth") as mock_auth:
                # Mock auth failure - return a proper Flask Response
                from flask import Response

                mock_auth.return_value = Response("Unauthorized", status=401)

                response = client.get("/admin-endpoint")

                assert response.status_code == 401
                assert "Unauthorized" in response.get_data(as_text=True)

    def test_require_admin_no_user_id(self, app, client):
        """Test admin endpoint with no user ID."""

        @app.route("/admin-endpoint")
        @require_admin
        def admin_endpoint():
            return jsonify({"message": "Should not reach here"})

        with (
            patch("middleware.admin_auth.require_auth", return_value=None),
            patch("middleware.admin_auth.get_user_id_from_auth", return_value=None),
        ):
            response = client.get("/admin-endpoint")

            assert response.status_code == 400
            assert response.json["error"] == "Unable to identify user"

    def test_require_admin_not_admin(self, app, client):
        """Test admin endpoint with non-admin user."""

        @app.route("/admin-endpoint")
        @require_admin
        def admin_endpoint():
            return jsonify({"message": "Should not reach here"})

        with (
            patch("middleware.admin_auth.require_auth", return_value=None),
            patch(
                "middleware.admin_auth.get_user_id_from_auth",
                return_value="regular_user",
            ),
            patch("middleware.admin_auth.admin_service") as mock_service,
        ):
            mock_service.user_is_admin.return_value = False

            response = client.get("/admin-endpoint")

            assert response.status_code == 403
            assert response.json["error"] == "Admin access required"


class TestRequireRoleDecorator:
    """Test cases for @require_role decorator."""

    def test_require_role_success(self, app, client):
        """Test successful role access."""

        @app.route("/moderator-endpoint")
        @require_role("moderator")
        def moderator_endpoint():
            return jsonify({"message": "Moderator access granted"})

        with (
            patch("middleware.admin_auth.require_auth", return_value=None),
            patch(
                "middleware.admin_auth.get_user_id_from_auth", return_value="mod_user"
            ),
            patch("middleware.admin_auth.admin_service") as mock_service,
        ):
            mock_service.user_has_role.return_value = True

            response = client.get("/moderator-endpoint")

            assert response.status_code == 200
            assert response.json["message"] == "Moderator access granted"
            mock_service.user_has_role.assert_called_with("mod_user", "moderator")

    def test_require_role_insufficient_permission(self, app, client):
        """Test role endpoint with user lacking required role."""

        @app.route("/moderator-endpoint")
        @require_role("moderator")
        def moderator_endpoint():
            return jsonify({"message": "Should not reach here"})

        with (
            patch("middleware.admin_auth.require_auth", return_value=None),
            patch(
                "middleware.admin_auth.get_user_id_from_auth",
                return_value="regular_user",
            ),
            patch("middleware.admin_auth.admin_service") as mock_service,
        ):
            mock_service.user_has_role.return_value = False

            response = client.get("/moderator-endpoint")

            assert response.status_code == 403
            assert 'Role "moderator" required' in response.json["error"]


class TestRequireAnyRoleDecorator:
    """Test cases for @require_any_role decorator."""

    def test_require_any_role_success(self, app, client):
        """Test successful access with one of multiple roles."""

        @app.route("/staff-endpoint")
        @require_any_role(["admin", "moderator"])
        def staff_endpoint():
            return jsonify({"message": "Staff access granted"})

        with (
            patch("middleware.admin_auth.require_auth", return_value=None),
            patch(
                "middleware.admin_auth.get_user_id_from_auth", return_value="staff_user"
            ),
            patch("middleware.admin_auth.admin_service") as mock_service,
        ):
            mock_service.user_has_any_role.return_value = True
            mock_service.get_user_roles.return_value = {"moderator", "editor"}

            response = client.get("/staff-endpoint")

            assert response.status_code == 200
            assert response.json["message"] == "Staff access granted"
            mock_service.user_has_any_role.assert_called_with(
                "staff_user", ["admin", "moderator"]
            )

    def test_require_any_role_insufficient_permission(self, app, client):
        """Test any role endpoint with user lacking all required roles."""

        @app.route("/staff-endpoint")
        @require_any_role(["admin", "moderator"])
        def staff_endpoint():
            return jsonify({"message": "Should not reach here"})

        with (
            patch("middleware.admin_auth.require_auth", return_value=None),
            patch(
                "middleware.admin_auth.get_user_id_from_auth",
                return_value="regular_user",
            ),
            patch("middleware.admin_auth.admin_service") as mock_service,
        ):
            mock_service.user_has_any_role.return_value = False

            response = client.get("/staff-endpoint")

            assert response.status_code == 403
            assert (
                "One of these roles required: admin, moderator"
                in response.json["error"]
            )


class TestRequireAdminOrSelfDecorator:
    """Test cases for @require_admin_or_self decorator."""

    def test_require_admin_or_self_admin_access(self, app, client):
        """Test admin accessing any user's data."""

        @app.route("/user/<user_id>/data")
        @require_admin_or_self("user_id")
        def get_user_data(user_id):
            return jsonify({"data": f"Data for user {user_id}"})

        with (
            patch("middleware.admin_auth.require_auth", return_value=None),
            patch(
                "middleware.admin_auth.get_user_id_from_auth", return_value="admin_user"
            ),
            patch("middleware.admin_auth.admin_service") as mock_service,
        ):
            mock_service.user_is_admin.return_value = True

            response = client.get("/user/other_user/data")

            assert response.status_code == 200
            assert "Data for user other_user" in response.json["data"]

    def test_require_admin_or_self_self_access(self, app, client):
        """Test user accessing their own data."""

        @app.route("/user/<user_id>/data")
        @require_admin_or_self("user_id")
        def get_user_data(user_id):
            return jsonify({"data": f"Data for user {user_id}"})

        with (
            patch("middleware.admin_auth.require_auth", return_value=None),
            patch(
                "middleware.admin_auth.get_user_id_from_auth",
                return_value="regular_user",
            ),
            patch("middleware.admin_auth.admin_service") as mock_service,
        ):
            mock_service.user_is_admin.return_value = False

            response = client.get("/user/regular_user/data")

            assert response.status_code == 200
            assert "Data for user regular_user" in response.json["data"]

    def test_require_admin_or_self_unauthorized(self, app, client):
        """Test user accessing another user's data without admin role."""

        @app.route("/user/<user_id>/data")
        @require_admin_or_self("user_id")
        def get_user_data(user_id):
            return jsonify({"message": "Should not reach here"})

        with (
            patch("middleware.admin_auth.require_auth", return_value=None),
            patch(
                "middleware.admin_auth.get_user_id_from_auth",
                return_value="regular_user",
            ),
            patch("middleware.admin_auth.admin_service") as mock_service,
        ):
            mock_service.user_is_admin.return_value = False

            response = client.get("/user/other_user/data")

            assert response.status_code == 403
            assert "Access denied" in response.json["error"]

    def test_require_admin_or_self_missing_param(self, app, client):
        """Test admin or self endpoint with missing user ID parameter."""

        # This test is tricky because Flask would normally handle missing params
        # We'll test with a custom route that might not have the parameter
        @app.route("/user-data")
        @require_admin_or_self("user_id")
        def get_user_data():
            return jsonify({"message": "Should not reach here"})

        with (
            patch("middleware.admin_auth.require_auth", return_value=None),
            patch(
                "middleware.admin_auth.get_user_id_from_auth",
                return_value="regular_user",
            ),
        ):
            response = client.get("/user-data")

            assert response.status_code == 400
            assert "Missing user ID parameter" in response.json["error"]


class TestDecoratorIntegration:
    """Integration tests for decorator combinations and edge cases."""

    def test_multiple_decorators(self, app, client):
        """Test endpoint with multiple decorators."""

        @app.route("/super-admin-endpoint")
        @require_admin
        @require_role("super_admin")
        def super_admin_endpoint():
            return jsonify({"message": "Super admin access"})

        with (
            patch("middleware.admin_auth.require_auth", return_value=None),
            patch(
                "middleware.admin_auth.get_user_id_from_auth", return_value="super_user"
            ),
            patch("middleware.admin_auth.admin_service") as mock_service,
        ):
            # User is admin and has super_admin role
            mock_service.user_is_admin.return_value = True
            mock_service.user_has_role.return_value = True

            response = client.get("/super-admin-endpoint")

            assert response.status_code == 200
            assert response.json["message"] == "Super admin access"

    def test_decorator_preserves_function_metadata(self):
        """Test that decorators preserve function metadata."""

        @require_admin
        def test_function():
            """Test function docstring."""
            pass

        # Function name and docstring should be preserved
        assert test_function.__name__ == "test_function"
        assert "Test function docstring" in test_function.__doc__

    @patch("middleware.admin_auth.log_structured")
    def test_decorators_log_access_attempts(self, mock_log, app, client):
        """Test that decorators log access attempts."""

        @app.route("/logged-endpoint")
        @require_admin
        def logged_endpoint():
            return jsonify({"message": "Success"})

        with (
            patch("middleware.admin_auth.require_auth", return_value=None),
            patch(
                "middleware.admin_auth.get_user_id_from_auth", return_value="admin_user"
            ),
            patch("middleware.admin_auth.admin_service") as mock_service,
        ):
            mock_service.user_is_admin.return_value = True

            client.get("/logged-endpoint")

            # Should log successful access
            mock_log.assert_called()
            # Find the call that logs successful access
            successful_calls = [
                call
                for call in mock_log.call_args_list
                if call[0][0] == "info" and "Admin endpoint accessed" in call[0][1]
            ]
            assert len(successful_calls) > 0
