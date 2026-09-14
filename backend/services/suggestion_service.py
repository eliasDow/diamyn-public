"""
Suggestion Service for generating AI-powered message suggestions.
Provides lightweight LLM-based suggestion generation for the chat interface.
"""

import json
import logging
import uuid
from typing import Any, Dict, List

from google.genai import types

from .base_llm_service import BaseLLMService


class SuggestionService(BaseLLMService):
    """Service class for generating contextual message suggestions."""

    def __init__(self):
        """Initialize the suggestion service."""
        super().__init__()
        self.logger = logging.getLogger(__name__)

    def generate_suggestions(
        self,
        tags: List[Dict[str, Any]],
        linked_files: List[Dict[str, Any]],
        max_suggestions: int = 4,
    ) -> List[Dict[str, Any]]:
        """
        Generate contextual message suggestions based on tags and files.

        Args:
            tags: List of tag objects with content (shapes)
            linked_files: List of linked file objects
            max_suggestions: Maximum number of suggestions to generate

        Returns:
            List of suggestion objects with id, text, and shortText
        """

        # Build the prompt
        prompt = self._build_suggestion_prompt(tags, linked_files, max_suggestions)

        try:
            # Configure for fast, consistent responses
            config = types.GenerateContentConfig(
                temperature=0.3,
                max_output_tokens=600,
                response_mime_type="application/json",
            )

            response = self.client.models.generate_content(
                model=self.model_name,
                contents=[prompt],
                config=config,
            )

            # Parse the response
            suggestions = self._parse_suggestions(response.text, max_suggestions)

            return suggestions

        except Exception as e:
            self.logger.error(f"Failed to generate suggestions: {e}")
            # Return fallback suggestions on error
            return self._get_fallback_suggestions(tags, linked_files)

    def _build_suggestion_prompt(
        self,
        tags: List[Dict[str, Any]],
        linked_files: List[Dict[str, Any]],
        max_suggestions: int,
    ) -> str:
        """Build a focused prompt for suggestion generation."""

        # Determine if we have multiple tags
        num_tags = len(tags)
        multi_tag_instruction = ""
        if num_tags > 1:
            tag_names = [t.get("name", "Unknown") for t in tags[:3]]
            multi_tag_instruction = f"\n- IMPORTANT: {num_tags} tags are attached. Include suggestions that update ALL tags together (e.g., 'Update {', '.join(tag_names)} from ...')."

        prompt_parts = [
            f"Generate exactly {max_suggestions} specific update suggestions for a PowerPoint slide deck.",
            "",
            "The user wants to update their slides with data from attached files. All suggestions should be variations of update requests.",
            "",
            "ATTACHED CONTEXT:",
            "",
        ]

        # Add detailed tag context with slide info
        if tags:
            prompt_parts.append("TAGS (slide content to update):")
            for tag in tags[:3]:
                tag_name = tag.get("name", "Unknown")
                content = tag.get("content", [])

                for i, item in enumerate(content[:3]):
                    pass

                # Gather detailed info about shapes with their slide numbers
                shape_details = []
                for item in content[:5]:
                    shape_type = item.get("shapeType", "unknown")
                    slide_idx = item.get("slideIndex")
                    if slide_idx is not None:
                        # slideIndex comes from COM layer as 1-based (actual slide number)
                        shape_details.append(f"{shape_type} on slide {slide_idx}")
                    else:
                        shape_details.append(shape_type)

                if shape_details:
                    prompt_parts.append(
                        f"  - Tag '{tag_name}': contains {', '.join(shape_details)}"
                    )
                else:
                    prompt_parts.append(f"  - Tag '{tag_name}'")
            prompt_parts.append("")

        # Add file context with names
        if linked_files:
            prompt_parts.append("FILES (data sources for updates):")
            for file in linked_files[:3]:
                file_name = file.get("name", "Unknown file")
                prompt_parts.append(f"  - '{file_name}'")
            prompt_parts.append("")

        prompt_parts.extend(
            [
                "REQUIREMENTS:",
                "- All suggestions must start with 'Update' (capitalized, not all-caps)",
                "- CRITICAL: Only use the EXACT tag names, file names, and slide numbers listed above.",
                "- Do NOT invent or guess any names or numbers. Only reference what is explicitly listed.",
                "- If a tag contains a chart on slide 3, say 'slide 3', not any other number.",
                "- Each suggestion should specify WHAT to update and FROM WHERE",
                f"- Maximum 70 characters per suggestion{multi_tag_instruction}",
                "",
                "Return a JSON array with this exact format:",
                '[{"text": "full suggestion text", "shortText": "truncated version if over 35 chars..."}]',
                "",
                "If the full text is 35 characters or less, shortText should be the same as text.",
                "If longer, shortText should be truncated with '...' at 35 chars.",
            ]
        )

        return "\n".join(prompt_parts)

    def _parse_suggestions(
        self, response_text: str, max_suggestions: int
    ) -> List[Dict[str, Any]]:
        """Parse the LLM response into suggestion objects."""

        try:
            # Clean the response text
            text = response_text.strip()

            # Handle markdown code blocks
            if text.startswith("```"):
                lines = text.split("\n")
                # Remove first and last lines (```json and ```)
                text = "\n".join(
                    lines[1:-1] if lines[-1].strip() == "```" else lines[1:]
                )

            # Parse JSON
            suggestions_raw = json.loads(text)

            if not isinstance(suggestions_raw, list):
                suggestions_raw = [suggestions_raw]

            # Build suggestion objects with IDs
            suggestions = []
            for item in suggestions_raw[:max_suggestions]:
                if isinstance(item, dict) and "text" in item:
                    full_text = item["text"]
                    short_text = item.get("shortText", full_text)

                    # Ensure shortText is properly truncated
                    if len(short_text) > 38:
                        short_text = short_text[:35] + "..."

                    suggestions.append(
                        {
                            "id": str(uuid.uuid4())[:8],
                            "text": full_text,
                            "shortText": short_text,
                        }
                    )

            return suggestions

        except json.JSONDecodeError as e:
            self.logger.warning(f"Failed to parse suggestions JSON: {e}")
            return []
        except Exception as e:
            self.logger.warning(f"Error parsing suggestions: {e}")
            return []

    def _get_fallback_suggestions(
        self, tags: List[Dict[str, Any]], linked_files: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        """Generate fallback suggestions when LLM fails."""

        suggestions = []

        # Get tag and file names for specific suggestions
        first_tag_name = tags[0].get("name", "tag") if tags else None
        first_file_name = linked_files[0].get("name", "file") if linked_files else None

        # Get all tag names for multi-tag suggestions
        all_tag_names = [t.get("name", "tag") for t in tags] if tags else []

        # Check what content types are available and gather slide info
        has_tables = False
        has_charts = False
        slide_numbers = set()

        for tag in tags:
            for content in tag.get("content", []):
                shape_type = content.get("shapeType", "")
                slide_idx = content.get("slideIndex")
                if slide_idx is not None:
                    # slideIndex comes from COM layer as 1-based (actual slide number)
                    slide_numbers.add(slide_idx)
                if shape_type == "table":
                    has_tables = True
                elif shape_type == "chart":
                    has_charts = True
                elif shape_type == "text":
                    pass

        min(slide_numbers) if slide_numbers else None

        # Generate fallback update suggestions
        if first_tag_name and first_file_name:
            # If multiple tags, add suggestion to update all
            if len(all_tag_names) > 1:
                combined_tags = ", ".join(all_tag_names[:3])
                suggestions.append(
                    {
                        "id": "fb0",
                        "text": f"Update {combined_tags} from {first_file_name}",
                        "shortText": "Update all tags from...",
                    }
                )

            suggestions.append(
                {
                    "id": "fb1",
                    "text": f"Update {first_tag_name} from {first_file_name}",
                    "shortText": f"Update {first_tag_name} from...",
                }
            )
            if has_charts:
                suggestions.append(
                    {
                        "id": "fb2",
                        "text": f"Update {first_tag_name} chart from {first_file_name}",
                        "shortText": f"Update {first_tag_name} chart...",
                    }
                )
            if has_tables:
                suggestions.append(
                    {
                        "id": "fb3",
                        "text": f"Update {first_tag_name} table from {first_file_name}",
                        "shortText": f"Update {first_tag_name} table...",
                    }
                )

        elif first_tag_name:
            suggestions.append(
                {
                    "id": "fb1",
                    "text": f"Update {first_tag_name}",
                    "shortText": f"Update {first_tag_name}",
                }
            )

        elif first_file_name:
            suggestions.append(
                {
                    "id": "fb1",
                    "text": f"Update from {first_file_name}",
                    "shortText": f"Update from {first_file_name[:20]}...",
                }
            )

        # Ensure we have at least some suggestions
        if not suggestions:
            suggestions = [
                {
                    "id": "fb0",
                    "text": "Update with latest data",
                    "shortText": "Update with latest data",
                }
            ]

        return suggestions[:4]
