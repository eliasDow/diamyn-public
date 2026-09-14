"""Parse model output without repairing, guessing, or silently accepting ambiguity."""

import json
from typing import Any

MAX_RESPONSE_CHARACTERS = 1_000_000
MAX_NESTING_DEPTH = 32


class ModelOutputError(ValueError):
    """The response cannot be used as a structured proposal."""


def _unique_object(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result = {}
    for key, value in pairs:
        if key in result:
            raise ModelOutputError("Model output contains duplicate object keys")
        result[key] = value
    return result


def _reject_nonfinite(value: str) -> None:
    raise ModelOutputError("Model output contains a non-finite number")


def parse_json_object(response: str) -> dict[str, Any]:
    """Accept an object or a complete JSON fence; reject truncated or ambiguous output."""
    if not isinstance(response, str) or len(response) > MAX_RESPONSE_CHARACTERS:
        raise ModelOutputError("Model response exceeds the supported size")
    text = response.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines[0].lower() not in ("```", "```json") or lines[-1] != "```":
            raise ModelOutputError("Model response contains an incomplete JSON fence")
        text = "\n".join(lines[1:-1])
    try:
        result = json.loads(
            text, object_pairs_hook=_unique_object, parse_constant=_reject_nonfinite
        )
    except (json.JSONDecodeError, RecursionError) as error:
        raise ModelOutputError("Model response is not complete, valid JSON") from error
    if not isinstance(result, dict):
        raise ModelOutputError("Model response must be a JSON object")
    pending = [(result, 0)]
    while pending:
        value, depth = pending.pop()
        if depth > MAX_NESTING_DEPTH:
            raise ModelOutputError("Model response exceeds the supported nesting depth")
        if isinstance(value, dict):
            pending.extend((item, depth + 1) for item in value.values())
        elif isinstance(value, list):
            pending.extend((item, depth + 1) for item in value)
    return result
