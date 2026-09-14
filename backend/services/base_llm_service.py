"""
Base LLM Service for shared configuration and utilities.
Provides common setup and configuration for all LLM service modules.
"""

import logging
import os
from typing import List

from google import genai
from google.genai import types


class BaseLLMService:
    """Base service class providing shared LLM configuration and utilities."""

    def __init__(self):
        """Initialize the base LLM service with API client and configuration."""
        self.logger = logging.getLogger(__name__)
        self._setup_client()
        self._setup_models()

    def _setup_client(self):
        """Initialize Gemini API client with proper authentication."""
        api_key = os.environ.get("GEMINI_API_KEY")

        if not api_key:
            raise ValueError("GEMINI_API_KEY environment variable is required")

        self.client = genai.Client(
            api_key=api_key, http_options=types.HttpOptions(timeout=120_000)
        )

    def _setup_models(self):
        """Configure model names and settings."""
        self.model_name = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash-lite")

    def _get_safety_settings(self) -> List[types.SafetySetting]:
        """Use the provider defaults instead of disabling safety filters."""
        return []
