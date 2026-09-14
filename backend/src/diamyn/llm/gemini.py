"""Gemini transport; domain validation remains authoritative."""

import json

from google import genai
from google.genai import types


class Gemini:
    def __init__(self, api_key: str, model: str, timeout_ms: int = 60_000):
        self.api_key, self.model, self.timeout_ms = api_key, model, timeout_ms

    def generate(self, *, instruction: str, context: str, schema: dict) -> str:
        # JSON mode supports the full domain schema in the instruction without
        # depending on the provider's subset of JSON Schema keywords.
        instruction += "\nReturn JSON matching this schema:\n" + json.dumps(schema)
        with genai.Client(
            api_key=self.api_key,
            http_options=types.HttpOptions(
                timeout=self.timeout_ms,
                retry_options=types.HttpRetryOptions(attempts=1),
            ),
        ) as client:
            response = client.models.generate_content(
                model=self.model,
                contents=context,
                config=types.GenerateContentConfig(
                    system_instruction=instruction,
                    temperature=0,
                    max_output_tokens=8192,
                    response_mime_type="application/json",
                ),
            )
            if not response.text:
                raise ValueError("Provider returned no proposal")
            return response.text
