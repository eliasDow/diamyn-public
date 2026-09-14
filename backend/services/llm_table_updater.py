"""
LLM Table Updater Service - Advanced table and chart processing using LLM prompt chaining.
Implements a five-stage pipeline for maximum flexibility and accuracy.
"""

import json
import logging
import os
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any, Dict, List, Optional, Tuple, Union

from google import genai
from google.genai import types

from .model_output import ModelOutputError, parse_json_object
from .prompt_policy import SOURCE_POLICY
from .tag_processing.tables import content_rows_to_table


class LLMTableUpdater:
    """
    Advanced table updater using LLM prompt chaining for flexible table updates.
    Works with ANY table format without hardcoded patterns.
    """

    def __init__(
        self,
        llm_client: genai.Client = None,
        max_context_size: int = 8000,
        progress_callback: Optional[callable] = None,
    ):
        """
        Initialize with LLM client.

        Args:
            llm_client: Google Gemini client (will use existing if not provided)
            max_context_size: Maximum tokens for LLM context
            progress_callback: Optional callback for progress updates
        """
        self.logger = logging.getLogger(__name__)
        self.max_context_size = max_context_size
        self.progress_callback = progress_callback

        # Use provided client or create new one
        if llm_client:
            self.client = llm_client
            self.model_name = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash-lite")
            # Set up safety settings method
            self._get_safety_settings = self._create_safety_settings
        else:
            # Initialize from existing LLM service
            from .llm_service import LLMService

            llm_service = LLMService()
            self.client = llm_service.client
            self.model_name = llm_service.model_name
            self._get_safety_settings = llm_service._get_safety_settings

        # Initialize OpenRouter LLM once for reuse
        self._openrouter_llm = None

        # For chunking large tables
        self.executor = ThreadPoolExecutor(max_workers=3)

    def _get_openrouter_llm(self):
        """Get or create OpenRouter LLM instance (singleton pattern)."""
        if self._openrouter_llm is None:
            try:
                from .llm_providers import OpenRouterLLM

                self._openrouter_llm = OpenRouterLLM()

            except ImportError as e:
                self.logger.warning(f"OpenRouter LLM not available: {e}")
                self._openrouter_llm = False  # Mark as unavailable
        return self._openrouter_llm if self._openrouter_llm else None

    def _create_safety_settings(self) -> List[types.SafetySetting]:
        """Use the provider defaults instead of disabling safety filters."""
        return []

    def _emit_progress(
        self, stage: str, message: str, details: Optional[Dict[str, Any]] = None
    ):
        """
        Emit progress update if callback is configured.

        Args:
            stage: Current processing stage
            message: Human-readable message
            details: Optional additional details
        """
        if self.progress_callback:
            from datetime import datetime

            progress_data = {
                "stage": stage,
                "message": message,
                "details": details or {},
                "timestamp": datetime.utcnow().isoformat(),
            }
            try:
                self.progress_callback(progress_data)
            except Exception as e:
                self.logger.warning(f"Progress callback failed: {e}")

    def update_table(
        self,
        existing_table: List[List[Any]],
        source_document: Union[str, bytes],
        source_format: str = "csv",
        tag_metadata: Optional[Dict[str, Any]] = None,
        multimodal_files: Optional[List[types.Content]] = None,
        user_text: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Main entry point - updates table based on source document.

        Args:
            existing_table: 2D array representing the table to update
            source_document: The source document (CSV, Excel, or PDF content)
            source_format: Format of source document ('csv', 'excel', 'pdf')
            tag_metadata: Optional metadata about the table (slide info, etc.)
            user_text: Optional user specifications for how to process the table

        Returns:
            Dictionary containing:
            - updates: List of cell updates with row/col positions
            - new_rows: List of new rows to add
            - new_columns: List of new columns to add
            - validation_report: Summary of update confidence and conflicts
        """

        # Store tag metadata for use in prompt methods
        self.tag_metadata = tag_metadata or {}

        # Handle multimodal files differently
        if source_format != "csv" and multimodal_files:
            # Use multimodal processing for PDFs and Excel files

            simple_result = self._prompt_chaining_validation_multimodal(
                existing_table, multimodal_files, user_text
            )
        else:
            # Parse source document to text for CSV and other text formats
            source_text = self._parse_source_document(source_document, source_format)
            # Call prompt chaining approach for text-based documents
            simple_result = self._prompt_chaining_validation(
                existing_table, source_text, user_text
            )

        # Convert simple result to expected format
        return self._organize_simple_results(simple_result, existing_table)

    convert_contentrows_to_2d_array = staticmethod(content_rows_to_table)

    def _parse_source_document(self, source: Union[str, bytes], format: str) -> str:
        """
        Convert source document to text representation.

        Args:
            source: Source document content
            format: Document format

        Returns:
            Text representation of document
        """
        if format == "csv":
            if isinstance(source, bytes):
                return source.decode("utf-8")
            return source
        elif format == "excel":
            # Use existing file processing from LLM service
            try:
                from io import BytesIO

                import pandas as pd

                if isinstance(source, str):
                    source = source.encode("utf-8")

                df = pd.read_excel(BytesIO(source))
                return df.to_csv(index=False)
            except ImportError:
                # Fallback if pandas not available
                self.logger.warning("pandas not available, treating Excel as binary")
                return "[Excel file - requires pandas for processing]"
        elif format == "pdf":
            # For PDFs, we'll need to use the LLM's multimodal capabilities
            # This is a simplified version - in production, use proper PDF extraction
            return "[PDF content - requires multimodal processing]"
        else:
            return str(source)

    def _format_table_sample(self, table: List[List[Any]]) -> str:
        """Format table sample for prompts."""
        lines = []
        for i, row in enumerate(table):
            row_str = "\t".join(str(cell) for cell in row)
            lines.append(f"Row {i}: {row_str}")
        return "\n".join(lines)

    def _to_markdown_table(
        self,
        data: Union[List[List[Any]], List[str], str],
        include_row_numbers: bool = True,
    ) -> str:
        """
        Convert table data to markdown format for better LLM readability.

        Args:
            data: Either a 2D array (table_2d), list of formatted strings, or raw string
            include_row_numbers: Whether to include row numbers in the output

        Returns:
            Markdown formatted table string
        """
        table_data = []

        # Handle different input types
        if isinstance(data, list) and data and isinstance(data[0], str):
            # Handle list of strings like: ['Row 0: STATEMENT OF CASH FLOWS: \tMonthly\tMonthly...']
            for line in data:
                if line.strip() and line.startswith("Row "):
                    # Parse "Row X: label: \tval1\tval2..."
                    parts = line.split(":", 2)  # Split on first two colons max
                    if len(parts) >= 2:
                        row_num = parts[0].replace("Row ", "").strip()

                        # Get the label and data part
                        if len(parts) == 3:
                            # "Row X: label: \tdata..."
                            label = parts[1].strip()
                            data_part = parts[2]
                        else:
                            # "Row X: data..."
                            label = ""
                            data_part = parts[1]

                        # Split by tabs to get columns
                        cols = [col.strip() for col in data_part.split("\t")]
                        # Remove empty first column if it exists
                        if cols and not cols[0]:
                            cols = cols[1:]

                        # Build the row
                        if include_row_numbers:
                            if label:
                                row = [row_num, label] + cols
                            else:
                                row = [row_num] + cols
                        else:
                            if label:
                                row = [label] + cols
                            else:
                                row = cols

                        table_data.append(row)

        elif isinstance(data, str):
            # Parse string that's newline-separated
            lines = data.split("\n")
            for line in lines:
                if line.strip() and line.startswith("Row "):
                    # Same parsing as above
                    parts = line.split(":", 2)
                    if len(parts) >= 2:
                        row_num = parts[0].replace("Row ", "").strip()

                        if len(parts) == 3:
                            label = parts[1].strip()
                            data_part = parts[2]
                        else:
                            label = ""
                            data_part = parts[1]

                        cols = [col.strip() for col in data_part.split("\t")]
                        if cols and not cols[0]:
                            cols = cols[1:]

                        if include_row_numbers:
                            if label:
                                row = [row_num, label] + cols
                            else:
                                row = [row_num] + cols
                        else:
                            if label:
                                row = [label] + cols
                            else:
                                row = cols

                        table_data.append(row)

        elif isinstance(data, list) and data and isinstance(data[0], list):
            # Already a 2D array
            table_data = data

        if not table_data:
            return "| No data available |"

        # Determine max columns
        max_cols = max(len(row) for row in table_data) if table_data else 0

        # Pad rows to have same number of columns
        for row in table_data:
            while len(row) < max_cols:
                row.append("")

        # Create simple numeric headers: "row #", "0", "1", "2", ... (0-based indexing)
        if include_row_numbers:
            headers = ["row #"] + [str(i) for i in range(0, max_cols - 1)]
        else:
            headers = [str(i) for i in range(0, max_cols)]

        # Build markdown table
        markdown_lines = []
        markdown_lines.append("| " + " | ".join(str(h) for h in headers) + " |")
        markdown_lines.append(
            "| " + " | ".join("-" * min(len(str(h)), 15) for h in headers) + " |"
        )

        # Add data rows
        for row in table_data:
            # Clean up cell values - replace empty strings with dashes
            clean_row = []
            for cell in row:
                if str(cell).strip():
                    clean_row.append(str(cell))
                else:
                    clean_row.append("-")
            markdown_lines.append("| " + " | ".join(clean_row) + " |")

        return "\n".join(markdown_lines)

    def _organize_simple_results(
        self, simple_result: Dict[str, Any], original_table: List[List[Any]]
    ) -> Dict[str, Any]:
        """
        Convert simple validation result to expected output format.

        Args:
            simple_result: Result from _dead_simple_validation_prompt
            original_table: Original 2D table array

        Returns:
            Dictionary in expected format with updates, validation_report, etc.
        """
        # Extract updates from simple result
        simple_updates = simple_result.get("updates", [])

        # Convert simple format to full update format
        formatted_updates = []
        for update in simple_updates:
            formatted_update = {
                "row": update.get("r", 0),
                "column": update.get("c", 0),
                "old_value": update.get("o", ""),
                "new_value": update.get("n", ""),
                "confidence": 0.9,  # High confidence for exact matches
                "source_reference": "Simple exact match",
                "requires_review": False,
            }
            formatted_updates.append(formatted_update)

        # Create simple validation report
        validation_report = {
            "total_processed": len(simple_updates),
            "total_validated": len(formatted_updates),
            "total_rejected": 0,
            "confidence_distribution": {
                "high": len(formatted_updates),
                "medium": 0,
                "low": 0,
            },
            "method": "focused_prompt_chaining",
            "recommendations": [],
        }

        if len(formatted_updates) == 0:
            validation_report["recommendations"].append(
                "No exact row label matches found in source document after focused discovery phase"
            )
        elif len(formatted_updates) > 0:
            validation_report["recommendations"].append(
                f"Found {len(formatted_updates)} validated matches through focused prompt chaining - high confidence updates"
            )

        return {
            "updates": formatted_updates,
            "new_rows": [],  # Simple approach doesn't add rows
            "new_columns": [],  # Simple approach doesn't add columns
            "validation_report": validation_report,
            "statistics": {
                "total_cells_updated": len(formatted_updates),
                "new_rows_added": 0,
                "new_columns_added": 0,
                "average_confidence": 0.9 if formatted_updates else 0,
            },
        }

    def _stream_generate_content(
        self,
        contents: List[types.Content],
        config: types.GenerateContentConfig,
        model=None,
    ) -> str:
        """
        Generate content using streaming API.
        Reuses logic from LLMService.
        """
        response = ""
        try:
            for chunk in self.client.models.generate_content_stream(
                model=model if model is not None else self.model_name,
                contents=contents,
                config=config,
            ):
                if (
                    chunk.candidates
                    and chunk.candidates[0].content
                    and chunk.candidates[0].content.parts
                ):
                    response += chunk.text
        except Exception as e:
            self.logger.error(f"Error during content generation: {e}", exc_info=True)
            raise

        return response

    def _parse_json_response(self, response: str) -> Dict[str, Any]:
        try:
            return parse_json_object(response)
        except ModelOutputError:
            self.logger.warning("Rejected invalid structured model output")
            return {}

    def _prompt_chaining_validation(
        self,
        table_2d: List[List[Any]],
        source_doc: str,
        user_text: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Two-step prompt chaining for improved accuracy:
        Step 1: Quick discovery of potential matches
        Step 2: Precise validation using existing logic
        """

        self._emit_progress(
            "initialization",
            "Preparing data for analysis...",
            {"table_size": f"{len(table_2d)}x{len(table_2d[0]) if table_2d else 0}"},
        )

        # src_table_metadata = self._get_table_metadata(source_doc)
        # ppt_table_metadata = self._get_table_metadata(table_2d)

        lines = []
        for i, row in enumerate(source_doc.split("\n")):
            # Use proper CSV parsing to handle quoted strings with commas
            try:
                import csv
                from io import StringIO

                csv_reader = csv.reader(StringIO(row))
                row_arr = next(csv_reader, [])
            except (csv.Error, StopIteration):
                # Fallback to simple split if CSV parsing fails
                row_arr = row.split(",")

            row_str = "\t".join(row_arr)
            lines.append(f"Row {i}: {row_str}")
        cleaned_src = "\n".join(lines)

        # Stage 1: Quick match discovery
        self._emit_progress(
            "discovery", "Searching for matching data...", {"status": "scanning_source"}
        )
        potential_matches = self._discover_potential_matches(table_2d, cleaned_src)

        # If no potential matches found, return empty
        if not potential_matches.get("candidate_matches"):
            self._emit_progress("complete", "No matching data found", {"matches": 0})
            return {"updates": []}

        matches_count = len(potential_matches.get("candidate_matches", []))

        candidate_matches = potential_matches.get("candidate_matches", [])

        # Extract only the relevant table rows based on discovered matches
        relevant_src_rows = set()
        relevant_table_rows = set()
        for match in candidate_matches:
            relevant_table_rows.add(match.get("table_row", 0))
            relevant_src_rows.add(match.get("source_row", 0))
        # Create filtered table sample focusing on relevant rows
        filtered_table_lines = []
        for i, row in enumerate(table_2d):
            if i in relevant_table_rows or i in [
                0,
                1,
                2,
                3,
                4,
            ]:  # Include headers (row 0-4) and relevant rows
                # Clean any existing tabs from cell values before formatting
                cleaned_row = [str(cell).replace("\t", " ") for cell in row]
                if len(cleaned_row) > 0:
                    row_label = cleaned_row[0] if cleaned_row[0] else "[blank]"
                    data_values = (
                        "\t".join(cleaned_row[1:]) if len(cleaned_row) > 1 else ""
                    )
                    if data_values:
                        filtered_table_lines.append(
                            f"Row {i}: {row_label}: \t{data_values}"
                        )
                    else:
                        filtered_table_lines.append(f"Row {i}: {row_label}: [no data]")

        # Extract relevant source sections with context (including values)
        focused_source = self._extract_relevant_source_with_context(
            cleaned_src, candidate_matches, relevant_src_rows
        )
        if not focused_source.strip():  # Fallback to full source if filtering failed
            focused_source = cleaned_src
        focused_source = []
        for i, row in enumerate(cleaned_src.split("\n")):
            if i in relevant_src_rows or i in [0, 1, 2, 3, 4]:
                focused_source.append(row)

                # Header mapping stage
        self._emit_progress(
            "mapping",
            "Analyzing column relationships...",
            {"status": "identifying_headers"},
        )
        header_mapping = self._get_header_mapping(filtered_table_lines, focused_source)

        # Step 1.5: Filter to only rows with actual value changes
        self._emit_progress(
            "filtering",
            "Detecting rows with value changes...",
            {"potential_matches": matches_count},
        )
        filtered_matches = self._filter_changed_rows(
            filtered_table_lines, focused_source, potential_matches, header_mapping
        )

        filtered_count = len(filtered_matches.get("candidate_matches", []))
        if filtered_count == 0:
            self._emit_progress(
                "complete", "No value changes found", {"filtered_matches": 0}
            )
            return {"updates": []}

        # Step 2: Use parallel focused validation with filtered matches
        self._emit_progress(
            "validation",
            "Validating and refining updates...",
            {"matches_with_changes": filtered_count},
        )
        validation_result = self._parallel_focused_validation(
            filtered_table_lines,
            focused_source,
            filtered_matches,
            header_mapping,
            user_text,
        )

        # Step 3: Final formatting refinement to ensure precise number formatting
        self._emit_progress(
            "formatting",
            "Applying final formatting refinement...",
            {"validated_updates": len(validation_result.get("updates", []))},
        )
        return self._final_formatting_refinement(
            table_2d, focused_source, validation_result
        )

    def _get_header_mapping(self, table_2d, source_doc):
        markdown_table = self._to_markdown_table(table_2d, include_row_numbers=True)
        markdown_source = self._to_markdown_table(source_doc, include_row_numbers=True)
        prompt = f"""
        # Column Mapping Task

## Objective
Map corresponding columns between two tables to enable accurate data comparison.

## Instructions
1. Find rows containing column headers (dates, periods, categories, etc.)
2. Identify which columns in each table represent the same data
3. Create a simple mapping between source and target columns

## Output Format
```json
{{
  "column_mapping": [
    {{"target_col": 0, "source_col": 1, "header": "Jan"}},
    {{"target_col": 1, "source_col": 2, "header": "Feb"}},
    {{"target_col": 2, "source_col": 3, "header": "Mar"}}
  ],
  "notes": "Target has 12 data columns, source has 12 data columns starting at col 1"
}}
```

## Analysis Steps
1. **Scan both tables** for header rows
2. **Find matching headers** between the tables
3. **Note column positions** (using 0-based indexing)
4. **Map corresponding columns**

## Data Input
### TARGET TABLE
{markdown_table}

### SOURCE TABLE
{markdown_source}
"""
        contents = [
            types.Content(role="user", parts=[types.Part.from_text(text=prompt)])
        ]

        config = types.GenerateContentConfig(
            temperature=0,
            seed=123,
            top_p=1,
            max_output_tokens=16000,
            safety_settings=self._get_safety_settings(),
            system_instruction=[
                SOURCE_POLICY,
                "You are a table processing assistant that maps columns between tables and updates table values. Always use explicit column mappings - never guess alignment.",
                "CRITICAL: USER REQUESTS TAKE ABSOLUTE PRIORITY OVER ALL DEFAULT BEHAVIOR.",
                "USER SPECIFICATIONS ARE MANDATORY AND OVERRIDE ALL DEFAULT PROCESSING.",
                "Return only valid JSON with properly escaped special characters (tabs as \\t, newlines as \\n).",
            ],
        )

        response = self._stream_generate_content(contents, config)
        return self._parse_json_response(response)

    def _discover_potential_matches(
        self, table_2d: List[List[Any]], source_doc: str
    ) -> Dict[str, Any]:
        """
        Step 1: Quick discovery of potential label matches between table and source.
        Returns candidate matches to focus the main validation prompt.
        """

        prompt = f"""
You are a quick table-source matcher. Your job is to rapidly identify potential matches between table labels and source document content.

SCAN this table and source document to find potential matches:

<TABLE>:
{self._format_table_sample(table_2d)}

<SOURCE DOCUMENT>:
{source_doc}"""

        # Add text context if available
        text_context = self.tag_metadata.get("text_context", [])
        if text_context:
            context_text = ""
            for ctx_shape in text_context:
                content = ctx_shape.get("content", "").strip()
                if content:
                    context_text += f'- "{content}"\n'

            if context_text:
                prompt += f"""

<TEXT CONTEXT FROM SLIDE>:
{context_text.strip()}
(This context helps understand what the table represents)"""

        prompt += """

Find potential matches using these rules:
1. Look for EXACT or VERY SIMILAR labels between table rows/columns and source content
2. Focus on the first column of the table (usually contains row labels)
3. Consider variations like "Net Income" vs "Net income" vs "NET INCOME"
4. Flag rows that have ANY reasonable match possibility

Return ONLY this JSON format:
{{
    "candidate_matches": [
        {{
            "table_row": 2,
            "source_row": 5,
            "table_label": "Net Income",
            "source_matches": ["Net Income: $15,000", "net income,15000"]
            ""
        }}
    ]
}}
"""
        prompt = f"""
        You are a quick table-source matcher. Your job is to rapidly identify potential matches between table labels and source document content.

## Objective
Identify which TABLE ROWS correspond to which SOURCE ROWS for bulk updating.

## Core Approach
Match entire rows, not individual cells

<TABLE>:
{self._format_table_sample(table_2d)}

<SOURCE DOCUMENT>:
{source_doc}

Find potential matches using these rules:
1. **Primary**: Look for EXACT or VERY SIMILAR labels between table rows/columns and source content
2. **If row labels are missing/blank**: Look for structural patterns and totals
   - Identify "Total" or summary rows in the table
   - Match against aggregate/summary rows in source
   - Look for rows with distinctive formatting (e.g., bold, different styling)
3. **Header matching**: Compare table column headers with source data structure
4. **Value pattern matching**: For tables with missing row identifiers:
   - Look for numerical patterns that suggest the same data set
   - Match total/summary values between table and source
   - Consider the last row as likely being a "Total" row
5. Consider variations like "Net Income" vs "Net income" vs "NET INCOME"
6. Flag rows that have ANY reasonable match possibility

**Special handling for tables with blank row identifiers:**
- Assume the bottom-most data row is likely a total/summary
- Look for source rows containing words like "Total", "Sum", "Grand Total", "All", etc.
- Match based on data patterns and context clues

Return ONLY this JSON format:
{{
    "candidate_matches": [
        {{
            "table_row": 11,
            "source_row": 194,
            "table_label": "[INFERRED: Total row]",
            "source_matches": ["Top 10 Companies Total", "total values"],
            "match_type": "structural_pattern"
        }}
    ]
}}

**Match types to use:**
- "exact_label": Direct text match
- "structural_pattern": Inferred based on position/formatting
- "header_alignment": Based on column header matching
- "value_pattern": Based on numerical pattern recognition
        """

        contents = [
            types.Content(role="user", parts=[types.Part.from_text(text=prompt)])
        ]

        config = types.GenerateContentConfig(
            temperature=0,
            seed=123,
            top_p=1,
            max_output_tokens=32000,
            safety_settings=self._get_safety_settings(),
            system_instruction=[
                SOURCE_POLICY,
                "You are a rapid table-source matcher.",
                "Find potential matches quickly and accurately.",
                "Be inclusive - better to include a potential match than miss one.",
                "Return only valid JSON with properly escaped special characters (tabs as \\t, newlines as \\n).",
            ],
        )

        response = self._stream_generate_content(contents, config)
        return self._parse_json_response(response)

    def _filter_changed_rows(
        self,
        table_2d: List[List[Any]],
        source_doc: str,
        discovered_matches: Dict[str, Any],
        header_mapping: Dict[str, Any],
    ) -> Dict[str, Any]:
        """
        Step 1.5: Filter discovered matches to only those with actual value changes.
        This reduces the data sent to the expensive validation prompt.
        """

        # Build focused comparison prompt
        prompt = f"""
Quickly identify which of these discovered row matches have ACTUAL VALUE CHANGES.

COLUMN MAPPING INFO:
{json.dumps(header_mapping, indent=2)}

DISCOVERED MATCHES:
{json.dumps(discovered_matches.get("candidate_matches", []), indent=2)}

TABLE ROWS (current values):
{table_2d}

SOURCE DOCUMENT:
{source_doc}

VALUE NORMALIZATION RULES:
1. Remove all currency symbols ($)
2. Remove all comma separators (,)
3. Convert parentheses format to negative: (123) → -123
4. Treat these as equivalent to zero: "", "-", "0", blank cells
5. Trim whitespace from all values
6. Compare normalized values as strings after normalization

Example normalizations:
- "$12,000" → "12000"
- "(30,000)" → "-30000"
- "-" → "0"
- "" → "0"

DATA EXTRACTION EXAMPLE:
Row format: "Row 7: Net cash provided by Operating Activities: \t$12,000\t$12,000..."

Extraction steps:
1. Split by tab character (\t)
2. Skip first element (row label)
3. Apply normalization to each extracted value

COMPARISON EXAMPLES:
Table: ["$12,000", "$12,000", "-", "(5,000)"]
Source: ["20000", "20000", "0", "-5000"]
Normalized Table: ["12000", "12000", "0", "-5000"]
Normalized Source: ["20000", "20000", "0", "-5000"]

Return JSON with only the matches that have actual changes:
{{
    "candidate_matches": [
        {{
            "table_row": 2,
            "source_row": 5,
            "table_label": "Net Income",
            "source_matches": ["Net Income: $15,000"]
        }}
    ]
}}
"""

        llm = self._get_openrouter_llm()
        if llm:
            try:
                from .llm_providers import LLMConfig, LLMMessage

                messages = [LLMMessage(role="user", content=prompt)]
                config = LLMConfig(
                    temperature=0,
                    max_tokens=8000,
                    seed=123,
                    system_prompt="You are a value change detector. Quickly identify which rows have actual value changes. Be precise and fast.",
                )

                response = llm.generate(
                    messages, config, model="google/gemini-2.5-flash"
                )
                filtered_result = self._parse_json_response(response.content)

                len(discovered_matches.get("candidate_matches", []))
                len(filtered_result.get("candidate_matches", []))

                return filtered_result

            except Exception as e:
                self.logger.warning(
                    f"Change detection filter failed, using all matches: {e}"
                )
                # Fallback: return original matches if filter fails
                return discovered_matches
        else:
            return discovered_matches

    def _parallel_focused_validation(
        self,
        table_2d: List[List[Any]],
        source_doc: str,
        discovered_matches: Dict[str, Any],
        header_mapping: Dict[str, Any],
        user_text: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Parallel version of focused validation - splits matches into chunks and processes concurrently.
        Provides real-time SSE progress updates for each chunk.
        Falls back to serial processing if parallel processing fails.
        """
        candidate_matches = discovered_matches.get("candidate_matches", [])

        if len(candidate_matches) <= 3:
            # For small datasets, use serial processing

            return self._focused_validation_prompt(
                table_2d, source_doc, discovered_matches, header_mapping, user_text
            )

        try:
            # Configuration
            chunk_size = min(
                8, max(4, len(candidate_matches) // 4)
            )  # 4-8 rows per chunk
            chunks = [
                candidate_matches[i : i + chunk_size]
                for i in range(0, len(candidate_matches), chunk_size)
            ]
            num_chunks = len(chunks)

            self._emit_progress(
                "validation_parallel",
                "Starting parallel validation...",
                {
                    "total_chunks": num_chunks,
                    "rows_per_chunk": chunk_size,
                    "total_rows": len(candidate_matches),
                },
            )

            # Process chunks in parallel
            chunk_results = []
            start_time = time.time()
            failed_chunks = []

            with ThreadPoolExecutor(max_workers=min(num_chunks, 3)) as executor:
                # Submit all chunks
                future_to_chunk = {}
                for chunk_id, chunk_matches in enumerate(chunks, 1):
                    future = executor.submit(
                        self._process_validation_chunk,
                        chunk_id,
                        chunk_matches,
                        table_2d,
                        source_doc,
                        header_mapping,
                        num_chunks,
                        user_text,
                    )
                    future_to_chunk[future] = (chunk_id, chunk_matches)

                # Collect results as they complete
                for future in as_completed(future_to_chunk):
                    chunk_id, chunk_matches = future_to_chunk[future]
                    try:
                        chunk_result = future.result()
                        chunk_results.append((chunk_id, chunk_result))

                        # Emit completion progress
                        processing_time = int((time.time() - start_time) * 1000)
                        self._emit_progress(
                            "validation_chunk_complete",
                            f"Chunk {chunk_id} complete",
                            {
                                "chunk_id": chunk_id,
                                "updates_found": len(chunk_result.get("updates", [])),
                                "processing_time_ms": processing_time,
                                "completed_chunks": len(chunk_results),
                                "total_chunks": num_chunks,
                            },
                        )

                    except Exception as e:
                        self.logger.error(f"Chunk {chunk_id} failed: {e}")
                        failed_chunks.append((chunk_id, chunk_matches))
                        self._emit_progress(
                            "validation_chunk_error",
                            f"Chunk {chunk_id} failed",
                            {"chunk_id": chunk_id, "error": str(e)},
                        )
                        # Continue with other chunks

            # Check if too many chunks failed
            if len(failed_chunks) > num_chunks // 2:
                raise Exception(
                    f"Too many chunks failed ({len(failed_chunks)}/{num_chunks}), falling back to serial processing"
                )

            # Merge successful results
            if chunk_results:
                self._emit_progress(
                    "validation_merge",
                    "Merging results from all chunks...",
                    {
                        "chunks_processed": len(chunk_results),
                        "failed_chunks": len(failed_chunks),
                    },
                )

                return self._merge_chunk_results(chunk_results, num_chunks)
            else:
                raise Exception(
                    "No chunks completed successfully, falling back to serial processing"
                )

        except Exception as e:
            # Fallback to serial processing
            self.logger.warning(
                f"Parallel validation failed: {e}, falling back to serial processing"
            )
            self._emit_progress(
                "validation_fallback",
                "Falling back to serial processing...",
                {"error": str(e), "total_matches": len(candidate_matches)},
            )

            return self._focused_validation_prompt(
                table_2d, source_doc, discovered_matches, header_mapping, user_text
            )

    def _filter_table_for_chunk(
        self,
        table_2d: Union[List[List[Any]], List[str]],
        chunk_matches: List[Dict[str, Any]],
    ) -> Tuple[List[Any], List[int]]:
        """
        Filter table to only include relevant rows for this chunk.
        Always includes first 5 rows as headers.
        Handles both 2D arrays and pre-formatted "Row X:" strings.
        """
        # Convert to list if needed
        if isinstance(table_2d, list) and table_2d and isinstance(table_2d[0], str):
            # It's already formatted strings
            table_lines = table_2d

            # Check if lines are formatted with "Row X:"
            if table_lines[0].startswith("Row "):
                # Extract row numbers from the formatted strings
                relevant_rows = set()

                # Always include first 5 logical rows (Row 0 through Row 4)
                for line in table_lines:
                    if line.startswith("Row "):
                        try:
                            row_num = int(
                                line.split(":")[0].replace("Row ", "").strip()
                            )
                            if row_num < 5:
                                relevant_rows.add(row_num)
                        except (ValueError, IndexError):
                            pass

                # Add rows from chunk_matches
                for match in chunk_matches:
                    row_idx = match.get("table_row", 0)
                    relevant_rows.add(row_idx)

                # Filter lines based on the Row numbers
                filtered_table = []
                for line in table_lines:
                    if line.startswith("Row "):
                        try:
                            row_num = int(
                                line.split(":")[0].replace("Row ", "").strip()
                            )
                            if row_num in relevant_rows:
                                filtered_table.append(line)
                        except (ValueError, IndexError):
                            pass

                return filtered_table, sorted(relevant_rows)
        else:
            # Convert 2D array to formatted strings (if needed)
            table_lines = []
            for i, row in enumerate(table_2d):
                row_str = "\t".join(str(cell) for cell in row)
                table_lines.append(f"Row {i}: {row_str}")

        # For non-formatted or newly formatted lines
        # Always include first 5 rows as headers
        relevant_rows = set(range(min(5, len(table_lines))))

        # Add rows from chunk_matches
        for match in chunk_matches:
            row_idx = match.get("table_row", 0)
            relevant_rows.add(row_idx)

        # Filter and sort
        valid_rows = sorted([i for i in relevant_rows if 0 <= i < len(table_lines)])
        filtered_table = [table_lines[i] for i in valid_rows]

        return filtered_table, valid_rows

    def _filter_source_for_chunk(
        self, source_doc: Union[str, List[str]], chunk_matches: List[Dict[str, Any]]
    ) -> Tuple[List[str], List[int]]:
        """
        Filter source document to only include relevant rows for this chunk.
        Always includes first 5 rows as headers.
        Handles both raw text and pre-formatted "Row X:" strings.
        """
        # Parse source_doc
        if isinstance(source_doc, list):
            source_lines = source_doc
        else:
            source_lines = source_doc.split("\n") if isinstance(source_doc, str) else []

        # Check if source_lines are already formatted with "Row X:"
        if source_lines and source_lines[0].startswith("Row "):
            # Extract row numbers from the formatted strings
            relevant_rows = set()

            # Always include first 5 logical rows (Row 0 through Row 4)
            for line in source_lines:
                if line.startswith("Row "):
                    try:
                        row_num = int(line.split(":")[0].replace("Row ", "").strip())
                        if row_num < 5:
                            relevant_rows.add(row_num)
                    except (ValueError, IndexError):
                        pass

            # Add source rows from chunk_matches
            for match in chunk_matches:
                src_row = match.get("source_row", 0)
                relevant_rows.add(src_row)

            # Filter lines based on the Row numbers
            filtered_source = []
            for line in source_lines:
                if line.startswith("Row "):
                    try:
                        row_num = int(line.split(":")[0].replace("Row ", "").strip())
                        if row_num in relevant_rows:
                            filtered_source.append(line)
                    except (ValueError, IndexError):
                        pass

            return filtered_source, sorted(relevant_rows)
        else:
            # Original logic for non-formatted source
            # Always include first 5 rows as headers
            relevant_rows = set(range(min(5, len(source_lines))))

            # Add source rows from chunk_matches
            for match in chunk_matches:
                src_row = match.get("source_row", 0)
                relevant_rows.add(src_row)

            # Filter and sort
            valid_rows = sorted(
                [i for i in relevant_rows if 0 <= i < len(source_lines)]
            )
            filtered_source = [source_lines[i] for i in valid_rows]

            return filtered_source, valid_rows

    def _calculate_chunk_complexity(
        self,
        chunk_matches: List[Dict[str, Any]],
        filtered_table: List[Any],
        filtered_source: List[str],
        header_mapping: Dict[str, Any],
    ) -> float:
        """
        Calculate complexity score for a chunk (0-100).
        Lower scores = simpler tasks that can use faster processing.

        Args:
            chunk_matches: List of match dictionaries
            filtered_table: Filtered table data for this chunk
            filtered_source: Filtered source data for this chunk
            header_mapping: Column mapping information

        Returns:
            Complexity score from 0 (simplest) to 100 (most complex)
        """
        complexity = 0.0

        # Factor 1: Number of rows to process (10% weight)
        # Fewer rows = simpler
        num_rows = len(chunk_matches)
        if num_rows <= 3:
            rows_score = 0
        elif num_rows <= 6:
            rows_score = 50
        else:
            rows_score = 100
        complexity += rows_score * 0.1

        # Factor 2: Match type distribution (20% weight)
        # exact_label matches are simpler than pattern/structural matches
        match_types = [m.get("match_type", "exact_label") for m in chunk_matches]
        pattern_matches = sum(1 for t in match_types if t != "exact_label")
        match_complexity = (
            (pattern_matches / len(match_types)) * 100 if match_types else 0
        )
        complexity += match_complexity * 0.2

        # Factor 3: Column mapping complexity (10% weight)
        # Direct mappings (col N -> col N+constant) are simpler
        mapping_complex = 50  # default medium complexity
        if header_mapping and "column_mapping" in header_mapping:
            mappings = header_mapping.get("column_mapping", [])
            if mappings:
                # Check if it's a simple offset mapping
                offsets = [
                    m.get("source_col", 0) - m.get("target_col", 0) for m in mappings
                ]
                if offsets and len(set(offsets)) == 1:
                    # All columns have same offset - simple
                    mapping_complex = 0
                else:
                    # Complex/irregular mapping
                    mapping_complex = 100
        complexity += mapping_complex * 0.1

        # Factor 4: Leading empty cells detection (35% weight) - CRITICAL FACTOR
        # Detect patterns like ",,,,1,2,3" vs ",,,1,2,3" alignment issues
        leading_empty_misalignment = 0
        leading_empty_count_table = []
        leading_empty_count_source = []

        # Check filtered table for leading empty cells
        for line in filtered_table:
            if isinstance(line, str) and "\t" in line:
                parts = line.split("\t")
                # Skip the row label part (first element after "Row X: label:")
                if len(parts) > 1:
                    data_parts = parts[1:]  # Skip row label, focus on data
                    leading_empties = 0
                    for p in data_parts:
                        # Consider empty/whitespace/dash/zero as empty
                        if not p.strip() or p.strip() in [
                            "-",
                            "[blank]",
                            "[no data]",
                            "0",
                        ]:
                            leading_empties += 1
                        else:
                            break  # Stop at first non-empty
                    leading_empty_count_table.append(leading_empties)

        # Check filtered source for leading empty cells
        for line in filtered_source:
            if isinstance(line, str) and "\t" in line:
                parts = line.split("\t")
                # Skip the row label part (first element after "Row X:")
                if len(parts) > 1:
                    data_parts = parts[1:]  # Skip row label, focus on data
                    leading_empties = 0
                    for p in data_parts:
                        # Consider empty/whitespace/dash/zero as empty
                        if not p.strip() or p.strip() in ["-", "0"]:
                            leading_empties += 1
                        else:
                            break
                    leading_empty_count_source.append(leading_empties)

        # Calculate misalignment score
        if leading_empty_count_table and leading_empty_count_source:
            # Check if leading empties are inconsistent between table and source
            avg_table_empties = sum(leading_empty_count_table) / len(
                leading_empty_count_table
            )
            avg_source_empties = sum(leading_empty_count_source) / len(
                leading_empty_count_source
            )

            # Debug logging for leading empty detection

            # Big difference in leading empties = high complexity
            if abs(avg_table_empties - avg_source_empties) > 2:
                leading_empty_misalignment = 100

            elif abs(avg_table_empties - avg_source_empties) > 1:
                leading_empty_misalignment = 100

            elif max(avg_table_empties, avg_source_empties) > 3:
                # Many leading empties even if consistent = medium complexity
                leading_empty_misalignment = 100

            else:
                leading_empty_misalignment = 0

        complexity += leading_empty_misalignment * 0.35

        # Factor 5: Overall data sparsity (25% weight)
        # Many empty/blank cells = more complex (harder to match)
        empty_count = 0
        total_cells = 0
        for line in filtered_table:
            if isinstance(line, str):
                # Parse formatted line "Row X: label: \tval1\tval2..."
                if "\t" in line:
                    # Split by tabs to get cells
                    parts = line.split("\t")
                    total_cells += len(parts)
                    # Count empty/blank indicators
                    empty_count += sum(
                        1
                        for p in parts
                        if p.strip() in ["-", "[blank]", "[no data]", "", "0"]
                    )

        sparsity = (empty_count / total_cells * 100) if total_cells > 0 else 0
        complexity += sparsity * 0.25

        return complexity

    def _process_validation_chunk(
        self,
        chunk_id: int,
        chunk_matches: List[Dict[str, Any]],
        table_2d: List[List[Any]],
        source_doc: str,
        header_mapping: Dict[str, Any],
        total_chunks: int,
        user_text,
    ) -> Dict[str, Any]:
        """
        Process a single chunk of matches with progress updates.
        """
        # Filter data for this chunk
        filtered_table, table_rows = self._filter_table_for_chunk(
            table_2d, chunk_matches
        )
        filtered_source, source_rows = self._filter_source_for_chunk(
            source_doc, chunk_matches
        )

        # Calculate complexity before emitting progress
        complexity_score = self._calculate_chunk_complexity(
            chunk_matches, filtered_table, filtered_source, header_mapping
        )

        self._emit_progress(
            "validation_chunk",
            f"Processing chunk {chunk_id}...",
            {
                "chunk_id": chunk_id,
                "chunk_progress": f"{chunk_id}/{total_chunks}",
                "rows_in_chunk": len(chunk_matches),
                "table_rows_sent": len(filtered_table),
                "source_rows_sent": len(filtered_source),
                "complexity_score": round(complexity_score, 1),
                "reasoning_mode": "fast" if complexity_score < 30 else "standard",
                "status": "processing",
            },
        )

        # Emit details about which rows are being processed in this chunk
        for i, match in enumerate(chunk_matches):
            row_label = match.get(
                "table_label", f"Row {match.get('table_row', 'unknown')}"
            )
            self._emit_progress(
                "cell_processing",
                f"Analyzing {row_label}...",
                {
                    "chunk_id": chunk_id,
                    "row_index": i + 1,
                    "total_rows": len(chunk_matches),
                    "table_row": match.get("table_row"),
                    "source_row": match.get("source_row"),
                    "row_label": row_label,
                },
            )

        markdown_table = self._to_markdown_table(
            filtered_table, include_row_numbers=True
        )
        markdown_source = self._to_markdown_table(
            filtered_source, include_row_numbers=True
        )
        prompt = f"""
# Table Update Task

## Objective
Update target table values using source data while preserving original formatting.

## Core Rules
1. **Match rows** by comparing table_label to source row labels
2. **Update only** cells where source values numerically differ from target values
3. **Preserve formatting** - keep dollar signs, commas, parentheses exactly as shown in target
4. **Skip equivalent zeros** - treat 0, "-", and empty cells as same value - DO NOT generate updates for these
5. **Important**: "-" (dash) represents zero, not a negative number. "-15000" is negative fifteen thousand.

## CRITICAL COLUMN RULE
- Column 0 contains row identifiers and must NEVER be updated
- Before applying any update, verify the column number is >= 1

## Column Mapping Application
- target_col numbers refer to the actual table column positions (0-based: 0, 1, 2, 3, 4...)
- Never generate updates for column 0 regardless of what the mapping contains
- Column 0 is always the row identifier and should remain unchanged

## Column Processing Logic
For each matched row, determine the appropriate update method:

**Method 1 - Column Mapping (for aligned data):**
- Use when target and source data positions align
- Apply header mapping: Target col X = Source col Y

**Method 2 - Sequential Fill (for sparse data):**
- Use when target has leading empty columns but source has data
- Find first empty/zero column in target
- Fill sequentially with non-zero values from source
- Preserve target formatting style

**Auto-detect which method to use based on data patterns**

## Value Comparison Examples
- `$12,000` vs `20000` → UPDATE to `$20,000`
- `($30,000)` vs `-35000` → UPDATE to `($35,000)`
- `0` vs `-` → SKIP (equivalent) - NO UPDATE
- `($10,000)` vs `0` → UPDATE to `-`
- `[empty]` vs `188000` → UPDATE to formatted value (e.g., `$188,000`)
- `-` vs `-15000` → UPDATE to `($15,000)` (dash means zero, -15000 is negative number)
- `-` vs `0` → SKIP - NO UPDATE (both represent zero)

## Processing Steps
1. For each discovered match, analyze target vs source data patterns
2. Choose column mapping or sequential fill method
3. Compare values and format source to match target style
4. Generate update instruction only for cells that differ numerically

## Output Format - ONLY JSON
```json
{{
  "updates": [
    {{"r": row_number, "c": column_number, "o": "original_value", "n": "new_value"}}
  ]
}}
```

## Data

## HEADER MAPPING - use this info to align source and table data
{json.dumps(header_mapping, indent=2)}

## MATCHES - also include source --> table row mapping:
{json.dumps(chunk_matches, indent=2)}

## TABLE ROWS (filtered to relevant rows for this chunk):
{markdown_table}

## SOURCE CONTENT (filtered to relevant rows for this chunk):
{markdown_source}
        """

        # Add user specifications if provided
        if user_text:
            prompt += f"""

## USER SPECIFICATIONS
When provided, user specifications modify the task execution while preserving core data integrity rules:

**Scope Specifications** (define WHICH data to process):
- Column limitations: "update only [column name]", "skip [column name]"
- Row limitations: "only rows 1-5", "exclude header row"
- Value filters: "only negative values", "only changed values"

**Formatting Specifications** (define HOW to format output):
- Format overrides: "use whole numbers only", "no dollar signs", "round to nearest thousand"
- Style changes: "use parentheses for all negatives", "add commas to all numbers"
- Display preferences: "show as percentages", "remove decimal places"

**Application Priority**:
1. **Core Rules Always Apply**: Row matching, column 0 protection, equivalent zero handling, and basic data integrity rules cannot be overridden
2. **Scope Changes**: User scope specifications filter which columns/rows/values are processed
3. **Formatting Changes**: User formatting specifications modify how values are displayed in the output
4. **Default Preservation**: When user specifications don't address a particular aspect, use the default rules for that aspect

**Examples**:
- "update only XZX col" → Process only column XYZ, apply standard formatting rules
- "no dollar signs" → Process all mapped columns, remove $ symbols from output formatting
- "round to whole numbers" → Process all mapped columns, eliminate decimal places in formatting
- "only update negative values" → Process all mapped columns, only generate updates where source value is negative

### USER SPECIFICATION:
{user_text}
"""

        # Complexity already calculated earlier (line 1117)
        # Route based on complexity: None for simple tasks, "low" for everything else
        if complexity_score < 30:
            reasoning_effort = None
            model = "google/gemini-2.5-flash:nitro"
        else:
            reasoning_effort = "low"
            model = "x-ai/grok-3-mini:nitro"

        # Use the same LLM logic as the original method
        llm = self._get_openrouter_llm()
        if llm:
            try:
                from .llm_providers import LLMConfig, LLMMessage

                messages = [LLMMessage(role="user", content=prompt)]
                config = LLMConfig(
                    temperature=0,
                    max_tokens=32000,
                    seed=123 + chunk_id,  # Different seed per chunk
                    system_prompt=f"""You are processing chunk {chunk_id}/{total_chunks} of a table update task.
Process only the matches in this chunk for speed and accuracy.
Return only valid JSON with properly escaped special characters (tabs as \\t, newlines as \\n).""",
                    reasoning_effort=reasoning_effort,
                )

                response = llm.generate(messages, config, model=model)
                result = self._parse_json_response(response.content)

                # Emit chunk progress update
                self._emit_progress(
                    "validation_chunk_progress",
                    f"Chunk {chunk_id} processed",
                    {
                        "chunk_id": chunk_id,
                        "status": "completed",
                        "updates_found": len(result.get("updates", [])),
                    },
                )

                return result

            except Exception as e:
                self.logger.error(f"OpenRouter failed for chunk {chunk_id}: {e}")
                raise
        else:
            # Fallback to Gemini
            contents = [
                types.Content(role="user", parts=[types.Part.from_text(text=prompt)])
            ]

            config = types.GenerateContentConfig(
                seed=123 + chunk_id,
                temperature=0,
                top_p=1,
                max_output_tokens=16000,
                safety_settings=self._get_safety_settings(),
                system_instruction=[
                    SOURCE_POLICY,
                    f"Processing chunk {chunk_id}/{total_chunks} of table updates.",
                    "CRITICAL: USER REQUESTS TAKE ABSOLUTE PRIORITY OVER ALL DEFAULT BEHAVIOR.",
                    "USER SPECIFICATIONS ARE MANDATORY AND OVERRIDE ALL DEFAULT PROCESSING.",
                    "Return only valid JSON with properly escaped special characters (tabs as \\t, newlines as \\n).",
                ],
            )

            response = self._stream_generate_content(
                contents, config, "gemini-2.5-flash"
            )
            result = self._parse_json_response(response)

            self._emit_progress(
                "validation_chunk_progress",
                f"Chunk {chunk_id} processed",
                {
                    "chunk_id": chunk_id,
                    "status": "completed",
                    "updates_found": len(result.get("updates", [])),
                },
            )

            return result

    def _merge_chunk_results(
        self, chunk_results: List[Tuple[int, Dict[str, Any]]], total_chunks: int
    ) -> Dict[str, Any]:
        """
        Merge results from all chunks with progress updates.
        """
        all_updates = []

        # Sort by chunk_id to maintain order
        chunk_results.sort(key=lambda x: x[0])

        for chunk_id, chunk_result in chunk_results:
            chunk_updates = chunk_result.get("updates", [])
            all_updates.extend(chunk_updates)

        # Sort final updates by row, then column
        all_updates.sort(key=lambda u: (u.get("r", 0), u.get("c", 0)))

        total_updates = len(all_updates)
        self._emit_progress(
            "validation_merge_complete",
            "All chunks merged successfully",
            {
                "total_updates": total_updates,
                "chunks_processed": len(chunk_results),
                "expected_chunks": total_chunks,
            },
        )

        return {"updates": all_updates}

    def _focused_validation_prompt(
        self,
        table_2d: List[List[Any]],
        source_doc: str,
        discovered_matches: Dict[str, Any],
        header_mapping,
        user_text: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Step 2: Focused validation using discovered matches for speed optimization.
        Only processes table rows and source sections that have potential matches.
        """

        prompt = f"""
# Table Update Task

## Objective
Update target table values using source data while preserving original formatting.

## Core Rules
1. **Match rows** by comparing table_label to source row labels
2. **Update only** cells where source values numerically differ from target values
3. **Preserve formatting** - keep dollar signs, commas, parentheses exactly as shown in target
4. **Skip equivalent zeros** - treat 0, "-", and empty cells as same value - DO NOT generate updates for these
5. **Important**: "-" (dash) represents zero, not a negative number. "-15000" is negative fifteen thousand.

## Column Processing Logic
For each matched row, determine the appropriate update method:

**Method 1 - Column Mapping (for aligned data):**
- Use when target and source data positions align
- Apply header mapping: Target col X = Source col Y

**Method 2 - Sequential Fill (for sparse data):**
- Use when target has leading empty columns but source has data
- Find first empty/zero column in target
- Fill sequentially with non-zero values from source
- Preserve target formatting style

**Auto-detect which method to use based on data patterns**

## Value Comparison Examples
- `$12,000` vs `20000` → UPDATE to `$20,000`
- `($30,000)` vs `-35000` → UPDATE to `($35,000)`
- `0` vs `-` → SKIP (equivalent) - NO UPDATE
- `($10,000)` vs `0` → UPDATE to `-`
- `[empty]` vs `188000` → UPDATE to formatted value (e.g., `$188,000`)
- `-` vs `-15000` → UPDATE to `($15,000)` (dash means zero, -15000 is negative number)
- `-` vs `0` → SKIP - NO UPDATE (both represent zero)

## Processing Steps
1. For each discovered match, analyze target vs source data patterns
2. Choose column mapping or sequential fill method
3. Compare values and format source to match target style
4. Generate update instruction only for cells that differ numerically

## Output Format - ONLY JSON
```json
{{
  "updates": [
    {{"r": row_number, "c": column_number, "o": "original_value", "n": "new_value"}}
  ]
}}
```

## Data

## HEADER MAPPING - use this info to align source and table data
{json.dumps(header_mapping, indent=2)}

## MATCHES - also include source --> table row mapping:
{json.dumps(discovered_matches, indent=2)}

## TABLE ROWS (old target table that you're updating):
{self._to_markdown_table(table_2d, include_row_numbers=True)}

## SOURCE CONTENT:
{self._to_markdown_table(source_doc, include_row_numbers=True)}
"""

        # Add user specifications if provided
        if user_text:
            prompt += f"""

🚨 CRITICAL: USER REQUEST TAKES ABSOLUTE PRIORITY 🚨

**MANDATORY - OVERRIDE ALL DEFAULT BEHAVIOR**

User Specification: {user_text}

⚠️  THE ABOVE USER SPECIFICATION MUST BE FOLLOWED EXACTLY. IT OVERRIDES ALL OTHER INSTRUCTIONS, DEFAULT FORMATTING, AND DEFAULT PROCESSING. ⚠️
"""

        # Use OpenRouter if available, otherwise fallback to Gemini
        llm = self._get_openrouter_llm()
        if llm:
            try:
                from .llm_providers import LLMConfig, LLMMessage

                # Create messages
                messages = [LLMMessage(role="user", content=prompt)]

                # Create config
                config = LLMConfig(
                    temperature=0,
                    max_tokens=64000,
                    seed=123,
                    system_prompt="""You are a focused table updater working with pre-identified matches.
CRITICAL: USER REQUESTS TAKE ABSOLUTE PRIORITY OVER ALL DEFAULT BEHAVIOR.
USER SPECIFICATIONS ARE MANDATORY AND OVERRIDE ALL DEFAULT PROCESSING.
Process only the discovered candidate matches for speed.
Maintain accuracy while leveraging the focused context.
Return only valid JSON with properly escaped special characters (tabs as \\t, newlines as \\n).""",
                )

                # Generate response
                response = llm.generate(messages, config, model="x-ai/grok-3-mini")
                return self._parse_json_response(response.content)

            except Exception as e:
                # Fallback to original Gemini implementation
                self.logger.warning(
                    f"OpenRouter generation failed: {e}, falling back to Gemini"
                )

        # Fallback to Gemini if OpenRouter not available or failed
        contents = [
            types.Content(role="user", parts=[types.Part.from_text(text=prompt)])
        ]

        config = types.GenerateContentConfig(
            seed=123,
            temperature=0,
            top_p=1,
            max_output_tokens=32000,
            safety_settings=self._get_safety_settings(),
            system_instruction=[
                SOURCE_POLICY,
                "You are a focused table updater working with pre-identified matches.",
                "CRITICAL: USER REQUESTS TAKE ABSOLUTE PRIORITY OVER ALL DEFAULT BEHAVIOR.",
                "USER SPECIFICATIONS ARE MANDATORY AND OVERRIDE ALL DEFAULT PROCESSING.",
                "Process only the discovered candidate matches for speed.",
                "Maintain accuracy while leveraging the focused context.",
                "Return only valid JSON with properly escaped special characters (tabs as \\t, newlines as \\n).",
            ],
        )

        response = self._stream_generate_content(contents, config, "gemini-2.5-flash")
        return self._parse_json_response(response)

    def _extract_relevant_source_with_context(
        self,
        source_doc: str,
        candidate_matches: List[Dict[str, Any]],
        relevant_src_rows: set,
    ) -> str:
        """
        Extract relevant sections from source document using only the rows specified in relevant_src_rows.
        Format output as "Row X: {row_label}: \t{data1}\t{data2}..." to match table format.
        """
        source_lines = source_doc.split("\n")

        # Only extract lines that are in relevant_src_rows
        formatted_sections = []
        for row_num in sorted(relevant_src_rows):
            if 0 <= row_num < len(source_lines):
                line = source_lines[row_num]

                # Clean any existing tabs first
                line_cleaned = line.replace("\t", " ")

                # Try to parse as comma separated values (after cleaning tabs)
                if "," in line_cleaned:
                    parts = line_cleaned.split(",")
                    if len(parts) > 1:
                        row_label = parts[0].strip()
                        # Clean tabs from each part before joining with new tabs
                        data_values = "\t".join(p.strip() for p in parts[1:])
                        formatted_sections.append(
                            f"Row {row_num}: {row_label}: \t{data_values}"
                        )
                    else:
                        formatted_sections.append(f"Row {row_num}: {line_cleaned}")
                else:
                    # Keep as is with row number (already cleaned of tabs)
                    formatted_sections.append(f"Row {row_num}: {line_cleaned}")

        # If we didn't get enough content, add some context around the relevant rows
        if len(formatted_sections) < 3 or len("\n".join(formatted_sections)) < 200:
            # Add context: include 1 line before and after each relevant row
            expanded_rows = set()
            for row_num in relevant_src_rows:
                expanded_rows.add(row_num)
                if row_num > 0:
                    expanded_rows.add(row_num - 1)
                if row_num < len(source_lines) - 1:
                    expanded_rows.add(row_num + 1)

            # Re-extract with expanded rows
            formatted_sections = []
            for row_num in sorted(expanded_rows):
                if 0 <= row_num < len(source_lines):
                    line = source_lines[row_num]

                    # Clean any existing tabs first
                    line_cleaned = line.replace("\t", " ")

                    # Try to parse as comma separated values (after cleaning tabs)
                    if "," in line_cleaned:
                        parts = line_cleaned.split(",")
                        if len(parts) > 1:
                            row_label = parts[0].strip()
                            data_values = "\t".join(p.strip() for p in parts[1:])
                            formatted_sections.append(
                                f"Row {row_num}: {row_label}: \t{data_values}"
                            )
                        else:
                            formatted_sections.append(f"Row {row_num}: {line_cleaned}")
                    else:
                        # Keep as is with row number (already cleaned of tabs)
                        formatted_sections.append(f"Row {row_num}: {line_cleaned}")

        return "\n".join(formatted_sections)

    def _prompt_chaining_validation_multimodal(
        self,
        table_2d: List[List[Any]],
        multimodal_files: List[types.Content],
        user_text: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Multimodal version of prompt chaining validation for PDFs and Excel files.
        """

        self._emit_progress(
            "initialization",
            "Processing uploaded documents...",
            {
                "table_size": f"{len(table_2d)}x{len(table_2d[0]) if table_2d else 0}",
                "file_count": len(multimodal_files),
            },
        )

        # Step 1: Quick match discovery with multimodal files
        self._emit_progress(
            "discovery", "Analyzing document content...", {"status": "extracting_data"}
        )
        potential_matches = self._discover_potential_matches_multimodal(
            table_2d, multimodal_files
        )

        # If no potential matches found, return empty
        if not potential_matches.get("candidate_matches"):
            self._emit_progress(
                "complete", "No matching data found in documents", {"matches": 0}
            )
            return {"updates": []}

        matches_count = len(potential_matches.get("candidate_matches", []))

        # Step 1.5: Filter to only rows with actual value changes
        self._emit_progress(
            "filtering",
            "Detecting rows with value changes...",
            {"potential_matches": matches_count},
        )
        filtered_matches = self._filter_changed_rows_multimodal(
            table_2d, multimodal_files, potential_matches
        )

        filtered_count = len(filtered_matches.get("candidate_matches", []))
        if filtered_count == 0:
            self._emit_progress(
                "complete",
                "No value changes found in documents",
                {"filtered_matches": 0},
            )
            return {"updates": []}

        # Step 2: Use focused validation with filtered matches
        self._emit_progress(
            "validation",
            "Validating and refining updates...",
            {"matches_with_changes": filtered_count},
        )
        validation_result = self._focused_validation_prompt_multimodal(
            table_2d, multimodal_files, filtered_matches, user_text
        )

        # Step 3: Final formatting refinement to ensure precise number formatting
        self._emit_progress(
            "formatting",
            "Applying final formatting refinement...",
            {"validated_updates": len(validation_result.get("updates", []))},
        )
        return self._final_formatting_refinement_multimodal(
            table_2d, multimodal_files, validation_result
        )

    def _discover_potential_matches_multimodal(
        self, table_2d: List[List[Any]], multimodal_files: List[types.Content]
    ) -> Dict[str, Any]:
        """
        Multimodal version of match discovery for PDFs and Excel files.
        """
        prompt = f"""
You are a quick table-source matcher. Your job is to rapidly identify potential matches between table labels and source document content.

SCAN this table and the attached PDF/Excel files to find potential matches:

<TABLE>:
{self._format_table_sample(table_2d)}"""

        # Add text context if available
        text_context = self.tag_metadata.get("text_context", [])
        if text_context:
            context_text = ""
            for ctx_shape in text_context:
                content = ctx_shape.get("content", "").strip()
                if content:
                    context_text += f'- "{content}"\n'

            if context_text:
                prompt += f"""

<TEXT CONTEXT FROM SLIDE>:
{context_text.strip()}
(This context helps understand what the table represents)"""

        prompt += """

Find potential matches using these rules:
1. Look for EXACT or VERY SIMILAR labels between table rows/columns and source content
2. Focus on the first column of the table (usually contains row labels)
3. Ignore headers and focus on data rows
4. Consider variations like "Net Income" vs "Net income" vs "NET INCOME"
5. Flag rows that have ANY reasonable match possibility
6. Maintain order that you see matches according to source document. EX: source: 1, 2, 3. table: 1, 3, 2. Return 1, 2, 3
6. IMPORTANT: For total/summary rows (containing "Total", "Sum", etc.), make sure to find the corresponding total values in the source document

Return ONLY this JSON format:
{{
    "candidate_matches": [
        {{
            "table_row": 2,
            "source_row": 5,
            "table_label": "Net Income",
            "source_matches": ["Net Income: $15,000", "net income,15000"],
            "confidence": 0.9
        }}
    ],
    "total_candidates": 3
}}
"""

        # Build content with multimodal files
        content_parts = [
            types.Part.from_text(text=prompt),
            types.Part.from_text(text="[SOURCE DOCUMENTS]"),
        ]

        contents = [types.Content(role="user", parts=content_parts), multimodal_files]

        config = types.GenerateContentConfig(
            temperature=0.1,
            top_p=1,
            max_output_tokens=16000,
            safety_settings=self._get_safety_settings(),
            system_instruction=[
                SOURCE_POLICY,
                "You are a rapid table-source matcher.",
                "CRITICAL: USER REQUESTS TAKE ABSOLUTE PRIORITY OVER ALL DEFAULT BEHAVIOR.",
                "USER SPECIFICATIONS ARE MANDATORY AND OVERRIDE ALL DEFAULT PROCESSING.",
                "Find potential matches quickly and accurately.",
                "Be inclusive - better to include a potential match than miss one.",
                "Return only valid JSON with properly escaped special characters (tabs as \\t, newlines as \\n).",
            ],
        )

        response = self._stream_generate_content(contents, config)
        return self._parse_json_response(response)

    def _filter_changed_rows_multimodal(
        self,
        table_2d: List[List[Any]],
        multimodal_files: List[types.Content],
        discovered_matches: Dict[str, Any],
    ) -> Dict[str, Any]:
        """
        Multimodal version of change detection filter.
        Identifies which discovered matches have actual value changes.
        """
        candidate_matches = discovered_matches.get("candidate_matches", [])

        if not candidate_matches:
            return discovered_matches

        # Extract relevant rows for comparison
        relevant_table_rows = {}
        for match in candidate_matches:
            row_idx = match.get("table_row", 0)
            if 0 <= row_idx < len(table_2d):
                relevant_table_rows[row_idx] = table_2d[row_idx]

        prompt = f"""
Quickly identify which of these discovered row matches have ACTUAL VALUE CHANGES.

DISCOVERED MATCHES:
{json.dumps(candidate_matches, indent=2)}

TABLE ROWS (current values):
"""
        for row_idx, row_data in relevant_table_rows.items():
            row_str = "\t".join(str(cell) for cell in row_data)
            prompt += f"\nRow {row_idx}: {row_str}"

        prompt += """

Compare the table values above with the attached PDF/Excel documents.

COMPARISON RULES:
1. Values are SAME if: 0 = "-" = empty = blank
2. Values are DIFFERENT if numeric values differ (ignore formatting)
3. Include "Total" rows if they have different values
4. ONLY return matches where at least one value has changed

Return JSON with only the matches that have actual changes:
{
    "candidate_matches": [
        {
            "table_row": 2,
            "source_row": 5,
            "table_label": "Net Income",
            "source_matches": ["Net Income: $15,000"],
            "has_changes": true,
            "changed_columns": [1, 2, 3]
        }
    ],
    "filtered_count": 2,
    "original_count": 50
}
"""

        # Build content with multimodal files
        content_parts = [
            types.Part.from_text(text=prompt),
            types.Part.from_text(text="[SOURCE DOCUMENTS FOR COMPARISON]"),
        ]

        contents = [types.Content(role="user", parts=content_parts), multimodal_files]

        config = types.GenerateContentConfig(
            temperature=0,
            top_p=1,
            max_output_tokens=8000,
            safety_settings=self._get_safety_settings(),
            system_instruction=[
                SOURCE_POLICY,
                "You are a value change detector for table data.",
                "CRITICAL: USER REQUESTS TAKE ABSOLUTE PRIORITY OVER ALL DEFAULT BEHAVIOR.",
                "USER SPECIFICATIONS ARE MANDATORY AND OVERRIDE ALL DEFAULT PROCESSING.",
                "Quickly identify which rows have actual value changes.",
                "Be precise and fast.",
                "Return only valid JSON with properly escaped special characters (tabs as \\t, newlines as \\n).",
            ],
        )

        try:
            response = self._stream_generate_content(contents, config)
            filtered_result = self._parse_json_response(response)

            len(candidate_matches)
            len(filtered_result.get("candidate_matches", []))

            return filtered_result
        except Exception as e:
            self.logger.warning(
                f"Multimodal change detection failed, using all matches: {e}"
            )
            return discovered_matches

    def _focused_validation_prompt_multimodal(
        self,
        table_2d: List[List[Any]],
        multimodal_files: List[types.Content],
        discovered_matches: Dict[str, Any],
        user_text: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Multimodal version of focused validation for PDFs and Excel files.
        """
        candidate_matches = discovered_matches.get("candidate_matches", [])

        # Create filtered table sample focusing on relevant rows
        filtered_table_lines = []
        relevant_rows = set()
        for match in candidate_matches:
            relevant_rows.add(match.get("table_row", 0))

        for i, row in enumerate(table_2d):
            if i in relevant_rows or i == 0:  # Include headers and relevant rows
                row_str = "\\t".join(str(cell) for cell in row)
                filtered_table_lines.append(f"Row {i}: {row_str}")

        prompt = f"""
You are a focused table updater. You have been given PRE-IDENTIFIED potential matches to speed up processing.

FOCUS ONLY ON THESE DISCOVERED MATCHES:
{json.dumps(candidate_matches, indent=2)}

RELEVANT TABLE ROWS (CURRENT VALUES IN THE TABLE):
{chr(10).join(filtered_table_lines)}

VALIDATION RULES:
1. Only update cells that have SAME ROW LABEL matches from the discovered matches
2. Keep the SAME number format as old value. VERY IMPORTANT
3. NEVER update headers (row 0)
4. ONLY UPDATE CELLS THAT HAVE CHANGED VALUE
5. IF source has '-' or 0 or empty, and table has 0 or '-' or empty, SKIP (they mean the same thing)
6. Double-check each discovered match for accuracy before updating
7. IMPORTANT: Process ALL discovered matches including total/summary rows - if a "Total" row is discovered, make sure to update its values
8. If a discovered match only has the label but not values, SEARCH the PDF/Excel for values associated with that label (especially for "Total" rows)
9. IMPORTANT: If order of rows should change according to values or SOURCE DOCUMENT, you must change the row order.

FIELD DEFINITIONS FOR OUTPUT:
- "o" (old_value) = CURRENT value in the table (what you see in RELEVANT TABLE ROWS above)
- "n" (new_value) = NEW value from the source document (what you found in the PDF/Excel)

IMPORTANT: For each discovered row label, you MUST find the corresponding values in the source document and update ALL columns that have changed values.

EXAMPLE:
If table shows "$12,000" and source document shows "$13,500", then:
- "o": "$12,000" (current table value)
- "n": "$13,500" (new value from source)

Return ONLY this JSON format:
{{
    "updates": [
        {{
            "r": 7,
            "c": 2,
            "o": "$12,000",
            "n": "$13,500"
        }}
    ],
    "skipped_candidate_match":[{{candidate_match, reason}}]
}}
"""

        # Add user specifications if provided
        if user_text:
            prompt += f"""

🚨 CRITICAL: USER REQUEST TAKES ABSOLUTE PRIORITY 🚨

**MANDATORY - OVERRIDE ALL DEFAULT BEHAVIOR**

User Specification: {user_text}

⚠️  THE ABOVE USER SPECIFICATION MUST BE FOLLOWED EXACTLY. IT OVERRIDES ALL OTHER INSTRUCTIONS, DEFAULT FORMATTING, AND DEFAULT PROCESSING. ⚠️
"""

        # Build content with multimodal files
        content_parts = [
            types.Part.from_text(text=prompt),
            types.Part.from_text(text="[SOURCE DOCUMENTS]"),
        ]

        contents = [types.Content(role="user", parts=content_parts), multimodal_files]

        config = types.GenerateContentConfig(
            seed=123,
            temperature=0,
            top_p=1,
            max_output_tokens=32000,
            safety_settings=self._get_safety_settings(),
            system_instruction=[
                SOURCE_POLICY,
                "You are a focused table updater working with pre-identified matches.",
                "CRITICAL: USER REQUESTS TAKE ABSOLUTE PRIORITY OVER ALL DEFAULT BEHAVIOR.",
                "USER SPECIFICATIONS ARE MANDATORY AND OVERRIDE ALL DEFAULT PROCESSING.",
                "Process only the discovered candidate matches for speed.",
                "Maintain accuracy while leveraging the focused context.",
                "Return only valid JSON with properly escaped special characters (tabs as \\t, newlines as \\n).",
            ],
        )

        response = self._stream_generate_content(contents, config)
        return self._parse_json_response(response)

    def _final_formatting_refinement(
        self,
        table_2d: List[List[Any]],
        source_doc: str,
        validation_result: Dict[str, Any],
    ) -> Dict[str, Any]:
        """
        Final formatting refinement step to ensure exact number formatting consistency.
        Uses a fast model to analyze source formatting patterns and apply them to updates.
        """
        updates = validation_result.get("updates", [])
        if not updates:
            return validation_result

        # Extract examples of source formatting for pattern analysis
        source_lines = (
            source_doc.split("\n") if isinstance(source_doc, str) else source_doc
        )

        prompt = f"""
# Final Formatting Refinement Task

## Objective
Ensure the proposed table updates match the exact number formatting patterns found in the source document.

## Source Document Pattern Analysis
Examine these source document lines for formatting patterns:
{chr(10).join(source_lines[:20])}

## Updates to Refine
{json.dumps(updates, indent=2)}
## Core Process
1. **Analyze target formatting** - Extract the formatting pattern from each current_value
2. **Convert source values** - Transform raw source data using target patterns
3. **Apply consistently** - Ensure new values match target table's style exactly

## Formatting Priority Rules
**Primary Rule**: New values must adopt the EXACT formatting pattern of the current_value in the same table position.

**Pattern Matching Logic**:
- If target has currency symbol → apply currency symbol to new value
- If target has commas → add commas to new value
- If target has percentage → convert decimal to percentage format
- If target shows whole numbers → round new value appropriately
- If target has specific decimal places → match decimal precision

## Column Analysis Method
For each update:
1. **Extract pattern** from current_value (currency, decimals, separators, etc.)
2. **Identify raw value** from source data
3. **Apply target pattern** to raw value
4. **Maintain column consistency** across all rows

## Format Conversion Examples
- Target: "$49,035" + Source: 49706 → Output: "$49,706"
- Target: "16.3%" + Source: 0.162 → Output: "16.2%"
- Target: "$70" + Source: 71.31 → Output: "$71"
- Target: "49" + Source: 49.48 → Output: "49"
- Target: "($1,000)" + Source: -1500 → Output: "($1,500)"

## Consistency Rules
- **Same column = same format**: All values in one column should use identical formatting
- **Preserve target style**: Never introduce formatting not present in target table
- **Round appropriately**: Match target's decimal precision (whole numbers vs decimals)
- **Handle negatives**: Use target's negative number style (parentheses vs minus signs)

## Critical Instructions
- **Source values are raw data** that need formatting applied
- **Target patterns are templates** to follow exactly
- **Don't preserve source formatting** - only target formatting matters
- **Convert, don't just refine** - this is data transformation, not minor adjustments

## Decimal Precision Detection
**Step-by-step precision matching**:

1. **Analyze current_value format**:
   - "$70" = currency + whole number (0 decimal places)
   - "49" = whole number (0 decimal places)
   - "16.3%" = percentage with 1 decimal place
   - "$1,234.56" = currency with 2 decimal places

2. **Apply same precision to new_value**:
   - If current shows 0 decimals → round new value to 0 decimals
   - If current shows 1 decimal → round new value to 1 decimal
   - If current shows 2 decimals → round new value to 2 decimals

3. **Rounding examples**:
   - Target "$70" + Raw 71.31 → "$71" (round to 0 decimals)
   - Target "49" + Raw 49.48 → "49" (round to 0 decimals)
   - Target "$40" + Raw 40.51 → "$40" (round to 0 decimals)
   - Target "16.3%" + Raw 0.162 → "16.2%" (round to 1 decimal)

## Output Requirements
Apply target formatting patterns to create properly formatted new values that maintain visual consistency with the existing table structure.

## Output Format
Return ONLY valid JSON:
```json
{{
  "updates": [
    {{"r": 2, "c": 1, "o": "$12,000", "n": "$15,500"}},
    {{"r": 3, "c": 1, "o": "($5,000)", "n": "($7,200)"}}
  ]
}}
```

Focus on making the formatting precisely match the source document patterns.
"""

        # Use fast model for formatting refinement
        llm = self._get_openrouter_llm()
        if llm:
            try:
                from .llm_providers import LLMConfig, LLMMessage

                messages = [LLMMessage(role="user", content=prompt)]
                config = LLMConfig(
                    temperature=0,
                    max_tokens=32000,
                    seed=456,
                    system_prompt="You are a formatting specialist. Apply exact source formatting patterns to table updates while preserving numerical values.",
                )

                response = llm.generate(
                    messages, config, model="google/gemini-2.5-flash"
                )
                refined_result = self._parse_json_response(response.content)

                if refined_result.get("updates"):
                    # Replace updates with refined ones
                    validation_result["updates"] = refined_result["updates"]

                else:
                    self.logger.warning(
                        "Formatting refinement returned no updates, keeping original"
                    )

                return validation_result

            except Exception as e:
                self.logger.warning(
                    f"Formatting refinement failed, keeping original updates: {e}"
                )
                return validation_result
        else:
            return validation_result

    def _final_formatting_refinement_multimodal(
        self,
        table_2d: List[List[Any]],
        multimodal_files: List[types.Content],
        validation_result: Dict[str, Any],
    ) -> Dict[str, Any]:
        """
        Multimodal version of final formatting refinement for PDFs and Excel files.
        """
        updates = validation_result.get("updates", [])
        if not updates:
            return validation_result

        prompt = f"""
# Final Formatting Refinement Task

## Objective
Ensure the proposed table updates match the exact number formatting patterns found in the source document.

## Source Document Pattern Analysis
Examine these source document lines: (see attached document)

## Updates to Refine
{json.dumps(updates, indent=2)}
## Core Process
1. **Analyze target formatting** - Extract the formatting pattern from each current_value
2. **Convert source values** - Transform raw source data using target patterns
3. **Apply consistently** - Ensure new values match target table's style exactly

## Formatting Priority Rules
**Primary Rule**: New values must adopt the EXACT formatting pattern of the current_value in the same table position.

**Pattern Matching Logic**:
- If target has currency symbol → apply currency symbol to new value
- If target has commas → add commas to new value
- If target has percentage → convert decimal to percentage format
- If target shows whole numbers → round new value appropriately
- If target has specific decimal places → match decimal precision

## Column Analysis Method
For each update:
1. **Extract pattern** from current_value (currency, decimals, separators, etc.)
2. **Identify raw value** from source data
3. **Apply target pattern** to raw value
4. **Maintain column consistency** across all rows

## Format Conversion Examples
- Target: "$49,035" + Source: 49706 → Output: "$49,706"
- Target: "16.3%" + Source: 0.162 → Output: "16.2%"
- Target: "$70" + Source: 71.31 → Output: "$71"
- Target: "49" + Source: 49.48 → Output: "49"
- Target: "($1,000)" + Source: -1500 → Output: "($1,500)"

## Consistency Rules
- **Same column = same format**: All values in one column should use identical formatting
- **Preserve target style**: Never introduce formatting not present in target table
- **Round appropriately**: Match target's decimal precision (whole numbers vs decimals)
- **Handle negatives**: Use target's negative number style (parentheses vs minus signs)

## Critical Instructions
- **Source values are raw data** that need formatting applied
- **Target patterns are templates** to follow exactly
- **Don't preserve source formatting** - only target formatting matters
- **Convert, don't just refine** - this is data transformation, not minor adjustments

## Decimal Precision Detection
**Step-by-step precision matching**:

1. **Analyze current_value format**:
   - "$70" = currency + whole number (0 decimal places)
   - "49" = whole number (0 decimal places)
   - "16.3%" = percentage with 1 decimal place
   - "$1,234.56" = currency with 2 decimal places

2. **Apply same precision to new_value**:
   - If current shows 0 decimals → round new value to 0 decimals
   - If current shows 1 decimal → round new value to 1 decimal
   - If current shows 2 decimals → round new value to 2 decimals

3. **Rounding examples**:
   - Target "$70" + Raw 71.31 → "$71" (round to 0 decimals)
   - Target "49" + Raw 49.48 → "49" (round to 0 decimals)
   - Target "$40" + Raw 40.51 → "$40" (round to 0 decimals)
   - Target "16.3%" + Raw 0.162 → "16.2%" (round to 1 decimal)

## Output Requirements
Apply target formatting patterns to create properly formatted new values that maintain visual consistency with the existing table structure.

## Output Format
Return ONLY valid JSON:
```json
{{
  "updates": [
    {{"r": 2, "c": 1, "o": "$12,000", "n": "$15,500"}},
    {{"r": 3, "c": 1, "o": "($5,000)", "n": "($7,200)"}}
  ]
}}
```

Focus on making the formatting precisely match the source document patterns.
"""

        # Build content with multimodal files
        content_parts = [
            types.Part.from_text(text=prompt),
            types.Part.from_text(text="[SOURCE DOCUMENTS FOR FORMATTING ANALYSIS]"),
        ]

        contents = [types.Content(role="user", parts=content_parts), multimodal_files]

        config = types.GenerateContentConfig(
            temperature=0,
            top_p=1,
            max_output_tokens=8000,
            safety_settings=self._get_safety_settings(),
            system_instruction=[
                SOURCE_POLICY,
                "You are a formatting specialist working with multimodal documents.",
                "Apply exact source formatting patterns to table updates while preserving numerical values.",
                "Focus on precision and consistency with the source document formatting.",
                "Return only valid JSON with properly escaped special characters.",
            ],
        )

        try:
            response = self._stream_generate_content(
                contents, config, "gemini-2.5-flash"
            )
            refined_result = self._parse_json_response(response)

            if refined_result.get("updates"):
                # Replace updates with refined ones
                validation_result["updates"] = refined_result["updates"]

            else:
                self.logger.warning(
                    "Multimodal formatting refinement returned no updates, keeping original"
                )

            return validation_result

        except Exception as e:
            self.logger.warning(
                f"Multimodal formatting refinement failed, keeping original updates: {e}"
            )
            return validation_result
