"""
Content Extractor for LLM-guided file content extraction.
Uses LLM to intelligently identify and extract relevant portions of file data for each shape.
"""

import json
import logging
import re
from typing import Any, Dict, Optional, Set

logger = logging.getLogger(__name__)


class ContentExtractor:
    """Extracts relevant portions of file content using LLM guidance."""

    # Context rows to include around matches
    CONTEXT_ROWS = 3
    # Maximum rows to return after extraction
    MAX_ROWS = 500

    def __init__(self):
        self.logger = logging.getLogger(self.__class__.__name__)

    def extract_relevant_content(
        self,
        file_text_content: str,
        shape_data: Dict[str, Any],
        shape_type: str,
        user_text: Optional[str],
        llm_client: Any,
    ) -> str:
        """
        Extract relevant portions of file content using LLM guidance.

        Uses the LLM to analyze file structure and identify which sections
        contain data relevant to the shape being updated.

        Args:
            file_text_content: Full CSV/text content from the file
            shape_data: The shape's data including contentRows, series, etc.
            shape_type: 'chart' or 'table'
            user_text: User instructions (may contain hints about what to look for)
            llm_client: LLM client for making the semantic analysis call

        Returns:
            Extracted relevant content as a string
        """
        if not file_text_content:
            return ""

        # Build a summary of the file structure
        file_summary = self._build_file_structure_summary(file_text_content)

        # Build shape description
        shape_desc = self._describe_shape(shape_data, shape_type)

        # Ask LLM which sections are relevant
        prompt = f"""Analyze this file structure and identify which sections contain data relevant to the shape.

FILE STRUCTURE:
{file_summary}

SHAPE TO UPDATE:
{shape_desc}

USER REQUEST: {user_text or "Update with latest data"}

Respond with a JSON object containing:
- "relevant_sheets": list of sheet names that contain relevant data
- "relevant_columns": list of column headers to look for
- "relevant_rows": list of row labels/categories to look for
- "reasoning": brief explanation

Example:
{{"relevant_sheets": ["Q4 Data", "Summary"], "relevant_columns": ["Revenue", "Expenses"], "relevant_rows": ["2024", "Q4"], "reasoning": "User wants Q4 data, found in Q4 Data sheet"}}
"""

        try:
            # Make LLM call to identify relevant sections using a fast model
            response = llm_client.models.generate_content(
                model="gemini-2.0-flash", contents=prompt
            )

            # Parse the response
            result_text = response.text
            # Extract JSON from response
            json_match = re.search(r"\{[^{}]*\}", result_text, re.DOTALL)
            if json_match:
                guidance = json.loads(json_match.group())

                # Build search terms from LLM guidance
                search_terms = set()
                for col in guidance.get("relevant_columns", []):
                    search_terms.add(col)
                for row in guidance.get("relevant_rows", []):
                    search_terms.add(row)

                # Check if we have row-level filters or just column filters
                has_row_filters = bool(guidance.get("relevant_rows", []))

                # Extract using the LLM-identified terms
                if "=== SHEET:" in file_text_content:
                    # Filter to relevant sheets first
                    relevant_sheet_names = set(
                        s.lower() for s in guidance.get("relevant_sheets", [])
                    )
                    if relevant_sheet_names:
                        filtered_content = self._filter_to_sheets(
                            file_text_content, relevant_sheet_names
                        )
                        # If no row filters, return all data from the sheet (up to MAX_ROWS)
                        if not has_row_filters:
                            result = self._extract_all_rows(filtered_content)
                        else:
                            result = self._extract_matching_rows(
                                filtered_content, search_terms
                            )
                        return result

                # If no row filters, return all data (up to MAX_ROWS)
                if not has_row_filters:
                    result = self._extract_all_rows(file_text_content)
                else:
                    result = self._extract_matching_rows(
                        file_text_content, search_terms
                    )
                return result

        except Exception as e:
            self.logger.error(f"LLM-guided extraction failed: {e}")

        # Fallback: return file summary with more rows if LLM fails
        self.logger.warning("Falling back to expanded file summary")
        return self._build_file_structure_summary(
            file_text_content, max_preview_rows=50
        )

    def _build_file_structure_summary(
        self, file_content: str, max_preview_rows: int = 10
    ) -> str:
        """Build a summary of file structure for LLM analysis."""
        summary_parts = []

        if "=== SHEET:" in file_content:
            sheets = file_content.split("=== SHEET:")
            for sheet in sheets:
                if not sheet.strip():
                    continue
                lines = sheet.strip().split("\n")
                sheet_name = lines[0].strip(" =")

                # Get row count and preview
                data_lines = lines[1:] if len(lines) > 1 else []
                preview = "\n".join(data_lines[:max_preview_rows])

                summary_parts.append(
                    f"Sheet: {sheet_name} ({len(data_lines)} rows)\nPreview:\n{preview}\n"
                )
        else:
            lines = file_content.strip().split("\n")
            preview = "\n".join(lines[:max_preview_rows])
            summary_parts.append(
                f"Single sheet ({len(lines)} rows)\nPreview:\n{preview}"
            )

        return "\n---\n".join(summary_parts)

    def _describe_shape(self, shape_data: Dict[str, Any], shape_type: str) -> str:
        """Create a description of the shape for LLM analysis."""
        desc_parts = [f"Type: {shape_type}"]

        content_rows = shape_data.get("contentRows", [])
        if content_rows:
            if content_rows:
                desc_parts.append(f"Headers: {content_rows[0]}")
            if len(content_rows) > 1:
                desc_parts.append(f"First data row: {content_rows[1]}")
            desc_parts.append(f"Total rows: {len(content_rows)}")

        series = shape_data.get("series", [])
        if series:
            series_names = [s.get("name", "unnamed") for s in series]
            desc_parts.append(f"Series: {series_names}")

        return "\n".join(desc_parts)

    def _filter_to_sheets(self, file_content: str, sheet_names: Set[str]) -> str:
        """Filter multi-sheet content to only include specified sheets."""
        sheets = file_content.split("=== SHEET:")
        filtered = []

        for sheet in sheets:
            if not sheet.strip():
                continue
            lines = sheet.strip().split("\n")
            sheet_name = lines[0].strip(" =").lower()

            # Check if this sheet matches any of the requested names
            if any(name in sheet_name or sheet_name in name for name in sheet_names):
                filtered.append("=== SHEET:" + sheet)

        return "\n".join(filtered) if filtered else file_content

    def _extract_matching_rows(self, file_content: str, search_terms: Set[str]) -> str:
        """Extract rows that match search terms, plus context rows."""
        if not file_content.strip():
            return ""

        # Handle multi-sheet files
        if "=== SHEET:" in file_content:
            return self._extract_from_multi_sheet(file_content, search_terms)

        return self._extract_from_single_sheet(file_content, search_terms)

    def _extract_from_multi_sheet(
        self, file_content: str, search_terms: Set[str]
    ) -> str:
        """Extract relevant content from multi-sheet file."""
        sheets = file_content.split("=== SHEET:")
        relevant_sheets = []

        for sheet in sheets:
            if not sheet.strip():
                continue

            # Extract the sheet name from first line
            lines = sheet.strip().split("\n")
            sheet_name = lines[0].strip(" =")

            # Parse and extract relevant rows
            csv_content = "\n".join(lines[1:]) if len(lines) > 1 else ""
            extracted = self._extract_rows_with_context(csv_content, search_terms)

            if extracted:
                relevant_sheets.append(f"=== SHEET: {sheet_name} ===\n{extracted}")

        if relevant_sheets:
            result = "\n\n".join(relevant_sheets)

            return result

        # If no matches, return all sheets with headers
        self.logger.warning("No matching rows found, returning sheet headers")
        return self._get_all_sheet_headers(file_content)

    def _extract_from_single_sheet(
        self, file_content: str, search_terms: Set[str]
    ) -> str:
        """Extract relevant content from single-sheet file."""
        return self._extract_rows_with_context(file_content, search_terms)

    def _extract_all_rows(self, file_content: str) -> str:
        """Extract all rows from file content."""
        if not file_content.strip():
            return ""

        # Sanity check - if content is already huge, something is wrong upstream
        # A 500-row CSV file should be ~50KB max
        MAX_CONTENT_SIZE = 500_000  # 500KB safety limit
        if len(file_content) > MAX_CONTENT_SIZE:
            print(
                f"WARNING: _extract_all_rows received {len(file_content)} chars - truncating to {MAX_CONTENT_SIZE}"
            )
            file_content = file_content[:MAX_CONTENT_SIZE]

        # Handle multi-sheet files
        if "=== SHEET:" in file_content:
            sheets = file_content.split("=== SHEET:")
            result_parts = []
            total_rows = 0

            for sheet in sheets:
                if not sheet.strip():
                    continue
                lines = sheet.strip().split("\n")
                sheet_name = lines[0].strip(" =")
                data_lines = lines[1:] if len(lines) > 1 else []

                result_parts.append(
                    f"=== SHEET: {sheet_name} ===\n" + "\n".join(data_lines)
                )
                total_rows += len(data_lines)

            result = "\n\n".join(result_parts)
            return result
        else:
            # Single sheet
            return file_content

    def _extract_rows_with_context(
        self, csv_content: str, search_terms: Set[str]
    ) -> str:
        """Extract rows that match search terms, plus context rows."""
        if not csv_content.strip():
            return ""

        try:
            lines = csv_content.strip().split("\n")

            # Always include header row(s) - first 2 rows
            header_count = min(2, len(lines))
            headers = lines[:header_count]

            # Find matching row indices
            matching_indices = set()
            for i, line in enumerate(lines):
                line_lower = line.lower()
                for term in search_terms:
                    if term.lower() in line_lower:
                        matching_indices.add(i)
                        break

            # Add context rows around matches
            expanded_indices = set()
            for idx in matching_indices:
                for offset in range(-self.CONTEXT_ROWS, self.CONTEXT_ROWS + 1):
                    new_idx = idx + offset
                    if header_count <= new_idx < len(lines):
                        expanded_indices.add(new_idx)

            # Sort indices
            sorted_indices = sorted(expanded_indices)

            # Build result
            result_lines = headers.copy()

            # Track last added index to detect gaps
            last_idx = header_count - 1

            for idx in sorted_indices:
                if idx < header_count:
                    continue  # Skip headers (already added)

                # Add gap indicator if there's a discontinuity
                if idx > last_idx + 1:
                    result_lines.append("...")

                result_lines.append(lines[idx])
                last_idx = idx

            # If no matches found, return headers plus first 20 data rows
            if len(matching_indices) == 0:
                self.logger.warning(
                    "No matching rows found for LLM-identified terms, returning sample data"
                )
                sample_rows = lines[: min(22, len(lines))]  # Headers + 20 rows
                if len(lines) > 22:
                    sample_rows.append(f"... ({len(lines) - 22} more rows)")
                return "\n".join(sample_rows)

            # Enforce max rows limit
            if len(result_lines) > self.MAX_ROWS:
                result_lines = result_lines[: self.MAX_ROWS]
                result_lines.append(
                    f"... (truncated, {len(lines) - self.MAX_ROWS} more rows)"
                )

            result = "\n".join(result_lines)

            return result

        except Exception as e:
            self.logger.error(f"Error extracting matching rows: {e}")
            # Return first portion of content as fallback
            lines = csv_content.strip().split("\n")
            return "\n".join(lines[: min(25, len(lines))])

    def _get_all_sheet_headers(self, file_content: str, rows_per_sheet: int = 5) -> str:
        """Get headers and first few rows from all sheets."""
        sheets = file_content.split("=== SHEET:")
        result_parts = []

        for sheet in sheets:
            if not sheet.strip():
                continue
            lines = sheet.strip().split("\n")
            sheet_name = lines[0].strip(" =")
            data_lines = lines[1:] if len(lines) > 1 else []
            preview = "\n".join(data_lines[:rows_per_sheet])
            result_parts.append(f"=== SHEET: {sheet_name} ===\n{preview}")

        return "\n\n".join(result_parts)
