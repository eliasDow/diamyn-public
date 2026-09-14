"""
Slide Service for handling slide refinement and text shape operations.
Provides LLM-based slide content refinement and analysis.
"""

import json
from typing import Any, Dict, List, Optional

from google.genai import types

from .base_llm_service import BaseLLMService
from .prompt_policy import SOURCE_POLICY


class SlideService(BaseLLMService):
    """Service class for slide refinement and text shape operations."""

    def refine_slides(
        self,
        slide_text: List[Dict[str, Any]],
        user_text: Optional[str] = None,
        file_content: Optional[types.Content] = None,
    ) -> Dict[str, Any]:
        """
        Refine or update slide text shapes using LLM.

        Args:
            slide_text: List of slide text shapes with properties like shapeId, text, etc.
            user_text: Optional user specification for refinement
            file_content: Optional file content for reference

        Returns:
            Dictionary with refinements and summary
        """

        # Build prompt for slide refinement
        prompt = self._build_slide_refinement_prompt(
            slide_text, user_text, file_content is not None
        )

        # Build content based on whether file is attached
        if file_content:
            contents = [
                types.Content(
                    role="user",
                    parts=[
                        types.Part.from_text(text=prompt),
                        types.Part.from_text(text="[REFERENCE FILE]"),
                    ],
                ),
                file_content,
            ]
        else:
            contents = [
                types.Content(role="user", parts=[types.Part.from_text(text=prompt)]),
            ]

        config = types.GenerateContentConfig(
            temperature=0.3,
            top_p=1,
            max_output_tokens=8192,
            safety_settings=self._get_safety_settings(),
            system_instruction=[
                SOURCE_POLICY,
                "You are a professional slide content refinement assistant.",
                "CRITICAL: USER REQUESTS TAKE ABSOLUTE PRIORITY OVER ALL DEFAULT BEHAVIOR.",
                "USER SPECIFICATIONS ARE MANDATORY AND OVERRIDE ALL DEFAULT PROCESSING.",
                "Analyze slide text shapes and provide clear, actionable improvement suggestions.",
                "Focus on clarity, impact, and accuracy while maintaining the original intent.",
                "Return only valid JSON with refinements and summary.",
            ],
        )

        try:
            response = self._stream_generate_content(contents, config)
            return self._parse_slide_refinement_response(response)
        except Exception as e:
            self.logger.error(f"Error generating slide refinement: {e}", exc_info=True)
            raise

    def _stream_generate_content(
        self, contents: List[types.Content], config: types.GenerateContentConfig
    ) -> str:
        """
        Generate content using streaming API.

        Args:
            contents: List of content objects for the request
            config: Generation configuration

        Returns:
            Complete generated text
        """
        try:
            response = self.client.models.generate_content_stream(
                model=self.model_name, contents=contents, config=config
            )

            complete_text = ""
            for chunk in response:
                if chunk.candidates and chunk.candidates[0].content.parts:
                    for part in chunk.candidates[0].content.parts:
                        if hasattr(part, "text") and part.text:
                            complete_text += part.text

            return complete_text.strip()
        except Exception as e:
            self.logger.error(
                f"Error in streaming generate content: {e}", exc_info=True
            )
            raise

    def _build_slide_refinement_prompt(
        self, slide_text: Dict[str, Any], user_text: Optional[str], has_file: bool
    ) -> str:
        """Build prompt for slide text refinement."""
        prompt = """
You are a slide content refinement assistant. You will analyze slide text shapes and suggest improvements.

SLIDE TEXT SHAPES:
"""
        print("slide_text", slide_text)
        # Add each shape's information
        for shape in slide_text.get("shapes", []):
            prompt += f"""
Shape ID: {shape.get("shapeId", "N/A")}
Shape Name: {shape.get("shapeName", "N/A")}
Shape Type: {shape.get("shapeType", "N/A")}
Original Text: {shape.get("text", "")}
Position: Left={shape.get("left", 0)}, Top={shape.get("top", 0)}
Size: Width={shape.get("width", 0)}, Height={shape.get("height", 0)}
Paragraphs: {shape.get("paragraphCount", 0)}
Characters: {shape.get("characterCount", 0)}
Source: {shape.get("source", "N/A")}
Has Text: {shape.get("hasText", False)}
---
"""

        if user_text:
            prompt += f"\n\n🚨 CRITICAL: USER REQUEST TAKES ABSOLUTE PRIORITY 🚨\n\n**MANDATORY - OVERRIDE ALL DEFAULT BEHAVIOR**\n\nUser Specification: {user_text}\n\n⚠️  THE ABOVE USER SPECIFICATION MUST BE FOLLOWED EXACTLY. IT OVERRIDES ALL OTHER INSTRUCTIONS, DEFAULT FORMATTING, AND REFINEMENT APPROACHES. ⚠️\n"

        if has_file:
            prompt += "\n------REFERENCE FILE PROVIDED------\nUse the attached reference file to improve the content accuracy and relevance.\n"

        prompt += """
TASK:
1. Analyze each text shape and suggest improvements
2. Analyze each text shape and suggest updates that are available from the reference file data if available
3. Consider the user specification if provided
4. Maintain the original intent while improving clarity and impact
5. Provide confidence scores for each suggestion

RESPONSE FORMAT (JSON only):
{
  "refinements": [
    {
      "shapeId": number,
      "shapeName": "string",
      "originalText": "string",
      "suggestedText": "string",
      "confidence": number (0.0-1.0),
      "reasoning": "string"
    }
  ],
  "summary": "string"
}

IMPORTANT:
- Only suggest changes for shapes that have text content
- Provide specific reasoning for each suggestion
- It's ok to not suggest changes for some shapes
- Confidence should reflect your certainty (0.0 = uncertain, 1.0 = very confident)
- Summary should provide an overview of the suggested improvements
- Return ONLY valid JSON, no additional text or markdown
"""

        return prompt

    def _parse_slide_refinement_response(self, response: str) -> Dict[str, Any]:
        """
        Parse slide refinement response from LLM.

        Args:
            response: Raw response from LLM

        Returns:
            Parsed response with refinements and summary
        """

        # Strip markdown backticks if present
        response = response.strip()
        if response.startswith("```json"):
            response = response[7:]
        if response.startswith("```"):
            response = response[3:]
        if response.endswith("```"):
            response = response[:-3]
        response = response.strip()

        try:
            data = json.loads(response)

            # Validate required fields
            if "refinements" not in data or "summary" not in data:
                raise ValueError(
                    "Response missing required fields: refinements and summary"
                )

            # Validate refinements structure
            for refinement in data["refinements"]:
                required_fields = [
                    "shapeId",
                    "shapeName",
                    "originalText",
                    "suggestedText",
                    "confidence",
                    "reasoning",
                ]
                for field in required_fields:
                    if field not in refinement:
                        raise ValueError(f"Refinement missing required field: {field}")

            return data
        except json.JSONDecodeError as e:
            self.logger.error(
                f"Failed to parse JSON from slide refinement response: {response[:500]}..."
                if len(response) > 500
                else f"Failed to parse JSON from slide refinement response: {response}"
            )
            raise ValueError(
                "LLM did not return valid JSON for slide refinement"
            ) from e
