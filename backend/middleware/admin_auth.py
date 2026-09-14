"""
ABOUTME: Admin authentication decorators for role-based access control.
ABOUTME: Provides decorators for protecting admin endpoints with database-driven role checking.
"""

import functools

from flask import jsonify

from middleware.auth import get_user_id_from_auth, require_auth
from services.admin_service import admin_service
from utils.logging import log_structured


def require_admin(f):
    """
    Decorator to require admin role for accessing an endpoint.

    Usage:
        @require_admin
        def admin_endpoint():
            return jsonify({'message': 'Admin only'})

    Returns:
        flask.Response: 403 error if user is not admin, otherwise calls the decorated function
    """

    @functools.wraps(f)
    def decorated_function(*args, **kwargs):
        # First check authentication
        auth_resp = require_auth()
        if auth_resp:
            return auth_resp

        # Get user ID from auth
        user_id = get_user_id_from_auth()
        if not user_id:
            log_structured("warning", "Admin endpoint access without valid user ID")
            return jsonify({"error": "Unable to identify user"}), 400

        # Check admin role
        if not admin_service.user_is_admin(user_id):
            log_structured(
                "warning",
                "Non-admin user attempted admin endpoint access",
                user_id=user_id,
                endpoint=f.__name__,
            )
            return jsonify({"error": "Admin access required"}), 403

        # User is admin, proceed with the request
        log_structured(
            "info", "Admin endpoint accessed", user_id=user_id, endpoint=f.__name__
        )
        return f(*args, **kwargs)

    return decorated_function


def require_role(role):
    """
    Decorator to require a specific role for accessing an endpoint.

    Args:
        role (str): The required role

    Usage:
        @require_role('moderator')
        def moderator_endpoint():
            return jsonify({'message': 'Moderator only'})

    Returns:
        function: Decorator function
    """

    def decorator(f):
        @functools.wraps(f)
        def decorated_function(*args, **kwargs):
            # First check authentication
            auth_resp = require_auth()
            if auth_resp:
                return auth_resp

            # Get user ID from auth
            user_id = get_user_id_from_auth()
            if not user_id:
                log_structured(
                    "warning",
                    f"Role-protected endpoint access without valid user ID (role: {role})",
                )
                return jsonify({"error": "Unable to identify user"}), 400

            # Check required role
            if not admin_service.user_has_role(user_id, role):
                log_structured(
                    "warning",
                    "User without required role attempted endpoint access",
                    user_id=user_id,
                    required_role=role,
                    endpoint=f.__name__,
                )
                return jsonify({"error": f'Role "{role}" required'}), 403

            # User has required role, proceed with the request
            log_structured(
                "info",
                "Role-protected endpoint accessed",
                user_id=user_id,
                role=role,
                endpoint=f.__name__,
            )
            return f(*args, **kwargs)

        return decorated_function

    return decorator


def require_any_role(roles):
    """
    Decorator to require any of the specified roles for accessing an endpoint.

    Args:
        roles (list): List of acceptable roles

    Usage:
        @require_any_role(['admin', 'moderator'])
        def staff_endpoint():
            return jsonify({'message': 'Admin or moderator only'})

    Returns:
        function: Decorator function
    """

    def decorator(f):
        @functools.wraps(f)
        def decorated_function(*args, **kwargs):
            # First check authentication
            auth_resp = require_auth()
            if auth_resp:
                return auth_resp

            # Get user ID from auth
            user_id = get_user_id_from_auth()
            if not user_id:
                log_structured(
                    "warning",
                    f"Multi-role endpoint access without valid user ID (roles: {roles})",
                )
                return jsonify({"error": "Unable to identify user"}), 400

            # Check if user has any of the required roles
            if not admin_service.user_has_any_role(user_id, roles):
                log_structured(
                    "warning",
                    "User without required roles attempted endpoint access",
                    user_id=user_id,
                    required_roles=roles,
                    endpoint=f.__name__,
                )
                return jsonify(
                    {"error": f"One of these roles required: {', '.join(roles)}"}
                ), 403

            # User has at least one required role, proceed with the request
            user_roles = admin_service.get_user_roles(user_id)
            matching_roles = list(user_roles.intersection(set(roles)))
            log_structured(
                "info",
                "Multi-role endpoint accessed",
                user_id=user_id,
                matching_roles=matching_roles,
                endpoint=f.__name__,
            )
            return f(*args, **kwargs)

        return decorated_function

    return decorator


def require_admin_or_self(user_id_param="user_id"):
    """
    Decorator to require admin role OR the user accessing their own data.
    Useful for endpoints that allow users to access their own data or admins to access anyone's data.

    Args:
        user_id_param (str): Name of the parameter containing the target user ID

    Usage:
        @require_admin_or_self('user_id')
        def get_user_data(user_id):
            return jsonify({'data': f'Data for user {user_id}'})

    Returns:
        function: Decorator function
    """

    def decorator(f):
        @functools.wraps(f)
        def decorated_function(*args, **kwargs):
            # First check authentication
            auth_resp = require_auth()
            if auth_resp:
                return auth_resp

            # Get current user ID from auth
            current_user_id = get_user_id_from_auth()
            if not current_user_id:
                log_structured(
                    "warning", "Admin-or-self endpoint access without valid user ID"
                )
                return jsonify({"error": "Unable to identify user"}), 400

            # Get the target user ID from parameters
            target_user_id = kwargs.get(user_id_param)
            if not target_user_id:
                log_structured(
                    "error",
                    "Admin-or-self endpoint missing target user ID parameter",
                    param=user_id_param,
                    endpoint=f.__name__,
                )
                return jsonify({"error": "Missing user ID parameter"}), 400

            # Check if user is admin OR accessing their own data
            is_admin = admin_service.user_is_admin(current_user_id)
            is_self = current_user_id == target_user_id

            if not (is_admin or is_self):
                log_structured(
                    "warning",
                    "Unauthorized access attempt to user data",
                    current_user_id=current_user_id,
                    target_user_id=target_user_id,
                    endpoint=f.__name__,
                )
                return jsonify(
                    {"error": "Access denied. Admin role or own data access required."}
                ), 403

            # Access granted
            access_type = "admin" if is_admin else "self"
            log_structured(
                "info",
                "Admin-or-self endpoint accessed",
                current_user_id=current_user_id,
                target_user_id=target_user_id,
                access_type=access_type,
                endpoint=f.__name__,
            )
            return f(*args, **kwargs)

        return decorated_function

    return decorator
