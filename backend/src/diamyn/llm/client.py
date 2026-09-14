"""Only this interface crosses from the workflow into a model provider."""

from typing import Protocol


class ModelClient(Protocol):
    def generate(self, *, instruction: str, context: str, schema: dict) -> str: ...
