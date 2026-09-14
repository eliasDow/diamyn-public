"""
Table Service for handling table autocomplete and validation operations.
Provides LLM-based table completion and data validation.
"""

import json
import pathlib
from typing import Any, Dict, List, Optional

from google.genai import types

from .base_llm_service import BaseLLMService
from .prompt_policy import SOURCE_POLICY


class TableService(BaseLLMService):
    """Service class for table autocomplete and validation operations."""

    def autocomplete_table(
        self,
        table_context: List[List[str]],
        mode: str,
        user_spec: Optional[str] = None,
        file_content: Optional[types.Content] = None,
    ) -> Dict[str, Any]:
        """
        Generate autocomplete suggestions for table cells.

        Args:
            table_context: 2D array representing table data
            mode: 'text' or 'formula' (for compatibility)
            user_spec: Optional user specification
            file_content: Optional file content for reference

        Returns:
            Parsed suggestions in expected format
        """

        # Build prompt for table completion
        prompt = self._build_table_prompt(
            table_context, mode, user_spec, file_content is not None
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
            temperature=0,
            seed=123,
            top_p=1,
            max_output_tokens=32000,
            safety_settings=self._get_safety_settings(),
            system_instruction=[
                SOURCE_POLICY,
                "You are a fast, factual autocomplete assistant for tabular data, returning only valid 2D arrays (lists of lists) as output.",
                "CRITICAL: USER REQUESTS TAKE ABSOLUTE PRIORITY OVER ALL DEFAULT BEHAVIOR.",
                "ALWAYS follow the user specification for formatting. If the user asks for a specific number format, always use it. Prefer user specified format over default.",
                "USER SPECIFICATIONS ARE MANDATORY AND OVERRIDE ALL DEFAULT PROCESSING.",
                "By default, format all numbers greater than or equal to 1,000 with commas as thousands separators (e.g., 150,000).",
                "Never include markdown, explanations, or extra text; only output the array.",
                "Do not use 6e-06 or similar notation for numbers.",
            ],
        )

        try:
            response = self._stream_generate_content(contents, config)
            return self._parse_table_response(response)
        except Exception as e:
            self.logger.error(
                f"Error generating table autocomplete: {e}", exc_info=True
            )
            raise

    def upload_file(self, file_path: str) -> Any:
        """
        Upload a file to Gemini File API.

        Args:
            file_path: Path to file to upload

        Returns:
            Gemini file object
        """
        filepath = pathlib.Path(file_path)
        if not filepath.exists():
            raise FileNotFoundError(f"File not found: {file_path}")

        return self.client.files.upload(file=filepath)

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

    def _build_table_prompt(
        self,
        table_context: List[List[str]],
        mode: str,
        user_spec: Optional[str],
        has_file: bool,
    ) -> str:
        """Build prompt for table autocomplete."""
        prompt = """
You are an autocomplete assistant for PowerPoint tables. You are given the full table as input.
Your job is to generate appropriate values for all empty cells in the table. Fill in all empty cells based on the table context, row/column headers, and the cell's value.
Be careful about columns that are percentage based, this does not always need to add up to 100%.
Return the full table with the original table and completed cells. This should be a 2d array.
An empty cell is defined as an empty string new line in the table. MAKE SURE TO COUNT EMPTY CELLS CORRECTLY.
Usually the last cell present is the start of the row with empty cells.
"""

        if has_file:
            prompt += "\n------IMPORTANT-----\nYou are also given a file. If the table has no empty cells, update all relevant cells according to data in the file. Use the file as the source of truth for any updates or corrections.\n"

        if user_spec:
            prompt += f"\n\n🚨 CRITICAL: USER REQUEST TAKES ABSOLUTE PRIORITY 🚨\n\n**MANDATORY - OVERRIDE ALL DEFAULT BEHAVIOR**\n\nUser Specification: {user_spec}\n\n⚠️  THE ABOVE USER SPECIFICATION MUST BE FOLLOWED EXACTLY. IT OVERRIDES ALL OTHER INSTRUCTIONS, DEFAULT FORMATTING, AND SYSTEM BEHAVIOR. ⚠️\n"

        prompt += (
            "- Format all numbers greater than or equal to 1,000 with commas as thousands separators (e.g., 150,000).\n"
            "- Be careful about columns that are percentage based; these do not always need to add up to 100%.\n"
            "- Return the full table as a valid 2D array, with the original table and completed cells.\n"
            "- Make sure to correct any formatting errors that were originally present in the table.\n"
            "- An empty cell is defined as an empty string/new line in the table. MAKE SURE TO COUNT EMPTY CELLS CORRECTLY.\n"
            "- For every cell that you update, make sure to provide a citation with page number, line number, and section heading like: Page 5, Line 10, Section Heading. If you do not update a cell, you can return citation as null.\n"
            "- Make sure to include the header row if it is included in the original table.\n"
            "- If cell text is 'IMAGE - DO NOT UPDATE', then absolutely do not update it, but rather return an empty string. It is a placeholder for an image.\n"
            "--------BEGIN TABLE-------\n"
        )

        # Add table data
        for i, row in enumerate(table_context):
            prompt += "\t".join(map(str, row))
            if i < len(table_context) - 1:
                prompt += "\n"

        prompt += '-------END TABLE-------\n Respond in JSON format: {"suggestions": [[{value: row1col1Value, citation: citation1}, {value: row1col2Value, citation: citation2}, ...], [value: row2col1Value, citation: citation1}, {value: row2col2Value, citation: citation2}, ...]]}.\nSUGGESTIONS MUST BE A VALID 2D ARRAY. DO NOT ADD ANY ADDITIONAL TEXT. REMOVE ALL MARKDOWN STRINGS.'

        return prompt

    def _parse_table_response(self, response: str) -> Dict[str, Any]:
        """
        Parse table autocomplete response from LLM.

        Args:
            response: Raw response from LLM

        Returns:
            Parsed response data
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
            # Return the parsed data (could be new format with suggestions or old format)
            return data
        except json.JSONDecodeError as e:
            self.logger.error(
                f"Failed to parse JSON from LLM response: {response[:500]}..."
                if len(response) > 500
                else f"Failed to parse JSON from LLM response: {response}"
            )
            raise ValueError("LLM did not return valid JSON") from e
