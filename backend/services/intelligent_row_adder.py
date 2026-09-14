"""
Intelligent Data Adder Service - Advanced chart and table expansion using LLM prompt chaining.
Implements a four-stage pipeline for intelligent row and column addition with safety validation.
"""

import json
import logging
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Dict, List, Optional, Tuple

from google import genai
from google.genai import types

from .chart_post_processor import (
    ChartPostProcessor,
    post_process_intelligent_adder_results,
)
from .prompt_policy import SOURCE_POLICY


class IntelligentDataAdder:
    """
    Advanced data adder using LLM prompt chaining for intelligent table/chart expansion.
    Handles both row and column additions for different table types (time series, inventories, financial records)
    while maintaining data integrity. Uses unified logic to detect and add both dimensions.
    """

    def __init__(self, llm_client: genai.Client = None, chunk_size: int = 20):
        """
        Initialize with LLM client and processing parameters.

        Args:
            llm_client: Google Gemini client (will use existing if not provided)
            chunk_size: Rows to process at once for pattern detection
        """
        self.logger = logging.getLogger(__name__)
        self.chunk_size = chunk_size
        self.pattern_cache = {}

        # Use provided client or create new one
        if llm_client:
            self.client = llm_client
            self.model_name = "gemini-2.5-flash"
            # Set up safety settings method
            self._get_safety_settings = self._create_safety_settings
        else:
            # Initialize from existing LLM service
            from .llm_service import LLMService

            llm_service = LLMService()
            self.client = llm_service.client
            self.model_name = llm_service.model_name
            self._get_safety_settings = llm_service._get_safety_settings

        # Initialize OpenRouter LLM for advanced processing
        self._openrouter_llm = None

        # For parallel processing - increase workers for better parallelism
        self.executor = ThreadPoolExecutor(max_workers=6)

        # Initialize post-processor for date normalization and deduplication
        self.post_processor = ChartPostProcessor()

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

    def add_data(
        self,
        table: List[List[Any]],
        source_doc: str,
        table_type: Optional[str] = None,
        dimensions: str = "both",
        user_text: Optional[str] = None,
        action: str = "add",
    ) -> Dict[str, Any]:
        """
        Main entry point - returns new rows and/or columns to add to table/chart.

        Args:
            table: 2D array representing the table to expand
            source_doc: New data source document
            table_type: Optional hint about table type (time_series, inventory, financial, etc.)
            dimensions: Which dimensions to expand - 'rows', 'columns', or 'both' (default)
            user_text: Optional user specifications for how to process the data
            action: Operation mode - 'add', 'update', 'add-and-update', or 'replace' (default: 'add')

        Returns:
            Dictionary containing:
            - new_rows: List of rows to add with position info (for 'add' and 'add-and-update')
            - updated_rows: List of rows to update with position info (for 'update' and 'add-and-update')
            - new_columns: List of columns to add with position info
            - confidence_scores: Confidence for each addition
            - validation_report: Warnings and conflicts
        """
        # Validate action parameter
        VALID_ACTIONS = {"add", "update", "add-and-update", "replace"}
        if action not in VALID_ACTIONS:
            raise ValueError(
                f"Invalid action '{action}'. Must be one of {VALID_ACTIONS}"
            )

        # Safety check: For update actions, recommend focused dimension processing
        if action == "update" and dimensions == "both":
            self.logger.warning(
                "⚠️ ACTION=UPDATE with dimensions='both' may cause mixed add/update behavior. Consider specifying 'rows' or 'columns' for pure update behavior."
            )

        # Stage 1: Detect table pattern (now includes both row and column patterns)

        pattern = self._detect_table_pattern(table, dimensions, action, table_type)
        pattern.get("table_type", "unknown")
        primary_growth = pattern.get("primary_growth_dimension", "unknown")
        pattern.get("time_series_analysis", {})

        # Stage 2: Extract candidate data (both rows and columns) from source

        candidates = self._extract_candidates(
            source_doc, pattern, primary_growth, table, user_text, action
        )
        len(candidates.get("row_candidates", []))
        len(candidates.get("column_candidates", []))

        # Stage 3: Validate and position new data (both dimensions)

        validated_data = self._validate_and_position(
            candidates, table, pattern, primary_growth, user_text, action
        )
        len(validated_data.get("rows", []))
        len(validated_data.get("columns", []))

        # Stage 4: Check integrity for both row and column additions

        final_data = self._integrity_check(validated_data, table, primary_growth)
        len(final_data.get("rows", []))
        final_cols = len(final_data.get("columns", []))

        result = self._organize_results(final_data, pattern, primary_growth, action)

        # Post-process result to clean up dates and remove duplicates

        result = post_process_intelligent_adder_results(result)

        final_rows_after = len(result.get("new_rows", []))
        final_updated_rows_after = len(result.get("updated_rows", []))
        final_updated_cols_after = len(result.get("updated_columns", []))
        result.get("statistics", {}).get("average_confidence", 0.0)

        # Enhanced logging for updates
        summary_parts = []
        if final_rows_after > 0:
            summary_parts.append(f"{final_rows_after} new rows")
        if final_updated_rows_after > 0:
            summary_parts.append(f"{final_updated_rows_after} updated rows")
        if final_cols > 0:
            summary_parts.append(f"{final_cols} new columns")
        if final_updated_cols_after > 0:
            summary_parts.append(f"{final_updated_cols_after} updated columns")

        if not summary_parts:
            summary_parts.append("no changes")

        " + ".join(summary_parts)

        # Safety warning: Alert if action=update but we're returning new additions
        if action == "update" and (final_rows_after > 0 or final_cols > 0):
            self.logger.warning(
                f"⚠️ ACTION=UPDATE but returning {final_rows_after} new rows + {final_cols} new columns. Expected only updates."
            )

        return result

    # Legacy method for backward compatibility
    def add_rows(
        self, table: List[List[Any]], source_doc: str, table_type: Optional[str] = None
    ) -> Dict[str, Any]:
        """Legacy method - calls add_data with dimensions='rows'."""
        return self.add_data(table, source_doc, table_type, dimensions="rows")

    def _detect_table_pattern(
        self,
        table: List[List[Any]],
        dimensions: str = "both",
        action="add",
        table_type: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Stage 1: Analyze table to understand its structure and growth pattern for both dimensions.

        Args:
            table: 2D array representing the table
            table_type: Optional hint about table type
            dimensions: Which dimensions to analyze - 'rows', 'columns', or 'both'

        Returns:
            JSON with table pattern analysis
        """
        # Sample strategically for large tables
        sample = self._smart_sample(table)

        # Get column sample for column analysis
        col_sample = (
            self._smart_column_sample(table)
            if dimensions in ["columns", "both"]
            else None
        )

        dimension_instruction = {
            "rows": "how new rows should be added",
            "columns": "how new columns should be added",
            "both": "how new rows AND columns should be added",
        }[dimensions]

        # Create optimized prompt based on table size
        if len(table) > 100:
            # Simplified analysis for very large tables
            prompt = f"""
LARGE TABLE ANALYSIS ({sample.get("total_rows", len(table))} rows x {len(table[0]) if table else 0} columns)

HEADER ROW: {json.dumps(sample["first"][0] if sample["first"] else [], indent=2)}
SAMPLE ROWS: {json.dumps(sample.get("middle", sample["first"][1:3]), indent=2)}
Table type hint: {table_type or "time_series"}

Quick analysis for {dimension_instruction}:"""
        else:
            # Full analysis for smaller tables
            prompt = f"""
Analyze this table to understand {dimension_instruction}.

## USER ACTION REQUEST:
{action}

Available actions are:
- update - Replace existing chart data with new information
- add - Keep existing chart data and add new information alongside it
- add-and-update - Both add new data and update existing chart information

You must cater your response in accordance with the user action request

TABLE SAMPLE:
First rows: {json.dumps(sample["first"], indent=2)}
{f"Last rows: {json.dumps(sample['last'], indent=2)}" if sample.get("last") else ""}
{f"Columns: {json.dumps(col_sample['first_cols'], indent=2)}" if col_sample else ""}
Total dimensions: {sample.get("total_rows", len(table))} rows x {len(table[0]) if table else 0} columns
Dimensions to analyze: {dimensions}

Determine the table structure and growth patterns:
{{
    "table_type": "time_series|inventory|transaction_log|hierarchical|financial|cross_tab|other",
    "primary_growth_dimension": "rows|columns|both",
    "row_growth_pattern": {{
        "method": "append|insert_sorted|group_based",
        "key_column": 0,
        "sort_order": "chronological|alphabetical|numerical|custom"
    }},
    "column_growth_pattern": {{
        "method": "append|insert_sorted|category_based",
        "key_row": 0,
        "sort_order": "chronological|alphabetical|numerical|custom",
        "header_pattern": "date|category|metric|other"
    }},
    "row_structure": {{
        "required_columns": [0, 1, 2],
        "optional_columns": [3, 4],
        "calculated_columns": [5],
        "format_patterns": {{"0": "date", "1": "currency", "2": "percentage"}}
    }},
    "column_structure": {{
        "header_row": 0,
        "sub_headers": [],
        "data_start_row": 1,
        "column_types": ["identifier", "metric", "metric", "calculation"]
    }},
    "constraints": {{
        "unique_keys": [0],
        "group_boundaries": ["Total", "Subtotal"],
        "insertion_rules": ["Don't add between subtotal and total"],
        "column_groups": ["Q1-Q4 should stay together"]
    }},
    "time_frequency": "quarterly|monthly|yearly|none",
    "data_categories": ["category names if categorical data"],
    "expandable_dimensions": ["rows", "columns", "both"],
    "time_series_analysis": {{
        "is_time_series": true,
        "time_dimension": "columns|rows|none",
        "time_headers_in": "row_0|column_0|other",
        "time_pattern": "yearly|quarterly|monthly|other"
    }}
}}

ANALYSIS GUIDANCE:
- If table has years/dates as column headers (2016, 2017, 2018...), this is a time_series with time_dimension="columns"
- If table has metric names as row labels and years as columns, new years should be added as NEW COLUMNS
- If table has time periods as rows, new periods should be added as NEW ROWS
- For financial tables with years across columns, primary_growth_dimension should be "columns"
"""

        contents = [
            types.Content(role="user", parts=[types.Part.from_text(text=prompt)])
        ]

        # Optimize token usage based on table size
        max_tokens = 1024 if len(table) > 100 else 2048

        config = types.GenerateContentConfig(
            temperature=0,
            top_p=1,
            seed=123,
            max_output_tokens=max_tokens,
            safety_settings=self._get_safety_settings(),
            system_instruction=[
                SOURCE_POLICY,
                "You are a table structure analyst.",
                "For large tables, focus on header patterns and time-series detection.",
                "Return concise, valid JSON only.",
            ],
        )

        response = self._stream_generate_content(
            contents, config, "google/gemini-2.5-flash"
        )
        result = self._parse_json_response(response)

        # Add table size information to the pattern
        result["table_size"] = {
            "rows": len(table),
            "columns": len(table[0]) if table else 0,
            "is_large": len(table) > 100,
        }

        return result

    def _extract_candidates(
        self,
        source_doc: str,
        pattern: Dict[str, Any],
        dimensions: str = "both",
        table: List[List[Any]] = None,
        user_text: Optional[str] = None,
        action: str = "add",
    ) -> Dict[str, List[Dict[str, Any]]]:
        """
        Stage 2: Extract potential new rows and columns from source document.

        Args:
            source_doc: Source document text
            pattern: Table pattern from stage 1
            dimensions: Which dimensions to extract - 'rows', 'columns', or 'both'

        Returns:
            Dictionary with 'row_candidates' and/or 'column_candidates'
        """
        # Initialize result containers
        result = {"row_candidates": [], "column_candidates": []}

        # Split source into manageable chunks - smaller for large tables
        # Use pattern information to determine if it's a large table
        is_large_table = pattern.get("table_size", {}).get("is_large", False)
        chunk_size = 1000 if is_large_table else 2000
        chunks = self._chunk_source(source_doc, size=chunk_size)

        # Check extraction settings once before processing chunks
        time_series_analysis = pattern.get("time_series_analysis", {})
        primary_growth = pattern.get("primary_growth_dimension", "unknown")
        should_skip_rows = (
            time_series_analysis.get("is_time_series", False)
            and time_series_analysis.get("time_dimension") == "columns"
        ) or primary_growth == "columns"

        # Use parallel processing for large tables
        if is_large_table and len(chunks) > 1:
            # Process chunks in parallel
            from concurrent.futures import as_completed

            futures = []

            for i, chunk in enumerate(chunks):
                # Create futures for parallel processing
                if dimensions in ["rows", "both"] and not should_skip_rows:
                    future = self.executor.submit(
                        self._process_chunk_for_rows,
                        chunk,
                        pattern,
                        i,
                        table,
                        user_text,
                        action,
                    )
                    futures.append(("rows", future))

                if dimensions in ["columns", "both"]:
                    future = self.executor.submit(
                        self._process_chunk_for_columns,
                        chunk,
                        pattern,
                        i,
                        user_text,
                        action,
                    )
                    futures.append(("columns", future))

            # Collect results as they complete
            completed = 0
            len(futures)

            for future in as_completed([f[1] for f in futures], timeout=60):
                completed += 1

                # Find which type this future belongs to
                for extraction_type, orig_future in futures:
                    if orig_future == future:
                        try:
                            candidates = future.result()
                            if extraction_type == "rows":
                                result["row_candidates"].extend(candidates)
                            else:
                                result["column_candidates"].extend(candidates)
                        except Exception as e:
                            self.logger.error(
                                f"      ❌ Error in parallel {extraction_type} extraction: {e}"
                            )
                        break
        else:
            # Sequential processing for small tables or single chunks
            for chunk in chunks:
                # Extract row candidates if requested
                if dimensions in ["rows", "both"]:
                    if not should_skip_rows:
                        row_candidates = self._extract_row_candidates(
                            chunk, pattern, table, user_text, action
                        )
                        result["row_candidates"].extend(row_candidates)

                    else:
                        pass

                # Extract column candidates if requested
                if dimensions in ["columns", "both"]:
                    col_candidates = self._extract_column_candidates(
                        chunk, pattern, user_text, action
                    )
                    result["column_candidates"].extend(col_candidates)

        return result

    def _process_chunk_for_rows(
        self,
        chunk: str,
        pattern: Dict[str, Any],
        chunk_idx: int,
        table: List[List[Any]] = None,
        user_text: Optional[str] = None,
        action: str = "add",
    ) -> List[Dict[str, Any]]:
        """Wrapper for parallel row extraction with logging."""

        candidates = self._extract_row_candidates(
            chunk, pattern, table, user_text, action
        )

        return candidates

    def _process_chunk_for_columns(
        self,
        chunk: str,
        pattern: Dict[str, Any],
        chunk_idx: int,
        user_text: Optional[str] = None,
        action: str = "add",
    ) -> List[Dict[str, Any]]:
        """Wrapper for parallel column extraction with logging."""

        candidates = self._extract_column_candidates(chunk, pattern, user_text, action)

        return candidates

    def _extract_row_candidates(
        self,
        chunk: str,
        pattern: Dict[str, Any],
        table: List[List[Any]] = None,
        user_text: Optional[str] = None,
        action: str = "add",
    ) -> List[Dict[str, Any]]:
        """Extract row candidates from a chunk."""
        # Get existing row keys for duplicate detection
        existing_keys = set()
        key_column_idx = pattern.get("row_growth_pattern", {}).get("key_column", 0)
        if table and len(table) > 1:  # Skip header row
            for row in table[1:]:
                if len(row) > key_column_idx:
                    # Normalize date for comparison to catch different formats
                    normalized_key = self.post_processor.normalize_date_for_comparison(
                        str(row[key_column_idx])
                    )
                    existing_keys.add(normalized_key)

        existing_keys_text = (
            ", ".join(sorted(existing_keys)) if existing_keys else "None"
        )

        # Customize prompt based on action mode
        if action == "add":
            action_instruction = "Extract data from this source that could be added as NEW rows to the table."
            extraction_focus = "FOCUS ON NEW ROWS: Look for data that represents NEW entities, time periods, or categories not in existing table rows"
        elif action == "update":
            action_instruction = "Extract data from this source that could be used to UPDATE existing rows in the table."
            extraction_focus = "FOCUS ON UPDATES: Look for data that matches existing row keys but has different/updated values"
        elif action == "replace":
            action_instruction = "Extract ALL relevant data from this source for complete table replacement."
            extraction_focus = "FOCUS ON COMPLETE EXTRACTION: Extract ALL periods/entities from source, marking each as 'add' (new) or 'update' (exists in original)"
        else:  # add-and-update
            action_instruction = "Extract data from this source that could either be added as new rows OR used to update existing rows."
            extraction_focus = "FOCUS ON BOTH: Look for new entities to add AND updated values for existing entities"

        prompt = f"""
{action_instruction}

SOURCE CHUNK:
{chunk}

TABLE PATTERN:
Type: {pattern.get("table_type", "unknown")}
Key column: {pattern.get("row_growth_pattern", {}).get("key_column", 0)}
Required format: {json.dumps(pattern.get("row_structure", {}), indent=2)}
Time frequency: {pattern.get("time_frequency", "none")}
Data categories: {pattern.get("data_categories", [])}
Time series analysis: {json.dumps(pattern.get("time_series_analysis", {}), indent=2)}
Primary growth dimension: {pattern.get("primary_growth_dimension", "unknown")}
Action mode: {action}

EXISTING ROW KEYS (for reference):
{existing_keys_text}

Extract potential rows in this format:
{{
    "candidates": [
        {{
            "data": [<array containing ALL values from the source row in order>],
            "key_value": "unique identifier from key column",
            "source_reference": "line or section in source",
            "confidence": 0.95,
            "category": "data category if applicable",
            "time_period": "time period if time series",
            "operation_type": "add|update"
        }}
    ],
    "skipped": [
        {{
            "data": ["..."],
            "reason": "Already exists in table or doesn't match pattern"
        }}
    ]
}}

CRITICAL: The "data" array must contain EVERY value from the source row, preserving the exact order and count of columns

RULES:
1. {extraction_focus}
2. Only extract if ALL required columns have values
3. Match the format patterns exactly ({pattern.get("row_structure", {}).get("format_patterns", {})})
4. IMPORTANT: Extract the COMPLETE row - if source has N columns, "data" array must have N elements
5. For financial data: maintain statement type consistency
6. Set operation_type to "add" for new rows, "update" for existing rows to be updated

ACTION-SPECIFIC RULES:
- ADD mode: Skip any row where key exists in EXISTING ROW KEYS list above
- UPDATE mode: Only extract rows where key EXISTS in EXISTING ROW KEYS list above
- ADD-AND-UPDATE mode: Extract both new rows (not in existing keys) and updates (in existing keys)
- REPLACE mode: Extract ALL rows from source, mark as 'update' if key exists in EXISTING ROW KEYS, otherwise 'add'

FORMAT CONSISTENCY:
7. DO NOT extract rows if the source data shows the same row structure with additional columns - that should be column addition instead
8. IMPORTANT: If CSV shows existing row labels with additional column data, skip row extraction
9. CRITICAL: If table type is 'time_series' with time_dimension='columns', DO NOT extract any rows - this should be column addition
10. CRITICAL: If source contains same row labels as existing table but with more columns, extract NOTHING - this is column addition
11. For time series tables with years as columns: NEVER extract rows, only suggest column extraction
"""

        # Add user specifications if provided
        if user_text:
            prompt += f"""
User Specification: {user_text}

Make sure to take this into account, but it should not override the action provided.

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
                "You are a data extraction specialist.",
                "Extract only relevant data that matches the table pattern.",
                "Be conservative - when in doubt, skip the data.",
                "Return only valid JSON.",
            ],
        )

        response = self._stream_generate_content(contents, config)
        result = self._parse_json_response(response)
        candidates = result.get("candidates", [])
        result.get("skipped", [])

        # Post-process to validate data integrity
        validated_candidates = []
        for candidate in candidates:
            data = candidate.get("data", [])
            source_ref = candidate.get("source_reference", "")

            # Validate data matches source reference structure
            if source_ref and "," in source_ref:
                # Count columns in source reference
                source_parts = source_ref.split(",")
                if len(data) != len(source_parts):
                    self.logger.warning(
                        f"Data column mismatch: extracted {len(data)} columns but source has {len(source_parts)}: {data} vs {source_ref}"
                    )
                    # Try to fix by re-parsing the source reference
                    if len(source_parts) > len(data):
                        # Data is missing columns, use source parts directly
                        data = [part.strip() for part in source_parts]
                        candidate["data"] = data

            # Skip if data is incomplete or malformed
            # if len(data) < 3:  # Minimum expected columns
            #     self.logger.warning(f"Skipping candidate with insufficient columns: {data}")
            #     continue

            # Validate first column has a complete date for time series
            if pattern.get("table_type") in ["time_series", "chart_data"]:
                date_str = str(data[0]).strip()
                # Check for incomplete dates (just time without date)
                if (
                    date_str.startswith("00:00:00")
                    or date_str.count(":") == 2
                    and len(date_str) < 10
                ):
                    self.logger.warning(
                        f"Skipping candidate with incomplete date: {date_str} from {source_ref}"
                    )
                    continue

                # Ensure date has year component
                import re

                if not re.search(r"\d{4}", date_str):
                    self.logger.warning(
                        f"Skipping candidate with missing year in date: {date_str}"
                    )
                    continue

            validated_candidates.append(candidate)

        return validated_candidates

    def _extract_column_candidates(
        self,
        chunk: str,
        pattern: Dict[str, Any],
        user_text: Optional[str] = None,
        action: str = "add",
    ) -> List[Dict[str, Any]]:
        """Extract column candidates from a chunk with action-specific logic."""

        # Determine operation type and customize prompt accordingly
        if action == "add":
            # PRESERVE existing "add" behavior completely unchanged
            operation_instruction = "Extract data from this source that could be added as new COLUMNS to the table."
            extraction_focus = "FOCUS ON NEW COLUMNS: Look for data that represents NEW time periods, categories, or metrics not in the existing table"
            operation_type_field = '"operation_type": "add"'

        elif action == "update":
            # NEW: Update-specific logic for existing columns
            operation_instruction = "Extract data from this source that could be used to UPDATE existing columns in the table."
            extraction_focus = "FOCUS ON COLUMN UPDATES: Look for data that matches existing column headers but has different/updated values"
            operation_type_field = '"operation_type": "update"'

        elif action == "replace":
            # Replace mode: Extract ALL columns for complete replacement
            operation_instruction = "Extract ALL relevant columns from this source for complete table replacement."
            extraction_focus = "FOCUS ON COMPLETE EXTRACTION: Extract ALL columns from source, marking each as 'add' (new) or 'update' (exists in original)"
            operation_type_field = '"operation_type": "add|update"'

        else:  # add-and-update
            # NEW: Mixed mode for both operations
            operation_instruction = "Extract data from this source that could either be added as new columns OR used to update existing columns."
            extraction_focus = "FOCUS ON BOTH: Look for new time periods/metrics to add AND updated values for existing columns"
            operation_type_field = '"operation_type": "add|update"'

        # Get existing column headers for update/duplicate detection
        existing_headers = self._get_existing_column_headers_from_pattern(pattern)
        existing_headers_text = (
            ", ".join(existing_headers) if existing_headers else "None"
        )

        # Safety check: For update-only actions, warn if no existing headers detected
        if action == "update" and not existing_headers:
            self.logger.warning(
                "⚠️ ACTION=UPDATE but no existing column headers detected. May not find any columns to update."
            )

        prompt = f"""
{operation_instruction}

SOURCE CHUNK:
{chunk}

TABLE PATTERN:
Type: {pattern.get("table_type", "unknown")}
Column growth: {json.dumps(pattern.get("column_growth_pattern", {}), indent=2)}
Column structure: {json.dumps(pattern.get("column_structure", {}), indent=2)}
Time frequency: {pattern.get("time_frequency", "none")}
Data categories: {pattern.get("data_categories", [])}
Action mode: {action}

EXISTING COLUMN HEADERS (for reference):
{existing_headers_text}

Extract potential columns in this format:
{{
    "candidates": [
        {{
            "header": "Column Header (e.g., Q1 2025)",
            "data": ["row1_value", "row2_value", "row3_value", ...],
            "position_hint": "after_last|after_Q4_2024|before_totals",
            "source_reference": "line or section in source",
            "confidence": 0.95,
            "category": "time_period|metric|category",
            "metadata": {{"quarter": "Q1", "year": "2025"}},
            {operation_type_field}
        }}
    ],
    "skipped": [
        {{
            "header": "...",
            "reason": "Column already exists or doesn't fit pattern"
        }}
    ]
}}

RULES:
1. {extraction_focus}
2. Extract complete columns (header + all row values that correspond to existing table rows)
3. For CSV data: If source has more columns than the existing table, extract the ADDITIONAL columns only
4. Match the column header pattern from existing columns (e.g., years like 2016, 2017 - look for 2025)
5. Ensure data values match row patterns and correspond to existing row labels
6. For time series: maintain chronological order (new years come after existing years)
7. Set operation_type to "add" for new columns, "update" for existing columns to be updated

ACTION-SPECIFIC RULES:
- ADD mode: Skip any column where header already exists in the table
- UPDATE mode: Only extract columns where header EXISTS in the existing table
- ADD-AND-UPDATE mode: Extract both new columns (not in existing headers) and updates (in existing headers)
- REPLACE mode: Extract ALL columns from source, mark as 'update' if header exists in table, otherwise 'add'
"""

        # Add user specifications if provided
        if user_text:
            prompt += f"""

## User request:
{user_text}

Add or alter anything pertaining to the users request.
"""

        contents = [
            types.Content(role="user", parts=[types.Part.from_text(text=prompt)])
        ]

        config = types.GenerateContentConfig(
            temperature=0,
            top_p=1,
            seed=123,
            max_output_tokens=8192,
            safety_settings=self._get_safety_settings(),
            system_instruction=[
                SOURCE_POLICY,
                "You are a column data extraction specialist.",
                "CRITICAL: USER REQUESTS TAKE ABSOLUTE PRIORITY OVER ALL DEFAULT BEHAVIOR.",
                "USER SPECIFICATIONS ARE MANDATORY AND OVERRIDE ALL DEFAULT PROCESSING.",
                "Extract complete columns with headers and all data values.",
                "Match the existing column patterns and structure.",
                "Return only valid JSON.",
            ],
        )

        response = self._stream_generate_content(contents, config)
        result = self._parse_json_response(response)
        candidates = result.get("candidates", [])
        result.get("skipped", [])

        return candidates

    def _get_existing_column_headers(self, table: List[List[Any]]) -> List[str]:
        """Get existing column headers for update detection."""
        if not table or not table[0]:
            return []
        return [str(header).strip() for header in table[0]]

    def _get_existing_column_headers_from_pattern(
        self, pattern: Dict[str, Any]
    ) -> List[str]:
        """Extract existing column headers from pattern data."""
        # Try to get headers from column structure first
        column_structure = pattern.get("column_structure", {})
        if "headers" in column_structure:
            return [str(h).strip() for h in column_structure["headers"]]

        # Fallback: try to extract from table_size or other pattern info
        # For now, return empty list - the table will be passed separately in validation
        return []

    def _should_focus_on_updates(self, action: str, pattern: Dict[str, Any]) -> bool:
        """Determine if processing should focus on updates rather than additions."""
        if action == "update":
            return True
        elif action == "add":
            return False
        else:  # add-and-update or replace
            # For mixed mode, let both operations proceed
            return False

    def _detect_sliding_window(
        self, user_text: Optional[str], pattern: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        Detect if user wants a sliding window (e.g., "last 5 quarters").

        Args:
            user_text: User specifications
            pattern: Table pattern analysis

        Returns:
            Dictionary with window configuration:
            - enabled: Whether sliding window is requested
            - size: Number of periods to keep
            - type: 'latest' or 'earliest'
        """
        import re

        if not user_text:
            return {"enabled": False}

        user_text_lower = user_text.lower()

        # Patterns to detect sliding window requests
        patterns = [
            (r"last\s+(\d+)\s+(quarter|month|year|week|day)", "latest"),
            (r"most\s+recent\s+(\d+)\s+(quarter|month|year|week|day)", "latest"),
            (r"latest\s+(\d+)\s+(quarter|month|year|week|day)", "latest"),
            (r"first\s+(\d+)\s+(quarter|month|year|week|day)", "earliest"),
            (r"oldest\s+(\d+)\s+(quarter|month|year|week|day)", "earliest"),
        ]

        for pattern_str, window_type in patterns:
            match = re.search(pattern_str, user_text_lower)
            if match:
                size = int(match.group(1))
                period_type = match.group(2)
                return {
                    "enabled": True,
                    "size": size,
                    "type": window_type,
                    "period_type": period_type,
                    "original_text": user_text,
                }

        # Check for just numbers with context suggesting periods
        if re.search(r"\b(\d+)\s*(period|quarter|month|year)", user_text_lower):
            match = re.search(r"\b(\d+)\s*(period|quarter|month|year)", user_text_lower)
            return {
                "enabled": True,
                "size": int(match.group(1)),
                "type": "latest",  # Default to latest
                "period_type": match.group(2) if match.group(2) else "period",
                "original_text": user_text,
            }

        return {"enabled": False}

    def _apply_sliding_window_to_candidates(
        self,
        candidates: List[Dict[str, Any]],
        window_config: Dict[str, Any],
        pattern: Dict[str, Any],
    ) -> Tuple[List[Dict[str, Any]], List[str]]:
        """
        Apply sliding window to candidates for replace action.

        Args:
            candidates: List of all extracted candidates
            window_config: Window configuration from _detect_sliding_window
            pattern: Table pattern analysis

        Returns:
            Tuple of (filtered_candidates, removed_periods)
        """
        if not window_config.get("enabled", False) or not candidates:
            return candidates, []

        window_size = window_config.get("size", 5)
        window_type = window_config.get("type", "latest")

        # Sort candidates by time period (assuming first column is the key)
        # Use the existing date parsing logic
        sorted_candidates = sorted(
            candidates,
            key=lambda c: self._parse_date_key(
                c.get("key_value", c.get("data", [""])[0])
            ),
        )

        # Apply window
        if window_type == "latest":
            # Keep the most recent N periods
            filtered = (
                sorted_candidates[-window_size:]
                if len(sorted_candidates) > window_size
                else sorted_candidates
            )
            removed_keys = [
                c.get("key_value", c.get("data", [""])[0])
                for c in sorted_candidates[:-window_size]
            ]
        else:  # earliest
            # Keep the oldest N periods
            filtered = sorted_candidates[:window_size]
            removed_keys = [
                c.get("key_value", c.get("data", [""])[0])
                for c in sorted_candidates[window_size:]
            ]

        return filtered, removed_keys

    def _validate_and_position(
        self,
        candidates: Dict[str, List[Dict[str, Any]]],
        table: List[List[Any]],
        pattern: Dict[str, Any],
        dimensions: str = "both",
        user_text: Optional[str] = None,
        action: str = "add",
    ) -> Dict[str, List[Dict[str, Any]]]:
        """
        Stage 3: Validate candidates and determine where to insert them.

        Args:
            candidates: Dictionary with row and column candidates from stage 2
            table: Original table
            pattern: Table pattern from stage 1
            dimensions: Which dimensions to validate

        Returns:
            Dictionary with validated rows and columns with insertion positions
        """
        validated = {
            "rows": [],
            "columns": [],
            "updated_rows": [],
            "updated_columns": [],
            "removed_periods": [],
        }

        # For large tables, use fast path with minimal validation
        is_large_table = len(table) > 100

        # For replace action, apply sliding window if requested
        if action == "replace":
            window_config = self._detect_sliding_window(user_text, pattern)
            if window_config.get("enabled", False):
                # Apply to row candidates
                if dimensions in ["rows", "both"] and candidates.get("row_candidates"):
                    filtered_rows, removed_row_keys = (
                        self._apply_sliding_window_to_candidates(
                            candidates["row_candidates"], window_config, pattern
                        )
                    )
                    candidates["row_candidates"] = filtered_rows
                    validated["removed_periods"].extend(removed_row_keys)

                # Apply to column candidates
                if dimensions in ["columns", "both"] and candidates.get(
                    "column_candidates"
                ):
                    filtered_cols, removed_col_keys = (
                        self._apply_sliding_window_to_candidates(
                            candidates["column_candidates"], window_config, pattern
                        )
                    )
                    candidates["column_candidates"] = filtered_cols
                    # For columns, removed keys are headers
                    validated["removed_periods"].extend(removed_col_keys)

        if dimensions in ["rows", "both"] and candidates.get("row_candidates"):
            if is_large_table:
                # Fast path: basic validation only
                validated["rows"], validated["updated_rows"] = self._fast_validate_rows(
                    candidates["row_candidates"], table, pattern, action
                )

            else:
                validated["rows"], validated["updated_rows"] = (
                    self._validate_row_candidates(
                        candidates["row_candidates"], table, pattern, action
                    )
                )

        if dimensions in ["columns", "both"] and candidates.get("column_candidates"):
            if is_large_table:
                # Fast path: basic validation only
                validated["columns"], validated["updated_columns"] = (
                    self._fast_validate_columns(
                        candidates["column_candidates"], table, pattern, action
                    )
                )

            else:
                validated["columns"], validated["updated_columns"] = (
                    self._validate_column_candidates(
                        candidates["column_candidates"], table, pattern, action
                    )
                )

        return validated

    def _fast_validate_rows(
        self,
        row_candidates: List[Dict[str, Any]],
        table: List[List[Any]],
        pattern: Dict[str, Any],
        action: str = "add",
    ) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
        """Fast validation for large tables - basic checks only, no LLM calls."""
        validated_new = []
        validated_updates = []

        for candidate in row_candidates:
            data = candidate.get("data", [])
            key_value = candidate.get("key_value", "")
            confidence = candidate.get("confidence", 0.8)

            # Basic checks only
            if len(data) >= len(table[0]) if table else True:  # Has enough columns
                operation_type = candidate.get("operation_type", "add")

                if operation_type == "update":
                    validated_updates.append(
                        {
                            "data": data,
                            "key_value": key_value,
                            "update_position": {
                                "method": "update_by_key",
                                "key_column": 0,
                                "reason": "Fast validation - update by key",
                            },
                            "validations": {
                                "format_valid": True,
                                "key_exists": True,
                                "logical_fit": True,
                            },
                            "confidence": confidence,
                            "source_reference": candidate.get(
                                "source_reference", "Fast validation"
                            ),
                        }
                    )
                else:
                    validated_new.append(
                        {
                            "data": data,
                            "insert_position": {
                                "method": "append",
                                "index": len(table),
                                "reason": "Fast validation - append to end",
                            },
                            "validations": {
                                "format_valid": True,
                                "constraints_met": True,
                                "no_conflicts": True,
                                "logical_fit": True,
                            },
                            "confidence": confidence,
                            "source_reference": candidate.get(
                                "source_reference", "Fast validation"
                            ),
                        }
                    )

        return validated_new, validated_updates

    def _fast_validate_columns(
        self,
        col_candidates: List[Dict[str, Any]],
        table: List[List[Any]],
        pattern: Dict[str, Any],
        action: str = "add",
    ) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
        """Fast validation for large tables - basic checks only, no LLM calls."""
        validated_new = []
        validated_updates = []

        # Get existing headers for update detection
        existing_headers = self._get_existing_column_headers(table)
        existing_headers_set = set(h.lower().strip() for h in existing_headers)

        for candidate in col_candidates:
            header = candidate.get("header", "")
            data = candidate.get("data", [])
            confidence = candidate.get("confidence", 0.8)
            operation_type = candidate.get("operation_type", "add")

            # Basic checks only
            if header and len(data) >= len(table) - 1:  # Has header and enough data
                header_normalized = header.lower().strip()

                # Determine if this is an update based on existing headers and operation type
                if (
                    operation_type == "update"
                    or header_normalized in existing_headers_set
                ):
                    validated_updates.append(
                        {
                            "header": header,
                            "data": data,
                            "update_position": {
                                "method": "update_by_header",
                                "header_match": header,
                                "reason": "Fast validation - update by header match",
                            },
                            "validations": {
                                "header_exists": True,
                                "data_format_valid": True,
                                "logical_fit": True,
                            },
                            "confidence": confidence,
                            "source_reference": candidate.get(
                                "source_reference", "Fast validation"
                            ),
                        }
                    )
                else:
                    validated_new.append(
                        {
                            "header": header,
                            "data": data,
                            "insert_position": {
                                "method": "append",
                                "index": len(table[0]) if table else 0,
                                "reason": "Fast validation - append to end",
                            },
                            "validations": {
                                "header_pattern_valid": True,
                                "data_format_valid": True,
                                "no_duplicates": True,
                                "logical_fit": True,
                            },
                            "confidence": confidence,
                            "source_reference": candidate.get(
                                "source_reference", "Fast validation"
                            ),
                        }
                    )

        return validated_new, validated_updates

    def _validate_row_candidates(
        self,
        row_candidates: List[Dict[str, Any]],
        table: List[List[Any]],
        pattern: Dict[str, Any],
        action: str = "add",
    ) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
        """Validate row candidates."""
        if not row_candidates:
            return [], []

        validated_new = []
        validated_updates = []

        for batch in self._batch_candidates(row_candidates, size=10):
            # Find relevant table context
            context_rows = self._get_insertion_context(table, batch, pattern)

            prompt = f"""
Validate these candidate rows and determine insertion positions.

CANDIDATES:
{json.dumps(batch, indent=2)}

TABLE CONTEXT (relevant rows):
{json.dumps(context_rows, indent=2)}

EXISTING ROW KEYS (for reference):
{self._get_existing_row_keys(table, pattern)}

PATTERN RULES:
Growth method: {pattern.get("growth_pattern", {}).get("method", "append")}
Sort order: {pattern.get("growth_pattern", {}).get("sort_order", "none")}
Constraints: {json.dumps(pattern.get("constraints", {}), indent=2)}
Table type: {pattern.get("table_type", "unknown")}
Action mode: {action}

For each candidate, determine:
{{
    "validated_rows": [
        {{
            "data": ["value1", "value2", "value3"],
            "insert_position": {{
                "method": "append|insert_at|insert_after",
                "index": 45,
                "reason": "Chronological order after 2024-12"
            }},
            "validations": {{
                "format_valid": true,
                "constraints_met": true,
                "no_conflicts": true,
                "logical_fit": true
            }},
            "confidence": 0.9,
            "source_reference": "original source reference",
            "operation_type": "add"
        }}
    ],
    "updated_rows": [
        {{
            "data": ["updated_value1", "updated_value2", "updated_value3"],
            "key_value": "existing_key",
            "update_position": {{
                "method": "update_by_key",
                "key_column": 0,
                "reason": "Update existing row with matching key"
            }},
            "validations": {{
                "format_valid": true,
                "key_exists": true,
                "logical_fit": true
            }},
            "confidence": 0.9,
            "source_reference": "original source reference",
            "operation_type": "update"
        }}
    ],
    "rejected": [
        {{
            "data": ["..."],
            "reason": "Would break subtotal at row 44 or format mismatch"
        }}
    ]
}}

VALIDATION RULES:
1. Check format compatibility with existing data
2. Respect group boundaries (do not insert between subtotals and totals)
3. Maintain sort order if specified
4. For time series: insert in chronological order
5. For hierarchical: respect section boundaries

ACTION-SPECIFIC RULES:
- ADD mode: Place candidates with new keys (not in EXISTING ROW KEYS) in validated_rows
- UPDATE mode: Place candidates with existing keys (in EXISTING ROW KEYS) in updated_rows
- ADD-AND-UPDATE mode: Place new keys in validated_rows, existing keys in updated_rows

IMPORTANT: Sort candidates based on their operation_type field from extraction and action mode {action}
"""

            contents = [
                types.Content(role="user", parts=[types.Part.from_text(text=prompt)])
            ]

            config = types.GenerateContentConfig(
                temperature=0,
                top_p=1,
                seed=123,
                max_output_tokens=6144,
                safety_settings=self._get_safety_settings(),
                system_instruction=[
                    SOURCE_POLICY,
                    "You are a data validation specialist.",
                    "CRITICAL: USER REQUESTS TAKE ABSOLUTE PRIORITY OVER ALL DEFAULT BEHAVIOR.",
                    "USER SPECIFICATIONS ARE MANDATORY AND OVERRIDE ALL DEFAULT PROCESSING.",
                    "Ensure new rows maintain table integrity and consistency.",
                    "Be strict about validation - reject anything that could break the table.",
                    "Return only valid JSON.",
                ],
            )

            response = self._stream_generate_content(contents, config)
            batch_result = self._parse_json_response(response)

            len(batch_result.get("validated_rows", []))
            len(batch_result.get("updated_rows", []))
            len(batch_result.get("rejected", []))

            if batch_result.get("validated_rows"):
                validated_new.extend(batch_result["validated_rows"])
            if batch_result.get("updated_rows"):
                validated_updates.extend(batch_result["updated_rows"])

        return validated_new, validated_updates

    def _get_existing_row_keys(
        self, table: List[List[Any]], pattern: Dict[str, Any]
    ) -> str:
        """Get existing row keys for duplicate detection."""
        existing_keys = set()
        key_column_idx = pattern.get("row_growth_pattern", {}).get("key_column", 0)
        if table and len(table) > 1:  # Skip header row
            for row in table[1:]:
                if len(row) > key_column_idx:
                    # Normalize date for comparison to catch different formats
                    normalized_key = self.post_processor.normalize_date_for_comparison(
                        str(row[key_column_idx])
                    )
                    existing_keys.add(normalized_key)
        return ", ".join(sorted(existing_keys)) if existing_keys else "None"

    def _validate_column_candidates(
        self,
        col_candidates: List[Dict[str, Any]],
        table: List[List[Any]],
        pattern: Dict[str, Any],
        action: str = "add",
    ) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
        """Validate column candidates and separate new columns from updates."""
        if not col_candidates:
            return [], []

        validated_new = []
        validated_updates = []

        for batch in self._batch_candidates(col_candidates, size=5):
            # Get column context
            context_cols = self._get_column_context(table, batch, pattern)

            # Get existing column headers for validation
            existing_headers = self._get_existing_column_headers(table)
            existing_headers_text = (
                ", ".join(existing_headers) if existing_headers else "None"
            )

            prompt = f"""
Validate these candidate COLUMNS and determine insertion positions.

CANDIDATE COLUMNS:
{json.dumps(batch, indent=2)}

EXISTING COLUMN HEADERS:
{json.dumps([table[0]] if table else [], indent=2)}

EXISTING HEADERS (for reference):
{existing_headers_text}

COLUMN CONTEXT:
{json.dumps(context_cols, indent=2)}

PATTERN RULES:
Column growth: {json.dumps(pattern.get("column_growth_pattern", {}), indent=2)}
Column structure: {json.dumps(pattern.get("column_structure", {}), indent=2)}
Constraints: {json.dumps(pattern.get("constraints", {}), indent=2)}
Table type: {pattern.get("table_type", "unknown")}
Action mode: {action}

For each candidate column, determine:
{{
    "validated_columns": [
        {{
            "header": "Q1 2025",
            "data": ["value1", "value2", ...],
            "insert_position": {{
                "method": "append|insert_at|insert_after",
                "index": 4,
                "after_column": "Q4 2024",
                "reason": "Chronological order after Q4 2024"
            }},
            "validations": {{
                "header_pattern_valid": true,
                "data_format_valid": true,
                "no_duplicates": true,
                "logical_fit": true
            }},
            "confidence": 0.9,
            "source_reference": "original source reference",
            "operation_type": "add"
        }}
    ],
    "updated_columns": [
        {{
            "header": "Q2 2025",
            "data": ["updated_value1", "updated_value2", ...],
            "update_position": {{
                "method": "update_by_header",
                "header_match": "Q2 2025",
                "reason": "Update existing column with new values"
            }},
            "validations": {{
                "header_exists": true,
                "data_format_valid": true,
                "logical_fit": true
            }},
            "confidence": 0.9,
            "source_reference": "original source reference",
            "operation_type": "update"
        }}
    ],
    "rejected": [
        {{
            "header": "...",
            "reason": "Column already exists or doesn't match pattern"
        }}
    ]
}}

VALIDATION RULES:
1. Check header matches existing pattern
2. For new columns: Ensure no duplicate column headers
3. For updates: Ensure header EXISTS in existing columns
4. Validate data format consistency
5. Maintain chronological/logical order
6. Respect column groupings

ACTION-SPECIFIC RULES:
- ADD mode: Place candidates with new headers (not in EXISTING HEADERS) in validated_columns
- UPDATE mode: Place candidates with existing headers (in EXISTING HEADERS) in updated_columns
- ADD-AND-UPDATE mode: Place new headers in validated_columns, existing headers in updated_columns

IMPORTANT: Sort candidates based on their operation_type field from extraction and action mode {action}
"""

            contents = [
                types.Content(role="user", parts=[types.Part.from_text(text=prompt)])
            ]

            config = types.GenerateContentConfig(
                temperature=0,
                seed=123,
                top_p=1,
                max_output_tokens=6144,
                safety_settings=self._get_safety_settings(),
                system_instruction=[
                    SOURCE_POLICY,
                    "You are a column validation specialist.",
                    "CRITICAL: USER REQUESTS TAKE ABSOLUTE PRIORITY OVER ALL DEFAULT BEHAVIOR.",
                    "USER SPECIFICATIONS ARE MANDATORY AND OVERRIDE ALL DEFAULT PROCESSING.",
                    "Ensure new columns maintain table structure and consistency.",
                    "Validate both headers and data values.",
                    "Return only valid JSON.",
                ],
            )

            response = self._stream_generate_content(contents, config)
            batch_result = self._parse_json_response(response)

            len(batch_result.get("validated_columns", []))
            len(batch_result.get("updated_columns", []))
            len(batch_result.get("rejected", []))

            if batch_result.get("validated_columns"):
                validated_new.extend(batch_result["validated_columns"])
            if batch_result.get("updated_columns"):
                validated_updates.extend(batch_result["updated_columns"])

        return validated_new, validated_updates

    def _integrity_check(
        self,
        validated_data: Dict[str, List[Dict[str, Any]]],
        table: List[List[Any]],
        dimensions: str = "both",
    ) -> Dict[str, List[Dict[str, Any]]]:
        """
        Stage 4: Final check to ensure additions maintain table integrity.

        Args:
            validated_data: Dictionary with validated rows and columns from stage 3
            table: Original table
            dimensions: Which dimensions to check

        Returns:
            Dictionary with final approved rows and columns
        """
        final_data = {
            "rows": [],
            "columns": [],
            "updated_rows": [],
            "updated_columns": [],
            "removed_periods": validated_data.get("removed_periods", []),
        }

        # For large tables, skip intensive integrity checks
        is_large_table = len(table) > 100

        if dimensions in ["rows", "both"] and validated_data.get("rows"):
            if is_large_table:
                # Skip integrity check for performance
                final_data["rows"] = validated_data["rows"]

            else:
                final_data["rows"] = self._integrity_check_rows(
                    validated_data["rows"], table
                )

        # Handle updated rows separately
        if dimensions in ["rows", "both"] and validated_data.get("updated_rows"):
            if is_large_table:
                # Skip integrity check for performance
                final_data["updated_rows"] = validated_data["updated_rows"]

            else:
                final_data["updated_rows"] = validated_data[
                    "updated_rows"
                ]  # Updates are typically safe

        if dimensions in ["columns", "both"] and validated_data.get("columns"):
            if is_large_table:
                # Skip integrity check for performance
                final_data["columns"] = validated_data["columns"]

            else:
                final_data["columns"] = self._integrity_check_columns(
                    validated_data["columns"], table
                )

        # Handle updated columns separately
        if dimensions in ["columns", "both"] and validated_data.get("updated_columns"):
            if is_large_table:
                # Skip integrity check for performance
                final_data["updated_columns"] = validated_data["updated_columns"]

            else:
                final_data["updated_columns"] = validated_data[
                    "updated_columns"
                ]  # Updates are typically safe

        # Post-process: Sort rows based on detected sort order
        if final_data.get("rows"):
            final_data["rows"] = self._sort_rows_by_pattern(final_data["rows"], table)

        return final_data

    def _integrity_check_rows(
        self, validated_rows: List[Dict[str, Any]], table: List[List[Any]]
    ) -> List[Dict[str, Any]]:
        """Check integrity of row additions."""
        if not validated_rows:
            return []

        # Group by insertion area to check conflicts
        grouped = self._group_by_area(validated_rows)

        final_rows = []
        for area_key, area_data in grouped.items():
            area_start = area_data.get("start", 0)
            area_end = area_data.get("end", len(table))
            rows = area_data.get("rows", [])

            prompt = f"""
Final integrity check for adding rows to table area.

AREA: Rows {area_start} to {area_end}
EXISTING ROWS IN AREA:
{json.dumps(table[area_start : area_end + 1], indent=2)}

NEW ROWS TO ADD:
{json.dumps(rows, indent=2)}

Perform final validation:
1. Will formulas still work?
2. Will totals need recalculation?
3. Is the order logical?
4. Any conflicts with existing data?
5. Does the addition make business sense?

Return:
{{
    "approved_rows": [
        {{
            "data": ["..."],
            "insert_position": {{"method": "...", "index": 0}},
            "confidence": 0.9,
            "source_reference": "...",
            "warnings": ["Formula at row 50 may need updating"]
        }}
    ],
    "warnings": [
        {{
            "type": "formula_affected",
            "details": "Sum formula at row 50 will need updating",
            "severity": "medium"
        }}
    ],
    "requires_manual_review": false
}}
"""

            contents = [
                types.Content(role="user", parts=[types.Part.from_text(text=prompt)])
            ]

            config = types.GenerateContentConfig(
                temperature=0,
                seed=123,
                top_p=1,
                max_output_tokens=4096,
                safety_settings=self._get_safety_settings(),
                system_instruction=[
                    SOURCE_POLICY,
                    "You are a final integrity validator.",
                    "CRITICAL: USER REQUESTS TAKE ABSOLUTE PRIORITY OVER ALL DEFAULT BEHAVIOR.",
                    "USER SPECIFICATIONS ARE MANDATORY AND OVERRIDE ALL DEFAULT PROCESSING.",
                    "Ensure table additions maintain logical consistency.",
                    "Flag any potential issues for manual review.",
                    "Return only valid JSON.",
                ],
            )

            response = self._stream_generate_content(contents, config)
            result = self._parse_json_response(response)

            if result.get("approved_rows"):
                final_rows.extend(result["approved_rows"])

        return final_rows

    def _integrity_check_columns(
        self, validated_cols: List[Dict[str, Any]], table: List[List[Any]]
    ) -> List[Dict[str, Any]]:
        """Check integrity of column additions."""
        if not validated_cols:
            return []

        # Check all columns together for cross-column integrity
        prompt = f"""
Final integrity check for adding COLUMNS to table.

EXISTING TABLE STRUCTURE:
Headers: {json.dumps(table[0] if table else [], indent=2)}
Number of rows: {len(table)}
Sample data rows: {json.dumps(table[1:4] if len(table) > 1 else [], indent=2)}

NEW COLUMNS TO ADD:
{json.dumps(validated_cols, indent=2)}

Perform final validation:
1. Will formulas across columns still work?
2. Are column headers consistent with existing pattern?
3. Do the data values align with row structure?
4. Any conflicts between new columns?
5. Does the addition make business sense?

Return:
{{
    "approved_columns": [
        {{
            "header": "...",
            "data": [...],
            "insert_position": {{...}},
            "confidence": 0.9,
            "source_reference": "...",
            "warnings": ["Cross-column formula may need updating"]
        }}
    ],
    "warnings": [
        {{
            "type": "formula_affected",
            "details": "Total column formula will need updating",
            "severity": "medium"
        }}
    ],
    "requires_manual_review": false
}}
"""

        contents = [
            types.Content(role="user", parts=[types.Part.from_text(text=prompt)])
        ]

        config = types.GenerateContentConfig(
            temperature=0,
            seed=123,
            top_p=1,
            max_output_tokens=4096,
            safety_settings=self._get_safety_settings(),
            system_instruction=[
                SOURCE_POLICY,
                "You are a final column integrity validator.",
                "CRITICAL: USER REQUESTS TAKE ABSOLUTE PRIORITY OVER ALL DEFAULT BEHAVIOR.",
                "USER SPECIFICATIONS ARE MANDATORY AND OVERRIDE ALL DEFAULT PROCESSING.",
                "Ensure column additions maintain table consistency.",
                "Check cross-column relationships and formulas.",
                "Return only valid JSON.",
            ],
        )

        response = self._stream_generate_content(contents, config)
        result = self._parse_json_response(response)

        return result.get("approved_columns", [])

    def _smart_column_sample(
        self, table: List[List[Any]], max_cols: int = 10
    ) -> Dict[str, List]:
        """
        Get representative column sample (transposed view).

        Args:
            table: Full table data
            max_cols: Maximum columns to include in sample

        Returns:
            Dictionary with sampled columns
        """
        if not table or not table[0]:
            return {"first_cols": [], "last_cols": []}

        num_cols = len(table[0])
        if num_cols <= max_cols:
            # Transpose entire table
            transposed = [[row[i] for row in table] for i in range(num_cols)]
            return {"first_cols": transposed, "last_cols": []}

        # Sample first and last columns
        first_cols = []
        last_cols = []

        # First 5 columns
        for i in range(min(5, num_cols)):
            col_data = [
                row[i] if i < len(row) else None for row in table[:10]
            ]  # First 10 rows
            first_cols.append(
                {
                    "col_index": i,
                    "header": table[0][i] if table else None,
                    "sample": col_data,
                }
            )

        # Last 5 columns
        for i in range(max(0, num_cols - 5), num_cols):
            col_data = [
                row[i] if i < len(row) else None for row in table[:10]
            ]  # First 10 rows
            last_cols.append(
                {
                    "col_index": i,
                    "header": table[0][i] if table else None,
                    "sample": col_data,
                }
            )

        return {"first_cols": first_cols, "last_cols": last_cols}

    def _smart_sample(
        self, table: List[List[Any]], max_rows: int = 20
    ) -> Dict[str, List]:
        """
        Get representative sample without overwhelming context. Optimized for large tables.
        Normalizes dates in the sample to prevent LLM confusion.

        Args:
            table: Full table data
            max_rows: Maximum rows to include in sample (reduced from 50 to 20)

        Returns:
            Dictionary with sampled data
        """
        if len(table) <= max_rows:
            sample_data = {"first": table, "last": [], "total_rows": len(table)}
        elif len(table) > 100:
            # For very large tables (>100 rows), use aggressive sampling
            sample_data = {
                "first": table[:5],  # Just first 5 rows
                "last": table[-5:],  # Just last 5 rows
                "middle": table[
                    len(table) // 2 - 2 : len(table) // 2 + 3
                ],  # 5 middle rows
                "total_rows": len(table),
                "sample_note": f"Sampled from {len(table)} total rows for performance",
            }
        else:
            sample_data = {
                "first": table[:10],
                "last": table[-10:],
                "total_rows": len(table),
            }

        # Normalize dates in all sample sections to prevent LLM confusion
        normalized_sample = {}
        for key, value in sample_data.items():
            if isinstance(value, list) and value and isinstance(value[0], list):
                # This is a table section - normalize dates in first column (key column)
                normalized_section = []
                for row_idx, row in enumerate(value):
                    if row_idx == 0:  # Header row
                        normalized_section.append(row)
                    else:
                        # Data row - normalize first column if it looks like a date
                        normalized_row = row.copy()
                        if len(normalized_row) > 0:
                            original_value = str(normalized_row[0])
                            normalized_value = (
                                self.post_processor.normalize_date_format(
                                    original_value
                                )
                            )
                            if normalized_value != original_value:
                                normalized_row[0] = normalized_value
                        normalized_section.append(normalized_row)
                normalized_sample[key] = normalized_section
            else:
                normalized_sample[key] = value

        return normalized_sample

    def _is_boundary(self, row: List[Any]) -> bool:
        """Check if row represents a section boundary."""
        if not row:
            return True

        row_text = " ".join(str(cell).lower() for cell in row)
        boundary_keywords = ["total", "subtotal", "sum", "summary", "---", "==="]

        return any(keyword in row_text for keyword in boundary_keywords)

    def _chunk_source(self, source_doc: str, size: int = 2000) -> List[str]:
        """Split source document into chunks respecting line boundaries."""
        chunks = []
        lines = source_doc.split("\n")
        current_chunk = []
        current_size = 0

        for line in lines:
            line_size = len(line) + 1  # +1 for newline

            # If adding this line would exceed chunk size and we have content
            if current_size + line_size > size and current_chunk:
                # Join current chunk and add to chunks
                chunks.append("\n".join(current_chunk))
                current_chunk = [line]
                current_size = line_size
            else:
                # Add line to current chunk
                current_chunk.append(line)
                current_size += line_size

        # Add final chunk if any content remains
        if current_chunk:
            chunks.append("\n".join(current_chunk))

        return chunks

    def _batch_candidates(
        self, candidates: List[Dict[str, Any]], size: int = 10
    ) -> List[List[Dict[str, Any]]]:
        """Split candidates into batches for processing."""
        batches = []
        for i in range(0, len(candidates), size):
            batches.append(candidates[i : i + size])
        return batches

    def _get_insertion_context(
        self,
        table: List[List[Any]],
        batch: List[Dict[str, Any]],
        pattern: Dict[str, Any],
    ) -> List[List[Any]]:
        """Get relevant table rows for insertion context."""
        # For now, return a representative sample
        # In a full implementation, this would find the most relevant rows
        # based on the candidates' key values and the pattern
        context_size = min(20, len(table))
        if len(table) <= context_size:
            context_table = table
        else:
            # Return first few, last few, and some middle rows
            context_table = (
                table[:5]
                + table[-5:]
                + table[len(table) // 2 - 5 : len(table) // 2 + 5]
            )

        # Normalize dates in the context table to prevent LLM from creating duplicates
        # with different date formats
        key_column_idx = pattern.get("row_growth_pattern", {}).get("key_column", 0)
        normalized_context = []

        for row_idx, row in enumerate(context_table):
            if row_idx == 0:  # Header row - keep as-is
                normalized_context.append(row)
            else:
                # Data row - normalize the key column date if it exists
                normalized_row = row.copy()
                if len(normalized_row) > key_column_idx:
                    original_value = str(normalized_row[key_column_idx])
                    normalized_value = self.post_processor.normalize_date_format(
                        original_value
                    )
                    if normalized_value != original_value:
                        normalized_row[key_column_idx] = normalized_value

                normalized_context.append(normalized_row)

        return normalized_context

    def _get_column_context(
        self,
        table: List[List[Any]],
        batch: List[Dict[str, Any]],
        pattern: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Get relevant column context for insertion."""
        if not table or not table[0]:
            return {"headers": [], "last_columns": []}

        # Get last few column headers and sample data
        num_cols = len(table[0])
        last_col_start = max(0, num_cols - 5)

        context = {"headers": table[0] if table else [], "last_columns": []}

        # Get last 5 columns with sample data
        for i in range(last_col_start, num_cols):
            col_sample = {
                "index": i,
                "header": table[0][i] if i < len(table[0]) else None,
                "sample_data": [
                    row[i] if i < len(row) else None for row in table[1:6]
                ],  # First 5 data rows
            }
            context["last_columns"].append(col_sample)

        return context

    def _group_by_area(
        self, validated_rows: List[Dict[str, Any]]
    ) -> Dict[str, Dict[str, Any]]:
        """Group validated rows by insertion area."""
        # Simple grouping - in practice this would be more sophisticated
        areas = {}

        for row in validated_rows:
            insert_pos = row.get("insert_position", {})
            index = insert_pos.get("index", 0)

            # Group nearby indices together
            area_key = f"area_{index // 10}"  # Group by tens
            if area_key not in areas:
                areas[area_key] = {"start": index, "end": index, "rows": []}

            areas[area_key]["rows"].append(row)
            areas[area_key]["start"] = min(areas[area_key]["start"], index)
            areas[area_key]["end"] = max(areas[area_key]["end"], index)

        return areas

    def _organize_results(
        self,
        final_data: Dict[str, List[Dict[str, Any]]],
        pattern: Dict[str, Any],
        dimensions: str = "both",
        action: str = "add",
    ) -> Dict[str, Any]:
        """
        Organize results into final format.

        Args:
            final_data: Dictionary with approved rows and columns from stage 4
            pattern: Table pattern analysis
            dimensions: Which dimensions were processed

        Returns:
            Final results dictionary
        """
        final_rows = final_data.get("rows", [])
        final_updated_rows = final_data.get("updated_rows", [])
        final_cols = final_data.get("columns", [])
        final_updated_cols = final_data.get("updated_columns", [])
        removed_periods = final_data.get("removed_periods", [])

        # Separate rows by insertion method
        append_rows = []
        insert_rows = []

        for row in final_rows:
            insert_pos = row.get("insert_position", {})
            if insert_pos.get("method") == "append":
                append_rows.append(
                    {
                        "data": row.get("data", []),
                        "confidence": row.get("confidence", 0.0),
                        "source_reference": row.get("source_reference", ""),
                        "warnings": row.get("warnings", []),
                    }
                )
            else:
                insert_rows.append(
                    {
                        "data": row.get("data", []),
                        "position": insert_pos.get("index", 0),
                        "method": insert_pos.get("method", "insert_at"),
                        "confidence": row.get("confidence", 0.0),
                        "source_reference": row.get("source_reference", ""),
                        "warnings": row.get("warnings", []),
                    }
                )

        # Separate columns by insertion method
        append_columns = []
        insert_columns = []

        for col in final_cols:
            insert_pos = col.get("insert_position", {})
            if insert_pos.get("method") == "append":
                append_columns.append(
                    {
                        "header": col.get("header", ""),
                        "data": col.get("data", []),
                        "confidence": col.get("confidence", 0.0),
                        "source_reference": col.get("source_reference", ""),
                        "warnings": col.get("warnings", []),
                    }
                )
            else:
                insert_columns.append(
                    {
                        "header": col.get("header", ""),
                        "data": col.get("data", []),
                        "position": insert_pos.get("index", 0),
                        "method": insert_pos.get("method", "insert_at"),
                        "after_column": insert_pos.get("after_column", ""),
                        "confidence": col.get("confidence", 0.0),
                        "source_reference": col.get("source_reference", ""),
                        "warnings": col.get("warnings", []),
                    }
                )

        all_confidences = []
        all_confidences.extend([row.get("confidence", 0.0) for row in final_rows])
        all_confidences.extend(
            [row.get("confidence", 0.0) for row in final_updated_rows]
        )
        all_confidences.extend([col.get("confidence", 0.0) for col in final_cols])
        all_confidences.extend(
            [col.get("confidence", 0.0) for col in final_updated_cols]
        )

        return {
            "new_rows": final_rows,
            "updated_rows": final_updated_rows,
            "new_columns": final_cols,
            "updated_columns": final_updated_cols,
            "append_rows": append_rows,
            "insert_rows": insert_rows,
            "append_columns": append_columns,
            "insert_columns": insert_columns,
            "confidence_scores": all_confidences,
            "validation_report": {
                "total_candidates_processed": len(final_rows)
                + len(final_updated_rows)
                + len(final_cols)
                + len(final_updated_cols),
                "total_approved": len(final_rows)
                + len(final_updated_rows)
                + len(final_cols)
                + len(final_updated_cols),
                "rows_approved": len(final_rows),
                "rows_updated": len(final_updated_rows),
                "columns_approved": len(final_cols),
                "columns_updated": len(final_updated_cols),
                "table_type_detected": pattern.get("table_type", "unknown"),
                "growth_pattern": pattern.get("row_growth_pattern", {}),
                "column_growth_pattern": pattern.get("column_growth_pattern", {}),
                "removed_periods": removed_periods,
                "replacement_action": action == "replace",
                "warnings": [],
                "recommendations": self._generate_recommendations(
                    final_rows,
                    final_cols,
                    final_updated_rows,
                    final_updated_cols,
                    append_rows,
                    insert_rows,
                    append_columns,
                    insert_columns,
                    action,
                    removed_periods,
                ),
            },
            "statistics": {
                "rows_added": len(final_rows),
                "rows_updated": len(final_updated_rows),
                "columns_added": len(final_cols),
                "columns_updated": len(final_updated_cols),
                "append_row_count": len(append_rows),
                "insert_row_count": len(insert_rows),
                "append_column_count": len(append_columns),
                "insert_column_count": len(insert_columns),
                "average_confidence": sum(all_confidences) / len(all_confidences)
                if all_confidences
                else 0,
            },
        }

    def _generate_recommendations(
        self,
        final_rows,
        final_cols,
        final_updated_rows,
        final_updated_cols,
        append_rows,
        insert_rows,
        append_columns,
        insert_columns,
        action="add",
        removed_periods=None,
    ):
        """Generate recommendations based on what was added and updated."""
        recommendations = []

        # Handle replace action specifically
        if action == "replace":
            if removed_periods:
                recommendations.append(
                    f"Replaced data with sliding window: removed {len(removed_periods)} old periods"
                )
                recommendations.append(f"Periods removed: {', '.join(removed_periods)}")

            if final_rows:
                recommendations.append(
                    f"Added {len(final_rows)} new time periods to table"
                )
            if final_updated_rows:
                recommendations.append(
                    f"Updated {len(final_updated_rows)} existing time periods with latest values"
                )
            if final_cols:
                recommendations.append(
                    f"Added {len(final_cols)} new time periods as columns"
                )
            if final_updated_cols:
                recommendations.append(
                    f"Updated {len(final_updated_cols)} existing time periods in columns"
                )

            if (
                not final_rows
                and not final_cols
                and not final_updated_rows
                and not final_updated_cols
            ):
                recommendations.append(
                    "No changes made - data already up to date within sliding window"
                )
        else:
            # Original logic for add/update actions
            if final_rows:
                if append_rows:
                    recommendations.append(
                        f"Added {len(append_rows)} rows to end of table"
                    )
                if insert_rows:
                    recommendations.append(
                        f"Inserted {len(insert_rows)} rows at specific positions"
                    )

            if final_updated_rows:
                recommendations.append(
                    f"Updated {len(final_updated_rows)} existing rows with new values"
                )

            if final_cols:
                if append_columns:
                    recommendations.append(
                        f"Added {len(append_columns)} columns to end of table"
                    )
                if insert_columns:
                    recommendations.append(
                        f"Inserted {len(insert_columns)} columns at specific positions"
                    )

            if final_updated_cols:
                recommendations.append(
                    f"Updated {len(final_updated_cols)} existing columns with new values"
                )

            if (
                not final_rows
                and not final_cols
                and not final_updated_rows
                and not final_updated_cols
            ):
                recommendations.append("No new rows or columns were added or updated")

        return recommendations

    def _stream_generate_content(
        self,
        contents: List[types.Content],
        config: types.GenerateContentConfig,
        model="google/gemini-2.5-flash",
    ) -> str:
        """
        Generate content using streaming API with OpenRouter fallback to Gemini.
        """
        # Try OpenRouter first if available
        llm = self._get_openrouter_llm()
        if llm:
            try:
                # Convert Gemini-style content to OpenRouter format
                messages = self._convert_gemini_content_to_openrouter(contents)

                # Convert Gemini config to OpenRouter format
                openrouter_config = self._convert_gemini_config_to_openrouter(config)

                # Generate response using OpenRouter
                response_text = ""
                for chunk in llm.generate_stream(messages, openrouter_config, model):
                    response_text += chunk

                return response_text

            except Exception as e:
                self.logger.warning(
                    f"OpenRouter generation failed: {e}, falling back to Gemini"
                )

        # Fallback to Gemini if OpenRouter not available or failed
        response = ""
        try:
            for chunk in self.client.models.generate_content_stream(
                model=self.model_name,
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

    def _convert_gemini_content_to_openrouter(self, contents: List[types.Content]):
        """Convert Gemini content format to OpenRouter message format."""
        from .llm_providers import LLMMessage

        messages = []
        for content in contents:
            if hasattr(content, "role") and hasattr(content, "parts"):
                role = content.role if content.role != "model" else "assistant"

                text_parts = []
                for part in content.parts:
                    if hasattr(part, "text"):
                        text_parts.append(part.text)
                    elif isinstance(part, str):
                        text_parts.append(part)

                if text_parts:
                    messages.append(
                        LLMMessage(role=role, content="\n".join(text_parts))
                    )

        return messages

    def _convert_gemini_config_to_openrouter(self, config: types.GenerateContentConfig):
        """Convert Gemini config to OpenRouter config format."""
        from .llm_providers import LLMConfig

        openrouter_config = LLMConfig()

        if hasattr(config, "temperature"):
            openrouter_config.temperature = config.temperature
        if hasattr(config, "max_output_tokens"):
            openrouter_config.max_tokens = config.max_output_tokens
        if hasattr(config, "top_p"):
            openrouter_config.top_p = config.top_p
        if hasattr(config, "seed"):
            openrouter_config.seed = config.seed

        # Extract system instruction
        if hasattr(config, "system_instruction"):
            if isinstance(config.system_instruction, list):
                openrouter_config.system_prompt = "\n".join(config.system_instruction)
            else:
                openrouter_config.system_prompt = str(config.system_instruction)

        return openrouter_config

    def _parse_json_response(self, response: str) -> Dict[str, Any]:
        """Parse JSON response from LLM."""
        # Strip markdown if present
        response = response.strip()
        if response.startswith("```json"):
            response = response[7:]
        if response.startswith("```"):
            response = response[3:]
        if response.endswith("```"):
            response = response[:-3]
        response = response.strip()

        try:
            return json.loads(response)
        except json.JSONDecodeError:
            self.logger.error(f"Failed to parse JSON: {response[:500]}")
            # Return a safe default
            return {}

    def _sort_rows_by_pattern(
        self, rows: List[Dict[str, Any]], table: List[List[Any]]
    ) -> List[Dict[str, Any]]:
        """Sort rows based on detected table patterns and sort order."""
        if not rows or len(rows) <= 1:
            return rows

        # Detect sort pattern from existing table data
        sort_info = self._detect_sort_pattern(table)
        sort_type = sort_info.get("type", "none")
        sort_column = sort_info.get("column", 0)
        ascending = sort_info.get("ascending", True)

        if sort_type == "none":
            return rows

        try:
            if sort_type == "chronological":
                # Sort by date/time values using post-processor's date parsing
                sorted_rows = sorted(
                    rows,
                    key=lambda r: self.post_processor._parse_date_for_sorting(
                        r.get("data", [])[sort_column]
                        if len(r.get("data", [])) > sort_column
                        else ""
                    ),
                    reverse=not ascending,
                )
            elif sort_type == "numerical":
                # Sort by numeric values
                sorted_rows = sorted(
                    rows,
                    key=lambda r: self._parse_numeric_key(
                        r.get("data", [])[sort_column]
                        if len(r.get("data", [])) > sort_column
                        else ""
                    ),
                    reverse=not ascending,
                )
            elif sort_type == "alphabetical":
                # Sort alphabetically
                sorted_rows = sorted(
                    rows,
                    key=lambda r: str(
                        r.get("data", [])[sort_column]
                        if len(r.get("data", [])) > sort_column
                        else ""
                    ).lower(),
                    reverse=not ascending,
                )
            else:
                # Default to original order
                sorted_rows = rows

            return sorted_rows

        except Exception as e:
            self.logger.warning(
                f"      ⚠️ Error sorting rows: {e}, maintaining original order"
            )
            return rows

    def _detect_sort_pattern(self, table: List[List[Any]]) -> Dict[str, Any]:
        """Detect the sorting pattern from existing table data."""
        if not table or len(table) < 3:  # Need at least header + 2 data rows
            return {"type": "none"}

        # Check first column (typically the key column)
        first_col_data = [
            str(row[0]).strip() for row in table[1:] if row
        ]  # Skip header

        # Check if it's chronological (dates)
        if self._is_chronological_sequence(first_col_data):
            return {
                "type": "chronological",
                "column": 0,
                "ascending": self._is_ascending_dates(first_col_data),
            }

        # Check if it's numerical
        if self._is_numerical_sequence(first_col_data):
            return {
                "type": "numerical",
                "column": 0,
                "ascending": self._is_ascending_numbers(first_col_data),
            }

        # Check if it's alphabetical
        if self._is_alphabetical_sequence(first_col_data):
            return {
                "type": "alphabetical",
                "column": 0,
                "ascending": self._is_ascending_alphabetical(first_col_data),
            }

        return {"type": "none"}

    def _is_chronological_sequence(self, data: List[str]) -> bool:
        """Check if data represents chronological sequence."""
        import re

        date_patterns = [
            r"\d{4}-\d{2}-\d{2}",  # YYYY-MM-DD
            r"\d{2}/\d{2}/\d{4}",  # MM/DD/YYYY
            r"\d{4}-\d{2}",  # YYYY-MM
            r"Q[1-4]\s+\d{4}",  # Q1 2024
            r"\d{4}",  # YYYY
        ]

        date_count = 0
        for item in data[:5]:  # Check first 5 items
            for pattern in date_patterns:
                if re.search(pattern, item):
                    date_count += 1
                    break

        return date_count >= len(data[:5]) * 0.6  # 60% threshold

    def _is_numerical_sequence(self, data: List[str]) -> bool:
        """Check if data represents numerical sequence."""
        numeric_count = 0
        for item in data[:5]:
            try:
                float(item.replace(",", "").replace("$", "").replace("%", ""))
                numeric_count += 1
            except ValueError:
                continue

        return numeric_count >= len(data[:5]) * 0.6

    def _is_alphabetical_sequence(self, data: List[str]) -> bool:
        """Check if data is in alphabetical order."""
        if len(data) < 2:
            return False

        # Simple check: if more than half of adjacent pairs are in order
        ordered_pairs = 0
        total_pairs = len(data) - 1

        for i in range(total_pairs):
            if data[i].lower() <= data[i + 1].lower():
                ordered_pairs += 1

        return ordered_pairs >= total_pairs * 0.7  # 70% threshold

    def _is_ascending_dates(self, data: List[str]) -> bool:
        """Check if dates are in ascending order."""
        try:
            parsed_dates = [self._parse_date_key(item) for item in data[:3]]
            return (
                parsed_dates[0] <= parsed_dates[-1] if len(parsed_dates) >= 2 else True
            )
        except:
            return True

    def _is_ascending_numbers(self, data: List[str]) -> bool:
        """Check if numbers are in ascending order."""
        try:
            numbers = [self._parse_numeric_key(item) for item in data[:3]]
            return numbers[0] <= numbers[-1] if len(numbers) >= 2 else True
        except:
            return True

    def _is_ascending_alphabetical(self, data: List[str]) -> bool:
        """Check if text is in ascending alphabetical order."""
        if len(data) < 2:
            return True
        return data[0].lower() <= data[-1].lower()

    def _parse_date_key(self, date_str: str) -> float:
        """Parse date string to comparable numeric value."""
        import re
        from datetime import datetime

        date_str = str(date_str).strip()

        # YYYY-MM-DD
        if re.match(r"\d{4}-\d{2}-\d{2}", date_str):
            return datetime.strptime(date_str[:10], "%Y-%m-%d").timestamp()

        # MM/DD/YYYY
        if re.match(r"\d{2}/\d{2}/\d{4}", date_str):
            return datetime.strptime(date_str, "%m/%d/%Y").timestamp()

        # YYYY-MM
        if re.match(r"\d{4}-\d{2}", date_str):
            return datetime.strptime(date_str + "-01", "%Y-%m-%d").timestamp()

        # YYYY
        if re.match(r"^\d{4}$", date_str):
            return float(date_str)

        # Q1 2024 style
        quarter_match = re.search(r"Q([1-4])\s+(\d{4})", date_str)
        if quarter_match:
            quarter = int(quarter_match.group(1))
            year = int(quarter_match.group(2))
            return year + (quarter - 1) * 0.25

        # Default: try to extract year
        year_match = re.search(r"\d{4}", date_str)
        if year_match:
            return float(year_match.group())

        return 0.0

    def _parse_numeric_key(self, num_str: str) -> float:
        """Parse numeric string to comparable value."""
        try:
            cleaned = (
                str(num_str).replace(",", "").replace("$", "").replace("%", "").strip()
            )
            return float(cleaned)
        except ValueError:
            return 0.0


# Integration functions for use with existing chart processing
def process_chart_row_addition(
    chart_data: Dict[str, Any],
    file_contents: Optional[str] = None,
    user_text: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Process chart data to add new rows/series using the intelligent row adder.

    Args:
        chart_data: Chart shape data with series and content
        file_contents: Optional file contents for reference
        user_text: Optional user specification

    Returns:
        Updated chart data with new rows/series
    """
    from .llm_service import LLMService

    llm_service = LLMService()
    adder = IntelligentDataAdder(llm_service.client)

    # Extract chart content as 2D array
    content_rows = chart_data.get("contentRows", chart_data.get("content", []))
    if not content_rows or not file_contents:
        return chart_data  # No changes if no content or source

    # Convert chart content to 2D array format
    table_2d = []
    if isinstance(content_rows[0], dict) and "cells" in content_rows[0]:
        # Complex format with cells
        for row in content_rows:
            cells = row.get("cells", [])
            row_values = [cell.get("value", "") for cell in cells]
            table_2d.append(row_values)
    elif isinstance(content_rows[0], list):
        # Already 2D array
        table_2d = content_rows
    else:
        # Single column format
        table_2d = [[str(row)] for row in content_rows]

    # Run the intelligent row adder
    result = adder.add_rows(
        table=table_2d,
        source_doc=file_contents,
        table_type="chart_data",  # Hint that this is chart data
    )

    # Apply new rows to chart data
    updated_data = chart_data.copy()

    # Add new rows to content
    new_rows = result.get("new_rows", [])
    if new_rows:
        # Convert new rows back to contentRows format
        for new_row_data in new_rows:
            row_values = new_row_data.get("data", [])
            if isinstance(content_rows[0], dict) and "cells" in content_rows[0]:
                # Complex format
                new_row = {
                    "rowIndex": len(content_rows),
                    "cells": [
                        {"columnIndex": i, "value": str(val)}
                        for i, val in enumerate(row_values)
                    ],
                }
                content_rows.append(new_row)
            else:
                # Simple format
                content_rows.append(row_values)

        updated_data["contentRows"] = content_rows
        updated_data["content"] = content_rows

    # Update series data if present
    if "series" in chart_data and new_rows:
        series_data = chart_data.get("series", [])
        for series in series_data:
            # Add new data points to each series
            # This is a simplified approach - in practice you'd match series to new data
            for new_row_data in new_rows:
                if len(new_row_data.get("data", [])) > 1:
                    # Assume second column is the value for this series
                    series.get("values", []).append(new_row_data["data"][1])

        updated_data["series"] = series_data

    return updated_data
