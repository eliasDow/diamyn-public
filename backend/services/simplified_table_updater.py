"""
Simplified Table Updater Service - Two-prompt approach for table and chart updates.
Uses a dead simple approach: one prompt to select data, one prompt to apply updates.
Uses OpenRouter with Gemini Flash 2.5 for LLM calls.
"""

import json
import logging
import re
from typing import Any, Dict, List, Optional, Union

from google.genai import types

from .model_output import parse_json_object
from .tag_processing.tables import content_rows_to_table


class NoUpdatesFoundError(Exception):
    """Raised when no relevant updates are found for table processing."""

    def __init__(self, message: str, details: Optional[Dict[str, Any]] = None):
        super().__init__(message)
        self.message = message
        self.details = details or {}


from .event_types import (
    EventStage,
    SSEEvent,
    ToolCallManager,
    create_cell_comparison_tool_id,
    create_llm_generation_tool_id,
    create_table_analysis_tool_id,
)
from .tool_definitions import (
    create_tool_event_data,
    get_ai_content_generation_tool,
    get_ai_table_analysis_tool,
    get_cell_comparison_tool,
    get_data_extraction_tool,
)


class SimplifiedTableUpdater:
    """
    Simplified table updater using a two-prompt approach.
    Works with both tables and charts using the same logic.
    Uses OpenRouter with Gemini Flash 2.5.
    """

    def __init__(
        self,
        llm_client=None,
        progress_callback: Optional[callable] = None,
        user_id: Optional[str] = None,
    ):
        """
        Initialize with OpenRouter LLM client.

        Args:
            llm_client: Unused (for compatibility) - uses OpenRouter instead
            progress_callback: Optional callback for progress updates
            user_id: Optional user ID for usage tracking
        """
        self.logger = logging.getLogger(__name__)
        self.progress_callback = progress_callback
        self.user_id = user_id
        self.tool_manager = (
            ToolCallManager(progress_callback) if progress_callback else None
        )

        # Initialize OpenRouter client with Gemini Flash 2.5
        self._init_openrouter_client()

    def _init_openrouter_client(self):
        """Initialize OpenRouter client with Gemini Flash 2.5."""
        try:
            from .llm_providers import LLMConfig, LLMMessage, OpenRouterLLM

            self.openrouter_llm = OpenRouterLLM(model="google/gemini-2.5-flash")
            self.LLMConfig = LLMConfig
            self.LLMMessage = LLMMessage

        except ImportError as e:
            self.logger.error(f"Failed to import OpenRouter LLM: {e}")
            raise ImportError("OpenRouter LLM not available. Check llm_providers.py")
        except Exception as e:
            self.logger.error(f"Failed to initialize OpenRouter: {e}")
            raise

    def _get_gemini_client(self):
        """Lazy initialization of Gemini client for multimodal processing."""
        if not hasattr(self, "_gemini_client") or self._gemini_client is None:
            try:
                from google import genai

                self._gemini_client = genai.Client()

            except ImportError as e:
                self.logger.error(f"Failed to import Google GenAI: {e}")
                raise ImportError(
                    "Google GenAI package not available. Install with: pip install google-genai"
                )
            except Exception as e:
                self.logger.error(f"Failed to initialize Gemini client: {e}")
                raise
        return self._gemini_client

    def _get_safety_settings(self):
        """Use the provider defaults instead of disabling safety filters."""
        return []

    def _emit_progress(
        self, stage: EventStage, message: str, details: Optional[Dict[str, Any]] = None
    ):
        """
        Emit progress update if callback is configured.

        Args:
            stage: Current processing stage (EventStage enum)
            message: Human-readable message
            details: Optional additional details
        """
        if self.progress_callback:
            try:
                event = SSEEvent(stage=stage, message=message, details=details)
                self.progress_callback(event.to_dict())
            except Exception as e:
                self.logger.warning(f"Progress callback failed: {e}")

    def _detect_update_intention(
        self,
        table_2d: List[List[Any]],
        user_text: Optional[str],
        source_document: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Lightweight prompt to detect user intention: extend table vs update in place.

        Args:
            table_2d: Current table as 2D array
            user_text: Optional user specifications
            source_document: Optional source document for analysis

        Returns:
            Dictionary with intention type, confidence, and source handling:
            {
                'intention': 'UPDATE_IN_PLACE' | 'EXTEND_TABLE' | 'REPLACE_DATA' | 'REFRESH_DATA',
                'confidence': float,
                'reasoning': str,
                'source_handling': {
                    'should_compress': bool,
                    'data_type': str,
                    'estimated_rows_per_year': int,
                    'reasoning': str
                }
            }
        """
        if not user_text or user_text.strip() == "":
            # Default to update in place when no user text
            return {
                "intention": "UPDATE_IN_PLACE",
                "confidence": 1.0,
                "reasoning": "No user text provided, defaulting to update in place",
            }

        # Get current table info for context
        table_cols = len(table_2d[0]) if table_2d and table_2d[0] else 0
        table_rows = len(table_2d)
        shape_type = self.tag_metadata.get("shape_type", "table")

        # Check if table contains time-series data (dates in headers)
        has_time_data = False
        if table_2d and table_2d[0]:
            headers = [str(h).lower() for h in table_2d[0]]
            time_indicators = [
                "date",
                "year",
                "month",
                "quarter",
                "q1",
                "q2",
                "q3",
                "q4",
                "fy",
                "2023",
                "2024",
                "2025",
            ]
            has_time_data = any(
                indicator in header
                for header in headers
                for indicator in time_indicators
            )

        # Build enhanced detection prompt with shape type awareness
        prompt = f'''Analyze the user's request to determine their intention for updating a {shape_type}.

**CURRENT {shape_type.upper()} INFO:**
- Type: {shape_type} {"(time-series data detected)" if has_time_data else ""}
- Rows: {table_rows}
- Columns: {table_cols}
- Headers: {table_2d[0] if table_2d and table_2d[0] else "No headers"}

**USER REQUEST:** "{user_text}"

**TEXT CONTEXT:** {self.tag_metadata.get("text_context", "None available")}

**TASK:** Determine if the user wants to:
1. **UPDATE_IN_PLACE**: Update existing cells only - MOST COMMON
2. **EXTEND_TABLE**: Add new columns/rows for new time periods or data categories
3. **REPLACE_DATA**: Replace entire dataset with filtered subset (e.g., "show only last year")
4. **REFRESH_DATA**: Get latest/current values from source without changing structure

**EXTENSION INDICATORS** (especially for {shape_type}s):
**Time Span Expressions:**
- "span from", "from X to Y", "range from", "expand from", "cover from X to Y"
- "make this {shape_type} span", "extend timeline", "broaden time range"
- "show from X to now", "include from X to today", "X years ago to present"

**Temporal Extensions:**
- "3 years ago", "last 5 years", "historical data", "more history"
- "extend back", "include historical", "add historical data"
- "widen date range", "expand timeline", "broader timeframe"

**New Time Periods:**
- Time periods like "Q4 2024", "FY 2025", "2024 results"
- "additional quarter", "new period", "next year"

**General Extensions:**
- "extend", "add column", "expand", "append", "include new data"

**REPLACE_DATA INDICATORS:**
- "to be", "change to", "make this", "filter to", "show only"
- "last X", "only X", "just X", "past X", "recent X"
- "update chart to be", "change table to show"

**REFRESH_DATA INDICATORS:**
- "refresh", "latest", "current", "new values", "updated numbers"
- "get current", "pull latest", "update values"

**UPDATE_IN_PLACE INDICATORS:**
- "update", "correct", "fix"
- No mention of filtering or time expansion

**SPECIAL RULES FOR CHARTS:**
- Chart temporal expansion requests (like "span from X to Y") should usually be EXTEND_TABLE
- Charts with time-series data are more likely to need extensions than updates
- If user mentions changing time range/period, lean toward EXTEND_TABLE

**JSON OUTPUT:**
{{
  "intention": "UPDATE_IN_PLACE" or "EXTEND_TABLE" or "REPLACE_DATA" or "REFRESH_DATA",
  "confidence": 0.0-1.0,
  "reasoning": "Brief explanation"
}}

**EXAMPLES:**
- "update chart to be the last year of data" → REPLACE_DATA (replace with subset)
- "show only Q4 data" → REPLACE_DATA (filter to subset)
- "make this chart span from 3 years ago to now" → EXTEND_TABLE (temporal expansion)
- "refresh with latest numbers" → REFRESH_DATA (get current values)
- "update with latest Q4 data" → UPDATE_IN_PLACE (value update)
- "show last 5 years instead of 1 year" → EXTEND_TABLE (time range expansion)
- "add 2025 projections" → EXTEND_TABLE (new time period)

For {shape_type}s with temporal requests, favor EXTEND_TABLE unless clearly asking for value updates only.'''

        # Add source data analysis section if available
        if source_document:
            # Get sample of source (first 1000 chars or 20 lines)
            if isinstance(source_document, bytes):
                source_text = source_document.decode("utf-8")
            else:
                source_text = str(source_document)

            # Take sample for analysis
            lines = source_text.split("\n")
            sample_lines = lines[:20]  # First 20 lines
            source_sample = "\n".join(sample_lines)

            # Limit character count to avoid token explosion
            if len(source_sample) > 1000:
                source_sample = source_sample[:1000] + "..."

            prompt += f"""

**SOURCE DATA ANALYSIS:**
Analyze this sample of the source data to determine handling approach:

{source_sample}

Add this to your JSON response:
"source_handling": {{
    "should_compress": true/false,  // true if >1000 rows of time-series data, false for structured tables
    "data_type": "time_series|structured_tables|mixed",  // based on data patterns
    "estimated_rows_per_year": 252/365/12/4/null,  // for time-series: 252=trading, 365=calendar, 12=monthly, 4=quarterly
    "reasoning": "brief explanation of analysis"
}}

**GUIDELINES FOR SOURCE ANALYSIS:**
- Time-series data with many rows (1000+) should be compressed (show first/last 30 rows only)
- Structured tables like Income Statements, Key Metrics should NOT be compressed (show all data)
- Look for patterns: dates suggest time-series, table headers suggest structured data
- Trading data usually has 252 rows/year, calendar data has 365 rows/year
- If unsure, default to no compression"""

        try:
            # Use fast Gemini Flash Lite for intention detection
            messages = [self.LLMMessage(role="user", content=prompt)]
            config = self.LLMConfig(temperature=0, max_tokens=512)

            response = self.openrouter_llm.generate(
                messages,
                config,
                model="google/gemini-2.5-flash-lite",
                user_id=self.user_id,
            )
            response_text = response.content.strip()

            # Extract JSON from response
            json_start = response_text.find("{")
            json_end = response_text.rfind("}") + 1

            if json_start >= 0 and json_end > json_start:
                json_str = response_text[json_start:json_end]
                result = parse_json_object(json_str)

                # Validate result
                intention = result.get("intention", "UPDATE_IN_PLACE")
                confidence = result.get("confidence", 0.5)
                reasoning = result.get("reasoning", "Intention detection completed")
                source_handling = result.get("source_handling", {})

                # Ensure valid intention
                if intention not in [
                    "UPDATE_IN_PLACE",
                    "EXTEND_TABLE",
                    "REPLACE_DATA",
                    "REFRESH_DATA",
                ]:
                    intention = "UPDATE_IN_PLACE"

                # Ensure confidence is in valid range
                confidence = max(0.0, min(1.0, float(confidence)))

                # Validate source handling if present
                if source_handling and source_document:
                    if "should_compress" not in source_handling:
                        source_handling["should_compress"] = False
                    if "data_type" not in source_handling:
                        source_handling["data_type"] = "unknown"
                    if "estimated_rows_per_year" not in source_handling:
                        source_handling["estimated_rows_per_year"] = None
                    if "reasoning" not in source_handling:
                        source_handling["reasoning"] = "No analysis provided"

                if source_handling:
                    pass

                response = {
                    "intention": intention,
                    "confidence": confidence,
                    "reasoning": reasoning,
                }

                if source_handling:
                    response["source_handling"] = source_handling

                return response
            else:
                self.logger.warning(
                    "No valid JSON found in intention detection response"
                )

        except Exception as e:
            self.logger.error(f"Error in intention detection: {e}")

        # Fallback to default
        return {
            "intention": "UPDATE_IN_PLACE",
            "confidence": 0.5,
            "reasoning": "Fallback to default due to detection error",
        }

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
        Main entry point - updates table using two-prompt approach.

        Args:
            existing_table: 2D array representing the table to update
            source_document: The source document (CSV, Excel, or PDF content)
            source_format: Format of source document ('csv', 'excel', 'pdf')
            tag_metadata: Optional metadata about the table (slide info, etc.)
            multimodal_files: Optional multimodal files for PDF/Excel processing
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

        # Determine processing path: multimodal vs text-based
        if multimodal_files and source_format in ["pdf", "xlsx", "docx", "pptx"]:
            return self._process_multimodal_update(
                existing_table, multimodal_files, user_text
            )
        else:
            return self._process_text_based_update(
                existing_table, source_document, source_format, user_text
            )

    def _process_text_based_update(
        self,
        existing_table: List[List[Any]],
        source_document: Union[str, bytes],
        source_format: str,
        user_text: Optional[str],
    ) -> Dict[str, Any]:
        """Process table update using text-based two-prompt approach with OpenRouter."""
        # Step 0: Detect user intention and analyze source data

        source_text = (
            source_document.decode("utf-8")
            if isinstance(source_document, bytes)
            else str(source_document)
        )
        intention_result = self._detect_update_intention(
            existing_table, user_text, source_text
        )

        # Create main AI analysis tool
        analysis_tool_id = create_table_analysis_tool_id()
        if self.tool_manager:
            analysis_data = create_tool_event_data(
                get_ai_table_analysis_tool(),
                f"AI analyzing table with {len(existing_table)} rows",
                {
                    "table_size": f"{len(existing_table)}x{len(existing_table[0]) if existing_table else 0}",
                    "source_format": source_format,
                    "intention": intention_result["intention"],
                    "intention_confidence": intention_result["confidence"],
                },
            )

            self.tool_manager.start_tool(
                tool_id=analysis_tool_id,
                tool_name=analysis_data["tool_name"],
                message=f"AI analyzing table with {len(existing_table)} rows ({intention_result['intention'].lower()})",
                details=analysis_data["details"],
                tool_category=analysis_data["tool_category"],
                operation_type=analysis_data["operation_type"],
                display=analysis_data["display"],
            )

        try:
            # Step 1: AI Data selection prompt
            if self.tool_manager:
                self.tool_manager.update_tool(
                    tool_id=analysis_tool_id,
                    message="🤖 AI analyzing source data and identifying relevant information...",
                    details={
                        "step": 1,
                        "operation": "ai_data_selection",
                        "ai_active": True,
                    },
                )

            extracted_data = self._prompt_1_data_selection(
                existing_table, source_document, None, user_text, intention_result
            )  # No multimodal files for text path

            if not extracted_data or not extracted_data.get("data_location"):
                error_message = "No relevant data found in the source document that matches your table structure or request"

                if self.tool_manager:
                    self.tool_manager.error_tool(analysis_tool_id, error_message)
                raise NoUpdatesFoundError(
                    error_message,
                    {
                        "reason": "no_relevant_data",
                        "table_size": f"{len(existing_table)}x{len(existing_table[0]) if existing_table else 0}",
                        "user_text": user_text,
                    },
                )

            # Step 2: Create data extraction tool (processing, not AI)
            extraction_tool_id = create_table_analysis_tool_id()
            if self.tool_manager:
                extraction_data = create_tool_event_data(
                    get_data_extraction_tool(),
                    "Extracting relevant source data sections...",
                    {
                        "step": 2,
                        "data_type": extracted_data.get("data_type", "unknown"),
                        "source_format": source_format,
                    },
                )

                self.tool_manager.start_tool(
                    tool_id=extraction_tool_id,
                    tool_name=extraction_data["tool_name"],
                    message="Extracting relevant source data sections...",
                    details=extraction_data["details"],
                    tool_category=extraction_data["tool_category"],
                    operation_type=extraction_data["operation_type"],
                    display=extraction_data["display"],
                )

            focused_source = self._parse_source_sections(
                source_document, extracted_data
            )

            if focused_source:
                if self.tool_manager:
                    self.tool_manager.complete_tool(
                        tool_id=extraction_tool_id,
                        message=f"Extracted {len(focused_source)} characters of relevant data",
                        details={
                            "extracted_length": len(focused_source),
                            "source_preview": focused_source[:200] + "..."
                            if len(focused_source) > 200
                            else focused_source,
                        },
                    )
            else:
                if self.tool_manager:
                    self.tool_manager.error_tool(
                        extraction_tool_id, "No relevant data could be extracted"
                    )

            # Step 3: AI data application prompt with focused source
            if self.tool_manager:
                self.tool_manager.update_tool(
                    tool_id=analysis_tool_id,
                    message="🤖 AI applying selected data to update table...",
                    details={
                        "step": 3,
                        "operation": "ai_data_application",
                        "ai_active": True,
                    },
                )

            result = self._prompt_2_data_application(
                existing_table, focused_source, user_text, intention_result
            )

            updates = result.get("updates", [])
            new_columns = result.get("new_columns", [])

            # If no updates to be merged, raise error instead of returning None
            if not updates and not new_columns:
                error_message = "No updates found in the source data that differ from your current table values"

                if self.tool_manager:
                    self.tool_manager.error_tool(analysis_tool_id, error_message)
                raise NoUpdatesFoundError(
                    error_message,
                    {
                        "reason": "no_value_changes",
                        "table_size": f"{len(existing_table)}x{len(existing_table[0]) if existing_table else 0}",
                        "intention": intention_result["intention"]
                        if intention_result
                        else "UPDATE_IN_PLACE",
                    },
                )

            progress_msg = f"Updated {len(updates)} cells"
            if new_columns:
                progress_msg += f" and added {len(new_columns)} columns"
            progress_msg += " successfully"

            if self.tool_manager:
                self.tool_manager.complete_tool(
                    tool_id=analysis_tool_id,
                    message=progress_msg,
                    details={
                        "updates_count": len(updates),
                        "new_columns_count": len(new_columns),
                        "result": "success",
                    },
                )

            # Return in expected format
            return {
                "updates": updates,
                "new_rows": [],  # Simplified approach focuses on updates and columns
                "new_columns": new_columns,  # Now actually returns new columns
                "updated_table": result.get(
                    "updated_table"
                ),  # Include updated table for column removal detection
                "validation_report": {
                    "recommendations": [
                        f"Applied {len(updates)} updates and {len(new_columns)} new columns using simplified two-prompt approach"
                    ],
                    "confidence_summary": "High confidence - direct LLM application",
                },
                "statistics": {
                    "total_cells_updated": len(updates),
                    "new_rows_added": 0,
                    "new_columns_added": len(new_columns),
                    "average_confidence": 0.9 if updates or new_columns else 0,
                },
            }

        except NoUpdatesFoundError:
            # Re-raise NoUpdatesFoundError to be handled by calling code
            raise
        except Exception as e:
            error_message = f"Table update failed: {str(e)}"
            self.logger.error(f"Error in simplified table update: {e}")
            if self.tool_manager:
                self.tool_manager.error_tool(analysis_tool_id, error_message)
            raise Exception(error_message) from e

    def _process_multimodal_update(
        self,
        existing_table: List[List[Any]],
        multimodal_files: List[types.Content],
        user_text: Optional[str],
    ) -> Dict[str, Any]:
        """Process table update using Gemini multimodal approach - skip data selection, go directly to application."""
        # Step 0: Detect user intention

        intention_result = self._detect_update_intention(existing_table, user_text)

        # Create main AI analysis tool for multimodal processing
        analysis_tool_id = create_table_analysis_tool_id()
        if self.tool_manager:
            analysis_data = create_tool_event_data(
                get_ai_table_analysis_tool(),
                f"AI analyzing multimodal files with {len(existing_table)} row table",
                {
                    "table_size": f"{len(existing_table)}x{len(existing_table[0]) if existing_table else 0}",
                    "processing_mode": "multimodal_gemini",
                    "file_count": len(multimodal_files),
                    "intention": intention_result["intention"],
                    "intention_confidence": intention_result["confidence"],
                },
            )

            self.tool_manager.start_tool(
                tool_id=analysis_tool_id,
                tool_name=analysis_data["tool_name"],
                message=f"AI analyzing multimodal files with {len(existing_table)} row table ({intention_result['intention'].lower()})",
                details=analysis_data["details"],
                tool_category=analysis_data["tool_category"],
                operation_type=analysis_data["operation_type"],
                display=analysis_data["display"],
            )

        try:
            # Skip data selection for multimodal - go directly to data application
            if self.tool_manager:
                self.tool_manager.update_tool(
                    tool_id=analysis_tool_id,
                    message="🤖 AI processing multimodal files and updating table...",
                    details={
                        "step": 1,
                        "operation": "multimodal_direct_application",
                        "ai_active": True,
                    },
                )

            result = self._prompt_2_data_application_multimodal(
                existing_table, multimodal_files, user_text, intention_result
            )

            updates = result.get("updates", [])
            new_columns = result.get("new_columns", [])

            # If no updates to be merged, raise error instead of returning None
            if not updates and not new_columns:
                error_message = "No updates found in the multimodal files that differ from your current table values"

                if self.tool_manager:
                    self.tool_manager.error_tool(analysis_tool_id, error_message)
                raise NoUpdatesFoundError(
                    error_message,
                    {
                        "reason": "no_value_changes_multimodal",
                        "table_size": f"{len(existing_table)}x{len(existing_table[0]) if existing_table else 0}",
                        "file_count": len(multimodal_files),
                        "intention": intention_result["intention"]
                        if intention_result
                        else "UPDATE_IN_PLACE",
                    },
                )

            progress_msg = f"Updated {len(updates)} cells"
            if new_columns:
                progress_msg += f" and added {len(new_columns)} columns"
            progress_msg += " using multimodal processing"

            if self.tool_manager:
                self.tool_manager.complete_tool(
                    tool_id=analysis_tool_id,
                    message=progress_msg,
                    details={
                        "updates_count": len(updates),
                        "new_columns_count": len(new_columns),
                        "result": "success",
                    },
                )

            # Return in expected format
            return {
                "updates": updates,
                "new_rows": [],  # Simplified approach focuses on updates and columns
                "new_columns": new_columns,
                "updated_table": result.get(
                    "updated_table"
                ),  # Include updated table for column removal detection
                "validation_report": {
                    "recommendations": [
                        f"Applied {len(updates)} updates and {len(new_columns)} new columns using multimodal Gemini processing"
                    ],
                    "confidence_summary": "High confidence - direct multimodal LLM application",
                },
                "statistics": {
                    "total_cells_updated": len(updates),
                    "new_rows_added": 0,
                    "new_columns_added": len(new_columns),
                    "average_confidence": 0.9 if updates or new_columns else 0,
                },
            }

        except NoUpdatesFoundError:
            # Re-raise NoUpdatesFoundError to be handled by calling code
            raise
        except Exception as e:
            error_message = f"Multimodal table update failed: {str(e)}"
            self.logger.error(f"Error in multimodal table update: {e}")
            if self.tool_manager:
                self.tool_manager.error_tool(analysis_tool_id, error_message)
            raise Exception(error_message) from e

    convert_contentrows_to_2d_array = staticmethod(content_rows_to_table)

    def _format_table_for_prompt(self, table_2d: List[List[Any]]) -> str:
        """Format 2D table for LLM prompt."""
        if not table_2d:
            return "Empty table"

        lines = []
        for i, row in enumerate(table_2d):
            row_str = " | ".join([str(cell) for cell in row])
            lines.append(f"Row {i}: {row_str}")

        return "\\n".join(lines)

    def _parse_source_sections(
        self, source_document: Union[str, bytes], location_data: Dict[str, Any]
    ) -> str:
        """
        Parse and extract relevant sections from source document based on LLM location data.

        Args:
            source_document: Raw source document
            location_data: Response from first LLM call with data locations
            source_format: Format of source document

        Returns:
            Focused source data as string
        """
        try:
            # Convert source to text if needed
            if isinstance(source_document, bytes):
                self._emit_progress(
                    EventStage.DATA_TEXT_CONVERSION,
                    "Converting source document from bytes to text...",
                )
                source_text = source_document.decode("utf-8")
            else:
                source_text = str(source_document)

            data_location = location_data.get("data_location", {})
            data_type = location_data.get("data_type", "rows")

            self._emit_progress(
                EventStage.DATA_EXTRACTION_STRATEGY,
                f"Using {data_type} extraction strategy",
                {
                    "data_type": data_type,
                    "source_length": len(source_text),
                    "location_details": data_location,
                },
            )

            if data_type == "rows":
                return self._extract_rows(source_text, data_location)
            elif data_type == "sheet":
                return self._extract_sheet(source_text, data_location)
            elif data_type == "page":
                return self._extract_page(source_text, data_location)
            else:
                self.logger.warning(
                    f"Unknown data_type: {data_type}, returning full source"
                )
                self._emit_progress(
                    EventStage.DATA_EXTRACTION_FALLBACK,
                    f"Unknown data type {data_type}, using full source",
                    {
                        "data_type": data_type,
                        "fallback_reason": "unknown_extraction_type",
                    },
                )
                return source_text

        except Exception as e:
            self.logger.error(f"Error parsing source sections: {e}")
            self._emit_progress(
                EventStage.DATA_EXTRACTION_ERROR,
                f"Error during data extraction: {str(e)}",
                {"error": str(e), "error_type": type(e).__name__},
            )
            return (
                str(source_document)
                if isinstance(source_document, str)
                else source_document.decode("utf-8", errors="ignore")
            )

    def _detect_sheets_in_source(self, source_text: str) -> List[str]:
        """Detect sheet names from === SHEET: Name === markers"""
        sheet_pattern = r"=== SHEET: (.+?) ==="
        sheets = re.findall(sheet_pattern, source_text)
        return [sheet.strip() for sheet in sheets]

    def _summarize_table_for_prompt(self, table_2d: List[List[Any]]) -> str:
        """Create a compact summary of the table for prompts instead of full data."""
        if not table_2d or not table_2d[0]:
            return "Empty table"

        total_rows = len(table_2d)
        total_cols = len(table_2d[0]) if table_2d else 0

        # Get header
        header = table_2d[0] if total_rows > 0 else []
        header_str = " | ".join(str(h) for h in header)

        # Get first few data rows
        sample_rows = []
        for i in range(1, min(4, total_rows)):  # Show first 3 data rows
            row_data = " | ".join(str(cell) for cell in table_2d[i])
            sample_rows.append(f"Row {i}: {row_data}")

        # Get last few data rows if table is large
        last_rows = []
        if total_rows > 6:  # Only show last rows if table is substantial
            for i in range(max(total_rows - 2, 4), total_rows):
                row_data = " | ".join(str(cell) for cell in table_2d[i])
                last_rows.append(f"Row {i}: {row_data}")

        # Build summary
        summary = f"""**CURRENT CHART SUMMARY:**
Structure: {header_str}
Total rows: {total_rows} (including header)
Total columns: {total_cols}

Sample rows:"""

        for row in sample_rows:
            summary += f"\n{row}"

        if last_rows:
            summary += "\n..."
            for row in last_rows:
                summary += f"\n{row}"

        return summary

    def _prepare_source_for_prompt(
        self, source_text: str, source_handling: dict
    ) -> str:
        """Prepare source data for prompt based on compression decision from intention detection."""
        if not source_text:
            return "**SOURCE DATA:**\nNo source data available"

        lines = source_text.strip().split("\n")
        if not lines:
            return "**SOURCE DATA:**\nEmpty source data"

        total_rows = len(lines)

        # Check if we should compress based on intention detection analysis
        should_compress = source_handling.get("should_compress", False)
        data_type = source_handling.get("data_type", "unknown")
        estimated_rows_per_year = source_handling.get("estimated_rows_per_year")

        if not should_compress:
            # Return full source data for structured tables
            return f"**SOURCE DATA:**\n{source_text}"

        # Compress large time-series data (first/last 30 rows approach)
        first_rows = []
        last_rows = []

        # Get first 30 rows (or all if less than 30)
        for i in range(min(30, total_rows)):
            line = lines[i].strip()
            if line:
                first_rows.append(f"Row {i}: {line}")

        # Get last 30 rows if total > 60 (to avoid overlap)
        if total_rows > 60:
            for i in range(total_rows - 30, total_rows):
                line = lines[i].strip()
                if line:
                    last_rows.append(f"Row {i}: {line}")
        elif total_rows > 30:
            # If between 30-60 rows, just get the remaining rows
            for i in range(30, total_rows):
                line = lines[i].strip()
                if line:
                    last_rows.append(f"Row {i}: {line}")

        # Build enhanced summary with compression info
        summary = f"""**SOURCE DATA SUMMARY:**
Total rows: {total_rows}
Data type: {data_type}"""

        if estimated_rows_per_year:
            summary += f"""
Estimated frequency: {estimated_rows_per_year} rows per year
- For calculations: 1 year = {estimated_rows_per_year} rows, 2 years = {estimated_rows_per_year * 2} rows, 3 years = {estimated_rows_per_year * 3} rows"""

        summary += f"""

First {min(30, len(first_rows))} rows:
"""

        for row in first_rows:
            summary += f"{row}\n"

        if last_rows:
            summary += (
                f"\n... (middle rows omitted) ...\n\nLast {len(last_rows)} rows:\n"
            )
            for row in last_rows:
                summary += f"{row}\n"

        return summary.strip()

    def _build_conditional_prompt(
        self,
        base_prompt: str,
        detected_sheets: List[str],
        intention: str,
        shape_type: str,
    ) -> str:
        """Build prompt with conditional format instructions based on detected data type."""

        if detected_sheets:
            # Sheet-based prompt
            sheet_list = ", ".join([f'"{sheet}"' for sheet in detected_sheets])
            conditional_prompt = (
                base_prompt
                + f"""

**CRITICAL: SHEET-BASED DATA DETECTED**
Available sheets: {sheet_list}

You MUST use the sheet-based format to select the most relevant sheet for the user's request.

**JSON FORMAT for sheet-based data:**
```json
{{
  "data_type": "sheet",
  "data_location": {{
    "sheet_name": "[exact sheet name from list above]"
  }}
}}
```

**SHEET SELECTION RULES:**
- Choose the sheet that best matches the user's request
- Use the exact sheet name as shown in the source data
- DO NOT use row-based format for sheet data
- Common sheet priorities: Income Statement > Revenue Growth > Key Metrics > Operational Metrics

**IMPORTANT:**
- {intention} requires {"the sheet containing the requested time range or data category" if intention == "EXTEND_TABLE" else "the sheet matching current table structure"}

Return the sheet selection for Python to extract the relevant data."""
            )
        else:
            # Row-based prompt
            conditional_prompt = (
                base_prompt
                + f"""

**JSON FORMAT for row-based data (USE ROW RANGES FOR LARGE DATASETS):**
```json
{{
  "data_type": "rows",
  "data_location": {{
    "row_ranges": [[start_row, end_row]],  // e.g., [[0, 252]] for rows 0-252
    "header_rows": [0],
    "has_new_columns": true,
    "new_column_labels": ["Q4 2024", "Q1 2025"]
  }}
}}
```

**IMPORTANT FOR ROW SELECTION:**
- Use row_ranges format: [[start, end]] for continuous ranges
- The range is inclusive: [0, 252] includes rows 0 through 252
- NEVER list individual row indices for large datasets - use ranges instead

**CRITICAL: ANALYZE DATA STRUCTURE BEFORE SELECTING ROWS**
Before determining row ranges, you MUST:
1. Look at the source data to understand its structure (check for dates/timestamps)
2. Identify the data frequency by examining row patterns
3. Calculate appropriate row counts based on the ACTUAL data structure

**COMMON DATA PATTERNS TO RECOGNIZE:**
- Stock/trading data: ~250-252 rows per year (trading days only)
- Daily calendar data: ~365 rows per year (every day)
- Weekly data: ~52 rows per year
- Monthly data: 12 rows per year
- Quarterly data: 4 rows per year

**FOR TEMPORAL REQUESTS (e.g., "2 year chart", "last 3 quarters", "6 months"):**
1. First determine what time period the user wants (amount and unit)
2. Examine the source data to understand its frequency
3. Calculate the correct row range based on actual data structure
4. Do NOT assume 252 rows = 1 year without verifying the data type

**CALCULATION EXAMPLES:**
- "2 year chart" with daily trading data (252 rows/year) = [[0, 504]]
- "2 year chart" with monthly data (12 rows/year) = [[0, 24]]
- "last 3 quarters" with daily data (~63 rows/quarter) = [[0, 189]]
- "last 3 quarters" with monthly data (3 rows/quarter) = [[0, 9]]
- "6 months" with daily trading data (~21 rows/month) = [[0, 126]]
- "latest year" with weekly data (52 rows/year) = [[0, 52]]

**THINK STEP BY STEP:**
1. What time period is requested? (e.g., 2 years, 3 quarters, 6 months)
2. How is the source data structured? (daily/weekly/monthly/quarterly)
3. How many rows represent that time period in THIS specific data?
4. Return the calculated row range based on your analysis

**IMPORTANT:**
- {intention} requires {"ALL rows for the requested time range" if intention == "EXTEND_TABLE" else "only rows matching current data period"}

Return location information for Python to extract the relevant source sections."""
            )

        return conditional_prompt

    def _extract_rows(self, source_text: str, data_location: Dict[str, Any]) -> str:
        """Extract specific rows from source text with validation and safety limits."""
        try:
            # Check for new row_ranges format first, then fall back to relevant_rows
            row_ranges = data_location.get("row_ranges", [])
            relevant_rows = data_location.get("relevant_rows", [])

            # Convert row_ranges to individual indices if provided
            if row_ranges:
                all_rows = []
                for range_pair in row_ranges:
                    if isinstance(range_pair, list) and len(range_pair) == 2:
                        start, end = range_pair
                        if isinstance(start, (int, float)) and isinstance(
                            end, (int, float)
                        ):
                            # Range is inclusive
                            all_rows.extend(range(int(start), int(end) + 1))
                    else:
                        self.logger.warning(f"Invalid row range format: {range_pair}")
                relevant_rows = all_rows

            if not relevant_rows:
                return source_text

            # Safety validation
            if len(relevant_rows) > 5000:
                self.logger.warning(
                    f"Row selection too large ({len(relevant_rows)} rows), limiting to first 5000"
                )
                relevant_rows = relevant_rows[:5000]

            lines = source_text.split("\n")
            total_lines = len(lines)

            # Validate row indices and collect valid ones
            valid_rows = []
            invalid_count = 0

            for row_idx in relevant_rows:
                if (
                    isinstance(row_idx, (int, float))
                    and 0 <= int(row_idx) < total_lines
                ):
                    valid_rows.append(int(row_idx))
                else:
                    invalid_count += 1
                    if invalid_count <= 10:  # Log first 10 errors
                        self.logger.warning(
                            f"Row index {row_idx} out of bounds, max: {total_lines - 1}"
                        )

            if invalid_count > 10:
                self.logger.warning(
                    f"Suppressed {invalid_count - 10} additional out-of-bounds warnings"
                )

            if not valid_rows:
                self.logger.warning(
                    "No valid row indices found, returning original source"
                )
                return source_text

            # Extract rows efficiently
            extracted_lines = [lines[idx] for idx in valid_rows]
            result = "\\n".join(extracted_lines)

            # Memory usage check
            if len(result) > 10_000_000:  # 10MB limit
                self.logger.warning(
                    f"Extracted data very large ({len(result):,} chars), may cause memory issues"
                )
                # Optionally truncate if too large
                if len(result) > 50_000_000:  # 50MB hard limit
                    self.logger.error(
                        "Extracted data exceeds safe memory limit, truncating"
                    )
                    result = result[:50_000_000] + "\\n[TRUNCATED - DATA TOO LARGE]"

            return result

        except Exception as e:
            self.logger.error(f"Error extracting rows: {e}")
            return source_text

    def _extract_sheet(self, source_text: str, data_location: Dict[str, Any]) -> str:
        """Extract specific sheet from source text using FileService preprocessing markers."""
        try:
            sheet_name = data_location.get("sheet_name")
            sheet_index = data_location.get("sheet_index")

            if not sheet_name and sheet_index is None:
                self.logger.warning(
                    "No sheet identifier provided, returning full source"
                )
                return source_text

            # Look for FileService sheet markers: "=== SHEET: {sheet_name} ==="
            if sheet_name:
                marker = f"=== SHEET: {sheet_name} ==="
                if marker in source_text:
                    # Find start of target sheet
                    start_idx = source_text.find(marker)
                    if start_idx == -1:
                        self.logger.warning(
                            f"Sheet '{sheet_name}' marker not found, returning full source"
                        )
                        return source_text

                    # Find end of sheet (next sheet marker or end of text)
                    next_marker_idx = source_text.find(
                        "=== SHEET:", start_idx + len(marker)
                    )
                    if next_marker_idx != -1:
                        sheet_content = source_text[start_idx:next_marker_idx]
                    else:
                        sheet_content = source_text[start_idx:]

                    return sheet_content.strip()
                else:
                    self.logger.warning(
                        f"Sheet '{sheet_name}' not found in FileService format, returning full source"
                    )
                    return source_text

            elif sheet_index is not None:
                # Split by sheet markers and get by index
                sheet_sections = source_text.split("=== SHEET:")
                if len(sheet_sections) > 1:
                    # Remove empty first section and adjust index
                    sheet_sections = sheet_sections[1:]  # Skip before first marker

                    if 0 <= sheet_index < len(sheet_sections):
                        sheet_content = "=== SHEET:" + sheet_sections[sheet_index]

                        return sheet_content.strip()
                    else:
                        self.logger.warning(
                            f"Sheet index {sheet_index} out of bounds (0-{len(sheet_sections) - 1})"
                        )
                        return source_text
                else:
                    self.logger.warning(
                        "No sheet markers found for index-based extraction"
                    )
                    return source_text

        except Exception as e:
            self.logger.error(f"Error extracting sheet: {e}")
            return source_text

    def _extract_page(self, source_text: str, data_location: Dict[str, Any]) -> str:
        """Extract specific page from source text (for multi-page sources)."""
        try:
            page_number = data_location.get("page_number")

            if page_number is None:
                self.logger.warning("No page number provided, returning full source")
                return source_text

            # Look for page markers in the text
            page_patterns = [
                f"Page {page_number}",
                f"PAGE {page_number}",
                f"- {page_number} -",
                f"({page_number})",
            ]

            lines = source_text.split("\n")
            page_start = None
            page_end = len(lines)

            # Find start of target page
            for i, line in enumerate(lines):
                for pattern in page_patterns:
                    if pattern in line:
                        page_start = i
                        break
                if page_start is not None:
                    break

            if page_start is None:
                self.logger.warning(
                    f"Page {page_number} not found, returning full source"
                )
                return source_text

            # Find end of page (next page marker or end of file)
            for i in range(page_start + 1, len(lines)):
                line = lines[i]
                if any(
                    f"Page {page_number + 1}" in line
                    or f"PAGE {page_number + 1}" in line
                    for page_number in [page_number]
                ):
                    page_end = i
                    break

            # Extract page content
            page_lines = lines[page_start:page_end]
            page_content = "\n".join(page_lines)

            # Apply row filtering if specified
            relevant_rows = data_location.get("relevant_rows")
            if relevant_rows:
                return self._extract_rows(
                    page_content, {"relevant_rows": relevant_rows}
                )

            return page_content

        except Exception as e:
            self.logger.error(f"Error extracting page: {e}")
            return source_text

    def _get_selection_strategy_text(self, intention: str, shape_type: str) -> str:
        """Get strategy text for data selection based on intention."""
        if intention == "EXTEND_TABLE":
            return f"""**EXTEND_TABLE MODE:**
- Select ALL data rows that cover the requested time range expansion
- For time-series {shape_type}s: if user wants "3 years" and source has 5 years, select ALL 3 years worth of data
- Look for temporal indicators in user request (e.g., "3 years ago to now", "last 5 years", "from X to Y")
- DO NOT limit to a small sample - include ALL relevant rows for the time period
- Example: if extending 1-year chart to 3 years, and source has daily data, select ALL ~750-1000+ rows for 3 years"""
        else:
            return f"""**UPDATE_IN_PLACE MODE:**
- Select only data rows that match the current {shape_type}'s time range
- Focus on refreshing existing values with newer data
- Maintain the same time period coverage as current {shape_type}
- Select rows that correspond to the existing columns/time periods"""

    def _get_row_selection_instruction(self, intention: str) -> str:
        """Get specific row selection instruction based on intention."""
        if intention == "EXTEND_TABLE":
            return """When EXTEND_TABLE is detected, you MUST select ALL rows needed for the expanded time range.
- If user says "extend to 3 years" and source has 5 years of data, select ALL rows for 3 years
- If user says "from 3 years ago to now", select ALL rows in that range
- DO NOT limit to 10 or 20 rows - include hundreds or thousands of row indices if needed
- Look at the data size and time granularity to determine full range"""
        else:
            return """When UPDATE_IN_PLACE is detected, select only rows that match current time range.
- Keep the same time period scope as existing table
- Focus on finding updated values for current columns/periods"""

    def _prompt_1_data_selection(
        self,
        table_2d: List[List[Any]],
        source_document: Union[str, bytes],
        multimodal_files: Optional[List[types.Content]],
        user_text: Optional[str],
        intention_result: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """
        Prompt 1: Analyze source data and select relevant information for table update.

        Returns: JSON structure with extracted data and operation metadata
        """
        # Get intention information and source handling
        intention = (
            intention_result.get("intention", "UPDATE_IN_PLACE")
            if intention_result
            else "UPDATE_IN_PLACE"
        )
        intention_confidence = (
            intention_result.get("confidence", 0.5) if intention_result else 0.5
        )
        source_handling = (
            intention_result.get("source_handling", {}) if intention_result else {}
        )
        shape_type = self.tag_metadata.get("shape_type", "table")

        # Determine if we should use compressed format (will be decided after detecting sheets)
        # For now, create the basic prompt structure
        prompt = f'''Analyze the source data and select relevant sections based on the user's intention for updating this {shape_type}.

**USER REQUEST:** "{user_text or "Update table with source data"}"

**DETECTED INTENTION:** {intention} (confidence: {intention_confidence:.2f})

**DATA SELECTION STRATEGY:**
{self._get_selection_strategy_text(intention, shape_type)}'''

        # Add text context if available
        context_text = self.tag_metadata.get("text_context", [])

        if context_text:
            prompt += f"""

**TEXT CONTEXT FROM SLIDE:**
{context_text}
(This context helps understand what the table represents)
Update table to match the scope and purpose defined by this slide context.
"""

        prompt += f"""

**TASK:** Identify where in the source document the relevant data is located. Don't extract individual values - just find the sections.

**CRITICAL INSTRUCTION FOR {intention}:**
{self._get_row_selection_instruction(intention)}"""

        try:
            # Process source data first to detect sheets
            if isinstance(source_document, bytes):
                source_text = source_document.decode("utf-8")
            else:
                source_text = str(source_document)

            # Detect sheet-based data
            detected_sheets = []
            if source_text and source_text.strip():
                detected_sheets = self._detect_sheets_in_source(source_text)

            # Build conditional prompt based on data type and add appropriate data format
            full_prompt = self._build_conditional_prompt(
                prompt, detected_sheets, intention, shape_type
            )

            # Add table and source data in appropriate format
            if detected_sheets:
                # Sheet-based data: use full format (existing behavior)
                table_formatted = self._format_table_for_prompt(table_2d)
                full_prompt = full_prompt.replace(
                    "**USER REQUEST:**",
                    f"**CURRENT {shape_type.upper()}:**\n{table_formatted}\n\n**USER REQUEST:**",
                )

                # Add full source data for sheet-based selection
                if source_text and source_text.strip():
                    full_prompt += f"\\n\\n**SOURCE DATA:**\\n{source_text}"
            else:
                # Row-based data: use compression decision from intention detection
                table_summary = self._summarize_table_for_prompt(table_2d)
                full_prompt = full_prompt.replace(
                    "**USER REQUEST:**", f"{table_summary}\n\n**USER REQUEST:**"
                )

                # Add source data based on compression decision from intention detection
                if source_text and source_text.strip():
                    prepared_source = self._prepare_source_for_prompt(
                        source_text, source_handling
                    )
                    full_prompt += f"\\n\\n{prepared_source}"

            # Note: For multimodal files, we'd need to handle them differently with OpenRouter
            # For now, we'll focus on text-based processing
            if multimodal_files:
                self.logger.warning(
                    "Multimodal files not yet supported with OpenRouter - using text content only"
                )

            # Create message and generate response
            messages = [self.LLMMessage(role="user", content=full_prompt)]
            config = self.LLMConfig(temperature=0, max_tokens=32000)

            response = self.openrouter_llm.generate(
                messages,
                config,
                model="google/gemini-2.5-flash-lite",
                user_id=self.user_id,
            )
            response_text = response.content.strip()

            # Extract JSON from response - handle both plain and markdown-wrapped JSON
            json_str = None

            # First try to extract from markdown code block
            if "```json" in response_text:
                json_start = response_text.find("```json\n") + 8
                json_end = response_text.find("```", json_start)
                if json_end > json_start:
                    json_str = response_text[json_start:json_end].strip()

            # Fallback to plain JSON extraction
            if not json_str:
                json_start = response_text.find("{")
                json_end = response_text.rfind("}") + 1
                if json_start >= 0 and json_end > json_start:
                    json_str = response_text[json_start:json_end]

            if json_str:
                try:
                    extracted_data = parse_json_object(json_str)
                    return extracted_data
                except json.JSONDecodeError as e:
                    self.logger.warning(f"JSON decode error in data selection: {e}")

                    return {}
            else:
                self.logger.warning("No valid JSON found in data selection response")

                return {}

        except Exception as e:
            self.logger.error(f"Error in data selection prompt: {e}")
            return {}

    def _prompt_2_data_application(
        self,
        table_2d: List[List[Any]],
        focused_source: str,
        user_text: Optional[str],
        intention_result: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """
        Prompt 2: Apply extracted data to update the table.

        Returns: List of updates in format expected by TagService
        """

        large_source = len(focused_source) > 10000

        table_formatted = self._format_table_for_prompt(table_2d)

        # Get intention settings
        intention = (
            intention_result.get("intention", "UPDATE_IN_PLACE")
            if intention_result
            else "UPDATE_IN_PLACE"
        )

        prompt = f"""Update the current table using the source data.

**CURRENT TABLE:**
{table_formatted}

**FOCUSED SOURCE DATA:**
{focused_source}

**USER REQUEST:** {user_text or "Update table with source data"}

**UPDATE INTENTION:** {intention}"""

        # Add intention-specific instructions
        if intention == "EXTEND_TABLE":
            prompt += """

**EXTENSION MODE:** Update existing cells AND add new columns or rows.
- First, update all existing table cells with new values from source
- Look for new time periods (Q4 2024, FY 2025, etc.) to add as columns or rows.
- Add columns or rows when source contains data not covered by existing table structure
- Preserve all existing data and formatting
- Always preserve the sorting of rows in CURRENT TABLE
"""
        elif intention == "REPLACE_DATA":
            prompt += """

**REPLACE MODE:** Replace the entire table with filtered data from source.
- REPLACE all existing table data with the selected/filtered source data
- Use ONLY the data that was selected in prompt 1 (row_ranges or relevant_rows)
- Create a new table structure that matches the filtered source data
- Do NOT preserve existing data - completely replace it
- Maintain proper headers and formatting for the new filtered dataset
- Always preserve the sorting of rows in CURRENT TABLE"""
        elif intention == "REFRESH_DATA":
            prompt += """

**REFRESH MODE:** Update existing cells with latest values, keep same structure.
- Update existing cells with new/current values from source
- Keep exactly the same table structure (same rows and columns)
- Do NOT add new rows or columns
- Focus on refreshing values with latest data
- Always preserve the sorting of rows in CURRENT TABLE"""

        # Add text context if available
        context_text = self.tag_metadata.get("text_context", [])
        if context_text:
            prompt += f"""

**TEXT CONTEXT FROM SLIDE:**
{context_text}
(This context helps understand what the table represents)"""

        prompt += """

## HEADERS
YOU MUST MATCH HEADER COUNTS TO COLUMN COUNTS. If there is an empty string as header, fill it in accordingly.

## Formatting
MATCH ALL TEXT AND NUMBER FORMATTING FROM CURRENT TABLE
EXAMPLES:
- Current table value: .56, source value: .5898, result: .59

## ORDERING
Maintain the sorting of rows in CURRENT TABLE

## CITATIONS
You must cite where you got your updated value from in the source document

JSON Output:
"""
        if large_source:
            prompt += """
{{
  "updated_table": [
    ["Header1", "Header2", "Header3"],
    ["Row1Col1", "Row1Col2", "Row1Col3"],
    ["Row2Col1", "Row2Col2", "Row2Col3"]
  ]
}}
"""
        else:
            prompt += """
{
  "updated_table": [
    ["Header1", "Header2", "Header3"],
    ["Row1Col1", "Row1Col2", "Row1Col3"],
    ["Row2Col1", "Row2Col2", "Row2Col3"]
  ],
  "changes_made": [
    {
      "row": 1,
      "col: 1,
      "citation": "Row 5 from {sheet name or source}"
    }
  ]
}
"""

        try:
            # Create message and generate response with streaming
            messages = [self.LLMMessage(role="user", content=prompt)]
            config = self.LLMConfig(temperature=0, max_tokens=32000)

            # Create LLM generation tool for streaming
            llm_tool_id = create_llm_generation_tool_id()
            if self.tool_manager:
                generation_data = create_tool_event_data(
                    get_ai_content_generation_tool(),
                    "🤖 AI analyzing table structure and generating updates...",
                    {
                        "llm_provider": "openrouter",
                        "model": "anthropic/claude-sonnet-4.5",
                        "operation": "table_update_generation",
                    },
                )

                self.tool_manager.start_tool(
                    tool_id=llm_tool_id,
                    tool_name=generation_data["tool_name"],
                    message="🤖 AI analyzing table structure and generating updates...",
                    details=generation_data["details"],
                    tool_category=generation_data["tool_category"],
                    operation_type=generation_data["operation_type"],
                    display=generation_data["display"],
                )

            # Use streaming generation if available
            try:
                response_text = ""
                token_count = 0

                # Check if streaming is available
                if hasattr(self.openrouter_llm, "generate_stream"):
                    # Emit thinking event for reasoning
                    if self.progress_callback:
                        thinking_event = SSEEvent.create_llm_thinking(
                            "I'm analyzing your PowerPoint table to identify changes needed based on the source data...",
                            is_complete=False,
                        )
                        self.progress_callback(thinking_event.to_dict())
                    model = (
                        "google/gemini-2.5-flash"
                        if large_source
                        else "anthropic/claude-sonnet-4.5"
                    )
                    for chunk in self.openrouter_llm.generate_stream(
                        messages, config, model, user_id=self.user_id
                    ):
                        if chunk:  # generate_stream yields raw strings, not objects with content
                            response_text += chunk

                            # Estimate token count (rough approximation: 4 chars per token)
                            token_count = len(response_text) // 4

                            # Send LLM chunk events for incremental content
                            if self.progress_callback and len(response_text) % 50 == 0:
                                chunk_event = SSEEvent.create_llm_chunk(
                                    chunk, is_complete=False
                                )
                                self.progress_callback(chunk_event.to_dict())

                            # Update tool progress every 50 characters
                            if self.tool_manager and len(response_text) % 50 == 0:
                                preview = (
                                    response_text[-150:]
                                    if len(response_text) > 150
                                    else response_text
                                )
                                self.tool_manager.update_tool(
                                    tool_id=llm_tool_id,
                                    message=f"Generating... (~{token_count} tokens)",
                                    details={
                                        "tokens_received": token_count,
                                        "preview": preview.strip(),
                                    },
                                )
                else:
                    # Fallback to non-streaming
                    response = self.openrouter_llm.generate(
                        messages, config, user_id=self.user_id
                    )
                    response_text = response.content.strip()
                    token_count = len(response_text.split())  # Approximate token count

                # Send final completion events
                if self.progress_callback:
                    completion_event = SSEEvent.create_llm_chunk(
                        "",  # Empty content signals completion
                        is_complete=True,
                    )
                    self.progress_callback(completion_event.to_dict())

                if self.tool_manager:
                    self.tool_manager.complete_tool(
                        tool_id=llm_tool_id,
                        message=f"AI completed analysis ({token_count} tokens)",
                        details={
                            "tokens_received": token_count,
                            "final_length": len(response_text),
                        },
                    )

            except AttributeError:
                # Fallback to non-streaming generate
                response = self.openrouter_llm.generate(messages, config)
                response_text = response.content.strip()

                self._emit_progress(
                    EventStage.LLM_COMPLETE,
                    "AI completed analysis",
                    {"status": "complete", "final_length": len(response_text)},
                )

            # Extract JSON from response - now expect object with updated_table and changes_made
            json_start = response_text.find("{")
            json_end = response_text.rfind("}") + 1

            if json_start >= 0 and json_end > json_start:
                json_str = response_text[json_start:json_end]
                # Debug log
                result = parse_json_object(json_str)

                # Get updated table and current table for comparison
                updated_table = result.get("updated_table", [])
                changes_made = result.get("changes_made", [])

                if not updated_table:
                    self.logger.warning("No updated_table found in response")
                    return {"updates": [], "new_columns": []}

                # Create cell comparison tool (processing operation)
                comparison_tool_id = create_cell_comparison_tool_id()
                if self.tool_manager:
                    comparison_data = create_tool_event_data(
                        get_cell_comparison_tool(),
                        "Comparing cells for changes...",
                        {
                            "original_size": f"{len(table_2d)}x{len(table_2d[0]) if table_2d and table_2d[0] else 0}",
                            "updated_size": f"{len(updated_table)}x{len(updated_table[0]) if updated_table and updated_table[0] else 0}",
                        },
                    )

                    self.tool_manager.start_tool(
                        tool_id=comparison_tool_id,
                        tool_name=comparison_data["tool_name"],
                        message="Comparing cells for changes...",
                        details=comparison_data["details"],
                        tool_category=comparison_data["tool_category"],
                        operation_type=comparison_data["operation_type"],
                        display=comparison_data["display"],
                    )

                # Compare updated table with original to generate updates
                valid_updates = []
                valid_new_columns = []
                total_cells = (
                    len(updated_table) * max(len(row) for row in updated_table)
                    if updated_table
                    else 0
                )
                processed_cells = 0

                # Check for new columns (increased width)
                orig_cols = len(table_2d[0]) if table_2d and table_2d[0] else 0
                new_cols = (
                    len(updated_table[0]) if updated_table and updated_table[0] else 0
                )

                if new_cols > orig_cols:
                    # Extract new column data
                    for col_idx in range(orig_cols, new_cols):
                        header = (
                            updated_table[0][col_idx]
                            if len(updated_table) > 0
                            else f"Column {col_idx + 1}"
                        )
                        data = []
                        for row_idx in range(1, len(updated_table)):
                            if col_idx < len(updated_table[row_idx]):
                                data.append(updated_table[row_idx][col_idx])
                            else:
                                data.append("")

                        valid_new_columns.append({"header": header, "data": data})

                # Generate updates by comparing original vs updated table
                max_rows = max(len(table_2d), len(updated_table))
                max_orig_cols = min(
                    orig_cols, new_cols
                )  # Only compare existing columns

                for row_idx in range(max_rows):
                    for col_idx in range(max_orig_cols):
                        processed_cells += 1

                        # Get original and new values
                        old_value = ""
                        if row_idx < len(table_2d) and col_idx < len(table_2d[row_idx]):
                            old_value = str(table_2d[row_idx][col_idx])

                        new_value = ""
                        if row_idx < len(updated_table) and col_idx < len(
                            updated_table[row_idx]
                        ):
                            new_value = str(updated_table[row_idx][col_idx])

                        # Create update if values differ
                        if old_value != new_value:
                            # Find matching change description
                            citation = ""
                            for change in changes_made:
                                if (
                                    change.get("row") == row_idx
                                    and change.get("col") == col_idx
                                ):
                                    citation = change.get("citation") or ""
                                    break

                            valid_updates.append(
                                {
                                    "row": row_idx,
                                    "column": col_idx,
                                    "new_value": new_value,
                                    "old_value": old_value,
                                    "citation": citation,
                                }
                            )

                        # Update tool progress for cell processing
                        if self.tool_manager and (
                            processed_cells % 10 == 0 or processed_cells == total_cells
                        ):
                            progress_pct = (
                                (processed_cells / total_cells * 100)
                                if total_cells > 0
                                else 100
                            )
                            self.tool_manager.update_tool(
                                tool_id=comparison_tool_id,
                                message=f"Processed {processed_cells}/{total_cells} cells ({progress_pct:.1f}%)",
                                details={
                                    "processed": processed_cells,
                                    "total": total_cells,
                                    "progress": progress_pct,
                                    "updates_found": len(valid_updates),
                                },
                            )

                # Complete the comparison tool
                if self.tool_manager:
                    self.tool_manager.complete_tool(
                        tool_id=comparison_tool_id,
                        message=f"Found {len(valid_updates)} cell updates and {len(valid_new_columns)} new columns",
                        details={
                            "updates_found": len(valid_updates),
                            "new_columns_found": len(valid_new_columns),
                            "total_processed": processed_cells,
                        },
                    )

                return {
                    "updates": valid_updates,
                    "new_columns": valid_new_columns,
                    "updated_table": updated_table,  # Include the complete updated table for column removal detection
                }
            else:
                self.logger.warning(
                    "No valid JSON object found in data application response"
                )
                return {"updates": [], "new_columns": []}

        except Exception as e:
            self.logger.error(f"Error in data application prompt: {e}")
            return {"updates": [], "new_columns": []}

    def _prompt_2_data_application_multimodal(
        self,
        table_2d: List[List[Any]],
        multimodal_files: List[types.Content],
        user_text: Optional[str],
        intention_result: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """
        Direct multimodal data application - skip data selection, process entire multimodal file with Gemini.

        Args:
            table_2d: Current table as 2D array
            multimodal_files: List of multimodal files to process
            user_text: Optional user specifications

        Returns:
            Dictionary with updates and new_columns
        """
        table_formatted = self._format_table_for_prompt(table_2d)

        # Get intention settings
        intention = (
            intention_result.get("intention", "UPDATE_IN_PLACE")
            if intention_result
            else "UPDATE_IN_PLACE"
        )

        prompt = f"""Update the current table using the attached document.

**CURRENT TABLE:**
{table_formatted}

**USER REQUEST:** {user_text or "Update table with source data"}

**UPDATE INTENTION:** {intention}"""

        # Add intention-specific instructions
        if intention == "EXTEND_TABLE":
            prompt += """

**EXTENSION MODE:** Add new columns for new time periods or data categories found in document.
- Look for new time periods (Q4 2024, FY 2025, etc.) to add as columns
- Add columns when document contains data not covered by existing table structure
- Preserve all existing data and formatting"""
        elif intention == "REPLACE_DATA":
            prompt += """

**REPLACE MODE:** Replace the entire table with filtered data from source.
- REPLACE all existing table data with the selected/filtered source data
- Use ONLY the data that was selected in prompt 1 (row_ranges or relevant_rows)
- Create a new table structure that matches the filtered source data
- Do NOT preserve existing data - completely replace it"""
        elif intention == "REFRESH_DATA":
            prompt += """

**REFRESH MODE:** Update existing cells with latest values, keep same structure.
- Update existing cells with new/current values from source
- Keep exactly the same table structure (same rows and columns)
- Do NOT add new rows or columns"""
        else:
            prompt += """

**UPDATE MODE:** Update existing cells only - do NOT add new columns.
- Focus on updating values in existing table structure
- Do not add new columns even if document has additional time periods
- Keep table dimensions the same"""

        # Add text context if available
        context_text = self.tag_metadata.get("text_context", [])
        if context_text:
            prompt += f"""

**TEXT CONTEXT FROM SLIDE:**
{context_text}
(This context helps understand what the table represents)
Update table to match the scope and purpose defined by this slide context.
"""

        prompt += f"""

**TASK FOR {intention}:**
1. Find ALL relevant data in the attached document for the requested scope
2. {"Process ALL data needed for the time range expansion" if intention == "EXTEND_TABLE" else "Update existing table values with new data"}"""

        # Add task steps based on intention
        if intention == "EXTEND_TABLE":
            prompt += """
3. **CRITICAL FOR TEMPORAL EXTENSIONS:** If user requests time range expansion (e.g., "3 years", "from X to Y"),
   use ALL available data in document that covers the requested time period
4. Add new columns for new time periods or data categories found in the document
5. Don't limit data extraction - include all rows/data points for the full requested time range"""
        else:
            prompt += """
3. Keep existing table structure - do not add new columns
4. Focus only on updating values within current time range scope"""

        prompt += """

## FORMATTING REQUIREMENTS:
- Preserve all existing formatting styles (dollar signs, commas, parentheses)
- Match existing number formats (if current table shows .56, and source has .5898, result should be .59)

## HEADERS
YOU MUST MATCH HEADER COUNTS TO COLUMN COUNTS. If there is an empty string as header, fill it in accordingly.

## Formatting
MATCH ALL TEXT AND NUMBER FORMATTING FROM CURRENT TABLE
EXAMPLES:
- Current table value: .56, source value: .5898, result: .59
- Current table value: $12,000, source value: 15000, result: $15,000
- Current table value: (5,000), source value: -7000, result: (7,000)

## CITATIONS
You must cite where you got your updated value from in the source document

**JSON OUTPUT:**
{{
  "updated_table": [
    ["Header1", "Header2", "Header3"],
    ["Row1Col1", "Row1Col2", "Row1Col3"],
    ["Row2Col1", "Row2Col2", "Row2Col3"]
  ],
  "changes_made": [
    {{
      "row": 1,
      "col": 1,
      "citation": "Page 2, Q4 2024 Revenue section"
    }}
  ]
}}
"""

        try:
            # Build Gemini content with multimodal files
            from google.genai import types

            content_parts = [types.Part.from_text(text=prompt)]
            contents = [
                types.Content(role="user", parts=content_parts)
            ] + multimodal_files  # multimodal_files already in types.Content format

            # Create LLM generation tool for streaming
            llm_tool_id = create_llm_generation_tool_id()
            if self.tool_manager:
                generation_data = create_tool_event_data(
                    get_ai_content_generation_tool(),
                    "🤖 AI processing multimodal files and generating table updates...",
                    {
                        "llm_provider": "gemini",
                        "model": "gemini-2.0-flash-exp",
                        "operation": "multimodal_table_update_generation",
                        "file_count": len(multimodal_files),
                    },
                )

                self.tool_manager.start_tool(
                    tool_id=llm_tool_id,
                    tool_name=generation_data["tool_name"],
                    message="🤖 AI processing multimodal files and generating table updates...",
                    details=generation_data["details"],
                    tool_category=generation_data["tool_category"],
                    operation_type=generation_data["operation_type"],
                    display=generation_data["display"],
                )

            # Use Gemini streaming generation
            response_text = self._stream_generate_content_gemini(contents, llm_tool_id)

            # Parse response

            # Extract JSON from response - expect object with updated_table and changes_made
            json_start = response_text.find("{")
            json_end = response_text.rfind("}") + 1

            if json_start >= 0 and json_end > json_start:
                json_str = response_text[json_start:json_end]
                # Debug log
                result = parse_json_object(json_str)

                # Get updated table and current table for comparison
                updated_table = result.get("updated_table", [])
                changes_made = result.get("changes_made", [])

                if not updated_table:
                    self.logger.warning("No updated_table found in multimodal response")
                    return {"updates": [], "new_columns": []}

                # Create cell comparison tool (processing operation)
                comparison_tool_id = create_cell_comparison_tool_id()
                if self.tool_manager:
                    comparison_data = create_tool_event_data(
                        get_cell_comparison_tool(),
                        "Comparing multimodal results with original table...",
                        {
                            "original_size": f"{len(table_2d)}x{len(table_2d[0]) if table_2d and table_2d[0] else 0}",
                            "updated_size": f"{len(updated_table)}x{len(updated_table[0]) if updated_table and updated_table[0] else 0}",
                        },
                    )

                    self.tool_manager.start_tool(
                        tool_id=comparison_tool_id,
                        tool_name=comparison_data["tool_name"],
                        message="Comparing multimodal results with original table...",
                        details=comparison_data["details"],
                        tool_category=comparison_data["tool_category"],
                        operation_type=comparison_data["operation_type"],
                        display=comparison_data["display"],
                    )

                # Compare updated table with original to generate updates (same logic as text version)
                valid_updates = []
                valid_new_columns = []
                total_cells = (
                    len(updated_table) * max(len(row) for row in updated_table)
                    if updated_table
                    else 0
                )
                processed_cells = 0

                # Check for new columns (increased width)
                orig_cols = len(table_2d[0]) if table_2d and table_2d[0] else 0
                new_cols = (
                    len(updated_table[0]) if updated_table and updated_table[0] else 0
                )

                if new_cols > orig_cols:
                    # Extract new column data
                    for col_idx in range(orig_cols, new_cols):
                        header = (
                            updated_table[0][col_idx]
                            if len(updated_table) > 0
                            else f"Column {col_idx + 1}"
                        )
                        data = []
                        for row_idx in range(1, len(updated_table)):
                            if col_idx < len(updated_table[row_idx]):
                                data.append(updated_table[row_idx][col_idx])
                            else:
                                data.append("")

                        valid_new_columns.append({"header": header, "data": data})

                # Generate updates by comparing original vs updated table
                max_rows = max(len(table_2d), len(updated_table))
                max_orig_cols = min(
                    orig_cols, new_cols
                )  # Only compare existing columns

                for row_idx in range(max_rows):
                    for col_idx in range(max_orig_cols):
                        processed_cells += 1

                        # Get original and new values
                        old_value = ""
                        if row_idx < len(table_2d) and col_idx < len(table_2d[row_idx]):
                            old_value = str(table_2d[row_idx][col_idx])

                        new_value = ""
                        if row_idx < len(updated_table) and col_idx < len(
                            updated_table[row_idx]
                        ):
                            new_value = str(updated_table[row_idx][col_idx])

                        # Create update if values differ
                        if old_value != new_value:
                            # Find matching change description
                            citation = ""
                            for change in changes_made:
                                if (
                                    change.get("row") == row_idx
                                    and change.get("col") == col_idx
                                ):
                                    citation = change.get("citation") or ""
                                    break

                            # Emit cell update progress
                            self._emit_progress(
                                EventStage.CELL_UPDATE,
                                f'Multimodal: Updating cell [{row_idx},{col_idx}]: "{old_value}" → "{new_value}"',
                                {
                                    "row": row_idx,
                                    "column": col_idx,
                                    "old_value": old_value,
                                    "new_value": new_value,
                                    "citation": citation,
                                    "change_index": len(valid_updates) + 1,
                                },
                            )

                            valid_updates.append(
                                {
                                    "row": row_idx,
                                    "column": col_idx,
                                    "new_value": new_value,
                                    "old_value": old_value,
                                    "citation": citation
                                    or "Multimodal source document",
                                }
                            )

                        # Update tool progress for cell processing
                        if self.tool_manager and (
                            processed_cells % 10 == 0 or processed_cells == total_cells
                        ):
                            progress_pct = (
                                (processed_cells / total_cells * 100)
                                if total_cells > 0
                                else 100
                            )
                            self.tool_manager.update_tool(
                                tool_id=comparison_tool_id,
                                message=f"Processed {processed_cells}/{total_cells} cells ({progress_pct:.1f}%)",
                                details={
                                    "processed": processed_cells,
                                    "total": total_cells,
                                    "progress": progress_pct,
                                    "updates_found": len(valid_updates),
                                },
                            )

                # Complete the comparison tool
                if self.tool_manager:
                    self.tool_manager.complete_tool(
                        tool_id=comparison_tool_id,
                        message=f"Found {len(valid_updates)} cell updates and {len(valid_new_columns)} new columns from multimodal processing",
                        details={
                            "updates_found": len(valid_updates),
                            "new_columns_found": len(valid_new_columns),
                            "total_processed": processed_cells,
                        },
                    )

                return {
                    "updates": valid_updates,
                    "new_columns": valid_new_columns,
                    "updated_table": updated_table,  # Include the complete updated table for column removal detection
                }
            else:
                self.logger.warning(
                    "No valid JSON object found in multimodal data application response"
                )
                return {"updates": [], "new_columns": []}

        except Exception as e:
            self.logger.error(f"Error in multimodal data application prompt: {e}")
            if self.tool_manager:
                self.tool_manager.error_tool(
                    llm_tool_id, f"Multimodal generation failed: {str(e)}"
                )
            return {"updates": [], "new_columns": []}

    def _stream_generate_content_gemini(
        self, contents: List[types.Content], llm_tool_id: str
    ) -> str:
        """
        Stream content generation using Gemini client.

        Args:
            contents: List of content objects for Gemini (includes text prompt + multimodal files)
            llm_tool_id: Tool ID for progress tracking

        Returns:
            Complete generated response text
        """
        try:
            # Get Gemini client
            client = self._get_gemini_client()

            # Create Gemini configuration
            from google.genai import types

            config = types.GenerateContentConfig(
                temperature=0,
                max_output_tokens=32000,
                safety_settings=self._get_safety_settings(),
            )

            # Stream generation with progress updates
            response_text = ""
            token_count = 0

            # Emit thinking event for reasoning
            if self.progress_callback:
                from .event_types import SSEEvent

                thinking_event = SSEEvent.create_llm_thinking(
                    "I'm analyzing your table and multimodal files to identify updates needed...",
                    is_complete=False,
                )
                self.progress_callback(thinking_event.to_dict())

            # Stream with Gemini
            for chunk in client.models.generate_content_stream(
                model="gemini-2.0-flash-exp",  # Use the latest multimodal model
                contents=contents,
                config=config,
            ):
                if chunk.candidates and chunk.candidates[0].content.parts:
                    chunk_text = chunk.text
                    response_text += chunk_text
                    token_count += 1

                    # Send LLM chunk events for incremental content
                    if self.progress_callback and len(response_text) % 50 == 0:
                        from .event_types import SSEEvent

                        chunk_event = SSEEvent.create_llm_chunk(
                            chunk_text, is_complete=False
                        )
                        self.progress_callback(chunk_event.to_dict())

                    # Update tool progress every 50 characters
                    if self.tool_manager and len(response_text) % 50 == 0:
                        preview = (
                            response_text[-150:]
                            if len(response_text) > 150
                            else response_text
                        )
                        self.tool_manager.update_tool(
                            tool_id=llm_tool_id,
                            message=f"Gemini generating... (~{token_count} tokens)",
                            details={
                                "tokens_received": token_count,
                                "preview": preview.strip(),
                                "model": "gemini-2.0-flash-exp",
                            },
                        )

            # Send final completion events
            if self.progress_callback:
                from .event_types import SSEEvent

                completion_event = SSEEvent.create_llm_chunk(
                    "",  # Empty content signals completion
                    is_complete=True,
                )
                self.progress_callback(completion_event.to_dict())

            if self.tool_manager:
                self.tool_manager.complete_tool(
                    tool_id=llm_tool_id,
                    message=f"Gemini completed multimodal analysis ({token_count} tokens)",
                    details={
                        "tokens_received": token_count,
                        "final_length": len(response_text),
                        "model": "gemini-2.0-flash-exp",
                    },
                )

            return response_text

        except Exception as e:
            self.logger.error(
                f"Error in Gemini streaming generation: {e}", exc_info=True
            )
            if self.tool_manager:
                self.tool_manager.error_tool(
                    llm_tool_id, f"Gemini streaming failed: {str(e)}"
                )
            # Send error notification
            if self.progress_callback:
                from .event_types import SSEEvent

                error_event = SSEEvent.create_llm_chunk(
                    f"Error: {str(e)}", is_complete=True
                )
                self.progress_callback(error_event.to_dict())
            raise
