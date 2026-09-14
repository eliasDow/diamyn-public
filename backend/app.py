"""
Main Flask application with modular route organization.
Clean, focused entry point that registers blueprints from route modules.
"""

from dotenv import load_dotenv

load_dotenv()

import os

from flask import Flask
from flask_cors import CORS

from content_manager.routes import content_manager_bp

# Import existing blueprints
from gcs_upload import gcs_bp
from routes.access_routes import access_bp

# Import blueprints from route modules
from routes.api_routes import api_bp
from routes.conversation_routes import conversation_bp
from routes.file_routes import file_bp
from routes.google_routes import google_bp
from routes.microsoft_routes import microsoft_bp
from routes.tag_routes import tag_bp
from routes.test_runner import test_runner_bp

# Configure structured logging


def create_app():
    """Application factory function."""
    app = Flask(__name__)

    # Configure CORS
    CORS(app, supports_credentials=True)

    # Register blueprints
    app.register_blueprint(
        api_bp
    )  # Core API routes (autocomplete, text-refine, health)
    app.register_blueprint(conversation_bp)  # Conversation management routes
    app.register_blueprint(file_bp)  # File upload/download routes
    app.register_blueprint(tag_bp)  # Tag processing routes (regular and streaming)
    app.register_blueprint(access_bp)  # Early access code routes

    # Only register test runner in ephemeral environments for security
    if os.getenv("ENVIRONMENT") == "ephemeral":
        app.register_blueprint(
            test_runner_bp
        )  # Test runner for individual Postman tests (ephemeral only)

    app.register_blueprint(gcs_bp)  # Existing GCS blueprint
    app.register_blueprint(content_manager_bp)  # Existing content manager blueprint
    app.register_blueprint(microsoft_bp)  # Microsoft OAuth routes
    app.register_blueprint(google_bp)  # Google OAuth routes

    return app


# Create the application
app = create_app()


if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=8080)
