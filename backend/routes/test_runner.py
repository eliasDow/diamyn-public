#!/usr/bin/env python3
"""
Test runner endpoint for individual Postman test execution.
Allows mobile interface to run specific tests on demand.
"""

import json
import os

import requests
from flask import Blueprint, jsonify, request
from flask_cors import cross_origin

from middleware.auth import require_auth

test_runner_bp = Blueprint("test_runner", __name__)


@test_runner_bp.route("/api/test-runner/collection", methods=["GET"])
@cross_origin(origins="*")
@require_auth
def get_postman_collection():
    """Get the Postman collection structure for UI display. EPHEMERAL ENVIRONMENTS ONLY."""
    # Security check: Only allow in ephemeral environments
    if os.getenv("ENVIRONMENT") != "ephemeral":
        return jsonify(
            {"error": "Test runner only available in ephemeral environments"}
        ), 403

    try:
        # Read the collection file
        collection_path = os.path.join(
            os.path.dirname(os.path.dirname(os.path.dirname(__file__))),
            "diamyn-postman.json",
        )

        if not os.path.exists(collection_path):
            return jsonify({"error": "Postman collection not found"}), 404

        with open(collection_path, "r") as f:
            collection = json.load(f)

        # Extract test items with simplified structure for UI
        tests = []
        for item in collection.get("item", []):
            test_info = {
                "id": item.get("name", "").replace(" ", "_").lower(),
                "name": item.get("name", "Unnamed Test"),
                "description": item.get("description", ""),
                "method": item.get("request", {}).get("method", "GET"),
                "url": item.get("request", {}).get("url", {}),
                "hasAuth": bool(item.get("request", {}).get("auth")),
                "hasBody": bool(item.get("request", {}).get("body")),
                "tests": item.get("event", []),
            }
            tests.append(test_info)

        return jsonify(
            {
                "collection": {
                    "name": collection.get("info", {}).get("name", "Diamyn API Tests"),
                    "description": collection.get("info", {}).get("description", ""),
                    "tests": tests,
                }
            }
        )

    except Exception as e:
        return jsonify({"error": f"Failed to load collection: {str(e)}"}), 500


@test_runner_bp.route("/api/test-runner/execute", methods=["POST"])
@cross_origin(origins="*")
@require_auth
def execute_individual_test():
    """Execute a single Postman test request. EPHEMERAL ENVIRONMENTS ONLY."""
    # Security check: Only allow in ephemeral environments
    if os.getenv("ENVIRONMENT") != "ephemeral":
        return jsonify(
            {"error": "Test runner only available in ephemeral environments"}
        ), 403

    try:
        data = request.get_json()
        test_id = data.get("test_id")
        base_url = data.get("base_url")
        auth_config = data.get("auth", {})

        if not test_id or not base_url:
            return jsonify({"error": "test_id and base_url are required"}), 400

        # Load the collection
        collection_path = os.path.join(
            os.path.dirname(os.path.dirname(os.path.dirname(__file__))),
            "diamyn-postman.json",
        )

        if not os.path.exists(collection_path):
            return jsonify({"error": "Postman collection not found"}), 404

        with open(collection_path, "r") as f:
            collection = json.load(f)

        # Find the specific test
        target_test = None
        for item in collection.get("item", []):
            item_id = item.get("name", "").replace(" ", "_").lower()
            if item_id == test_id:
                target_test = item
                break

        if not target_test:
            return jsonify({"error": f"Test {test_id} not found"}), 404

        # Execute the test
        result = execute_postman_request(target_test, base_url, auth_config)

        return jsonify(result)

    except Exception as e:
        return jsonify({"error": f"Test execution failed: {str(e)}"}), 500


def execute_postman_request(test_item, base_url, auth_config):
    """Execute a single Postman request and return results."""
    try:
        request_config = test_item.get("request", {})
        method = request_config.get("method", "GET").upper()

        # Build URL
        url_config = request_config.get("url", {})
        if isinstance(url_config, str):
            full_url = url_config.replace("{{base_url}}", base_url.rstrip("/"))
        else:
            path_parts = url_config.get("path", [])
            path = "/" + "/".join(path_parts) if path_parts else "/"
            full_url = base_url.rstrip("/") + path

        # Set up headers
        headers = {"Content-Type": "application/json"}

        # Handle authentication
        auth_data = request_config.get("auth", {})
        if auth_data or auth_config:
            auth_header = build_auth_header(auth_data, auth_config)
            if auth_header:
                headers["Authorization"] = auth_header

        # Handle request body
        body_data = None
        if method in ["POST", "PUT", "PATCH"]:
            body_config = request_config.get("body", {})
            if body_config.get("mode") == "raw":
                try:
                    body_data = json.loads(body_config.get("raw", "{}"))
                except json.JSONDecodeError:
                    body_data = body_config.get("raw", "")

        # Make the request
        import time

        time.time()
        response = requests.request(
            method=method,
            url=full_url,
            headers=headers,
            json=body_data if isinstance(body_data, dict) else None,
            data=body_data if isinstance(body_data, str) else None,
            timeout=30,
        )

        # Parse response
        try:
            response_data = response.json()
        except json.JSONDecodeError:
            response_data = response.text

        # Run Postman tests if they exist
        test_results = []
        test_events = test_item.get("event", [])
        for event in test_events:
            if event.get("listen") == "test":
                test_script = event.get("script", {})
                test_exec = test_script.get("exec", [])

                # Simple test execution - check for common patterns
                for test_line in test_exec:
                    if (
                        "pm.expect(pm.response.code).to.be.oneOf([200, 201])"
                        in test_line
                    ):
                        passed = response.status_code in [200, 201]
                        test_results.append(
                            {
                                "name": "Successful POST request",
                                "passed": passed,
                                "message": f"Expected 200/201, got {response.status_code}",
                            }
                        )

        return {
            "success": True,
            "test_name": test_item.get("name", "Unknown Test"),
            "request": {
                "method": method,
                "url": full_url,
                "headers": dict(headers),
                "body": body_data,
            },
            "response": {
                "status_code": response.status_code,
                "status_text": response.reason,
                "headers": dict(response.headers),
                "data": response_data,
                "size": len(response.content),
                "time_ms": int(response.elapsed.total_seconds() * 1000),
            },
            "tests": test_results,
        }

    except requests.exceptions.RequestException as e:
        return {
            "success": False,
            "error": f"Request failed: {str(e)}",
            "test_name": test_item.get("name", "Unknown Test"),
        }
    except Exception as e:
        return {
            "success": False,
            "error": f"Execution error: {str(e)}",
            "test_name": test_item.get("name", "Unknown Test"),
        }


def build_auth_header(postman_auth, mobile_auth):
    """Build authorization header from Postman collection auth or mobile override."""

    # Mobile auth takes precedence
    if mobile_auth:
        auth_type = mobile_auth.get("type")
        if auth_type == "bearer":
            token = mobile_auth.get("token")
            return f"Bearer {token}" if token else None
        elif auth_type == "basic":
            username = mobile_auth.get("username")
            password = mobile_auth.get("password")
            if username and password:
                import base64

                credentials = base64.b64encode(
                    f"{username}:{password}".encode()
                ).decode()
                return f"Basic {credentials}"

    # Fall back to Postman collection auth
    if postman_auth:
        auth_type = postman_auth.get("type")
        if auth_type == "bearer":
            bearer_config = postman_auth.get("bearer", [])
            for item in bearer_config:
                if item.get("key") == "token":
                    token = item.get("value")
                    return f"Bearer {token}" if token else None

    return None


@test_runner_bp.route("/api/test-runner/health", methods=["GET"])
@cross_origin(origins="*")
def test_runner_health():
    """Health check for test runner service."""
    return jsonify(
        {
            "status": "ok",
            "service": "test-runner",
            "endpoints": [
                "/api/test-runner/collection",
                "/api/test-runner/execute",
                "/api/test-runner/health",
            ],
        }
    )
