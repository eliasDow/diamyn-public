"""
Shared fixtures and configuration for unit tests.
"""

import os

# Set ephemeral environment to enable Basic auth fallback for testing
os.environ["ENVIRONMENT"] = "ephemeral"
os.environ["API_USERNAME"] = "admin"
os.environ["API_PASSWORD"] = "changeme"
