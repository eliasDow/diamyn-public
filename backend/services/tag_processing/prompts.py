"""Shape-specific prompt builders. Keep model instructions separate from orchestration."""

import json
from typing import Any, Dict, List, Optional


def build_chart_format_correction_prompt(
    shape_data: Dict[str, Any], file_text_content: str
) -> str:
    """Build a correction prompt when Gemini returns JSON instead of CSV."""
    series_data = shape_data.get("series", [])
    chart_series_names = (
        [s.get("name", f"Series {i}") for i, s in enumerate(series_data)]
        if series_data
        else []
    )

    return f"""IMPORTANT: Your previous response was in JSON format. That is NOT acceptable.

You MUST respond in PLAIN TEXT CSV format. NOT JSON.

=== CORRECT FORMAT (copy this structure exactly) ===
rowCount:3
schema:Category,{",".join(chart_series_names)}
data:
9/4/2025,91.76,681027055
9/3/2025,75.5,694883812
9/2/2025,90.93,685816437

=== WRONG FORMAT (DO NOT USE) ===
{{"rowCount":3,"schema":"...","data":[...]}}

Source data:
{file_text_content[:2000]}

Return the data using the CORRECT FORMAT above. Start your response with "rowCount:" immediately."""


def build_chart_continuation_prompt(
    shape_data: Dict[str, Any], selected_option: str, file_text_content: str
) -> str:
    """Build a prompt to continue chart update with user's selected option."""
    series_data = shape_data.get("series", [])
    content_rows = shape_data.get("contentRows", [])

    chart_series_names = (
        [s.get("name", f"Series {i}") for i, s in enumerate(series_data)]
        if series_data
        else []
    )
    source_row_count = (
        len(file_text_content.split("\n")) - 1 if file_text_content else 0
    )

    # Build chart data preview
    chart_preview = ""
    if content_rows and len(content_rows) > 0:
        preview_rows = content_rows[: min(5, len(content_rows))]
        chart_preview = "\n".join(
            [",".join(str(cell) for cell in row) for row in preview_rows]
        )
        chart_row_count = len(content_rows) - 1
        if len(content_rows) > 5:
            chart_preview += f"\n... ({chart_row_count} total data rows)"

    prompt = f"""You are a chart data assistant. The user has answered your clarifying question.

USER'S CHOICE: {selected_option}

CURRENT CHART:
- Series: {chart_series_names}
- Preview:
{chart_preview}

SOURCE FILE:
- Data rows: {source_row_count}
- Content:
{file_text_content}

Based on the user's choice "{selected_option}", return the chart data in PLAIN TEXT CSV format.

=== REQUIRED OUTPUT FORMAT (PLAIN TEXT, NOT JSON) ===
rowCount:<number of data rows>
schema:Category,{",".join(chart_series_names)}
data:
value1,value2,value3
value1,value2,value3
...

=== STRICT RULES ===
1. First line MUST be exactly: rowCount:<number>
2. Second line MUST be exactly: schema:<column names comma-separated>
3. Third line MUST be exactly: data:
4. Remaining lines: one CSV row per line (comma-separated values)
5. Numbers: use integers (5 not 5.0), no thousands separators (681027055 not 681,027,055)

=== ABSOLUTELY FORBIDDEN ===
- NO JSON format (no curly braces {{}}, no square brackets [], no quotes around keys)
- NO markdown code blocks (no ```)
- NO explanatory text before or after the data
- NO "rowCount" as a JSON key - it must be rowCount:123 format

=== EXAMPLE OF CORRECT OUTPUT ===
rowCount:3
schema:Category,Close,Volume
data:
9/4/2025,91.76,681027055
9/3/2025,75.5,694883812
9/2/2025,90.93,685816437

Your response MUST start with the literal text "rowCount:" followed by a number. Nothing else."""

    return prompt


def build_chart_shape_prompt(
    shape: Dict[str, Any],
    tag_name: str,
    slide_metadata: Dict[str, Any],
    user_text: Optional[str],
    has_files: bool,
    file_text_content: Optional[str] = None,
) -> str:
    """Build specialized prompt for chart shapes.

    Gives Gemini intelligence to:
    1. Analyze the chart data and source file
    2. Ask clarifying questions when the user's intent is ambiguous
    3. Return the complete updated chart data when intent is clear
    """
    # Get chart structure info
    series_data = shape.get("series", [])
    content_rows = shape.get("contentRows", [])

    # Extract the series names the chart actually uses
    chart_series_names = (
        [s.get("name", f"Series {i}") for i, s in enumerate(series_data)]
        if series_data
        else []
    )

    # Count source data rows and chart data rows
    source_row_count = (
        len(file_text_content.split("\n")) - 1 if file_text_content else 0
    )  # -1 for header
    chart_row_count = len(content_rows) - 1 if content_rows else 0  # -1 for header

    # Build chart data preview (first few rows)
    chart_preview = ""
    if content_rows and len(content_rows) > 0:
        preview_rows = content_rows[: min(5, len(content_rows))]
        chart_preview = "\n".join(
            [",".join(str(cell) for cell in row) for row in preview_rows]
        )
        if len(content_rows) > 5:
            chart_preview += f"\n... ({chart_row_count} total data rows)"

    # Extract the chart's current category order (first column, skip header)
    chart_categories = []
    if content_rows and len(content_rows) > 1:
        for row in content_rows[1:]:
            if not row:
                continue
            if isinstance(row, dict) and "cells" in row:
                cells = row.get("cells", [])
                if cells:
                    sorted_cells = sorted(cells, key=lambda x: x.get("columnIndex", 0))
                    chart_categories.append(str(sorted_cells[0].get("value", "")))
            elif isinstance(row, (list, tuple)) and len(row) > 0:
                chart_categories.append(str(row[0]))

    prompt = f"""You are a chart data assistant. Analyze the chart and source data to determine how to update the chart.

CURRENT CHART:
- Series: {chart_series_names}
- Data rows: {chart_row_count}
- Category order: {chart_categories if chart_categories else "unknown"}
- Preview:
{chart_preview}

SOURCE FILE:
- Data rows: {source_row_count}
- Content:
{file_text_content if file_text_content else "No source data provided"}

{"USER REQUEST: " + user_text if user_text else ""}

DECISION PROCESS:
1. If the user's intent is CLEAR (e.g., "update with latest data", "replace all data", "add Q4 data"):
   → Return the chart data directly using the DATA FORMAT below.

2. If the user's intent is AMBIGUOUS or you need clarification (e.g., the source has different time periods than the chart, or it's unclear whether to replace vs. add data):
   → Return a QUESTION to clarify before proceeding.

QUESTION FORMAT (use when clarification needed):
QUESTION: <your question here>
OPTIONS:
- <option 1 label>: <brief description>
- <option 2 label>: <brief description>
- <option 3 label>: <brief description> (optional)

Example question:
QUESTION: The source file has data from 2025, but the chart shows 2024 data. How should I update the chart?
OPTIONS:
- Replace all: Remove 2024 data and use only 2025 data
- Add to end: Keep 2024 data and append 2025 data after it
- Merge by date: Combine both datasets, sorted by date

DATA FORMAT (use when intent is clear):
rowCount:<number of data rows>
schema:Category,{",".join(chart_series_names)}
data:
value1,value2,value3
value1,value2,value3
...

DATA RULES:
- Line 1 MUST be: rowCount:<number> (the exact number of data rows you're returning)
- Line 2 MUST be: schema:<columns> (Category first, then series names comma-separated)
- Line 3 MUST be: data:
- Lines 4+: One data row per line, values comma-separated
- Use integers where possible (5 not 5.0)
- Remove thousands separators from numbers (e.g., "681,027,055" becomes 681027055)

DATA ORDERING:
- IMPORTANT: Return data rows in the SAME order as the current chart's category order.
- If the source file has categories in a different order than the chart, reorder to match the chart.
- If adding new categories not in the chart, place them where they logically fit (e.g., chronologically).
- If the ordering conflict is ambiguous and the user hasn't specified a preference, ask a QUESTION with options for chart order vs. source order.

CRITICAL FORMAT REQUIREMENTS:
- NEVER use JSON format. No curly braces {{}}, no square brackets [], no quotes around values.
- NEVER wrap response in markdown code blocks (```).
- ALWAYS use plain CSV-style text format as shown above.
- Your response MUST start with either "QUESTION:" or "rowCount:" - no exceptions.

WHEN TO ASK A QUESTION:
- Source and chart have overlapping but different date ranges
- Source has more/fewer rows and it's unclear if that's intentional
- Source columns don't exactly match chart series names
- No user instruction provided and multiple valid interpretations exist
- Source data categories are in a significantly different order than the chart and it's unclear which ordering the user wants

WHEN NOT TO ASK A QUESTION:
- User explicitly says "replace", "update", "refresh", "use new data"
- Source data is clearly a newer version of the same dataset
- Column names match exactly and row counts are similar
- Source data has the same categories in a different order - just match the chart's existing order

Your response must start with either "QUESTION:" or "rowCount:" - nothing before it."""

    return prompt


def build_table_shape_prompt(
    shape: Dict[str, Any],
    tag_name: str,
    slide_metadata: Dict[str, Any],
    user_text: Optional[str],
    has_files: bool,
    file_text_content: Optional[str] = None,
) -> str:
    """Build specialized prompt for table shapes."""
    return f"""You are a table data assistant. Update table cells with accurate data from reference files.

TABLE DATA: {json.dumps(shape.get("contentRows", []), indent=2)}

Return JSON with updated suggestions array."""


def build_text_shape_prompt(
    shape: Dict[str, Any],
    tag_name: str,
    slide_metadata: Dict[str, Any],
    user_text: Optional[str],
    has_files: bool,
    file_text_content: Optional[str] = None,
    text_context: Optional[List[Dict[str, Any]]] = None,
) -> str:
    """Build specialized prompt for text shapes."""
    prompt = f"""You are a text content updater. Update text content with accurate data and metrics from the provided source data.

TASK: Update the text content below using the source data provided. Ensure all metrics, percentages, dollar amounts, and factual claims are accurate and based on the source data.

CURRENT TEXT DATA: {shape.get("content")}"""

    # Add context from other text shapes on the same slide
    if (
        text_context and len(text_context) > 1
    ):  # Only add if there are other text shapes
        current_shape_id = shape.get("shapeId")
        prompt += """

OTHER TEXT SHAPES ON SAME SLIDE (for context):"""
        for ctx_shape in text_context:
            if ctx_shape.get("shapeId") != current_shape_id:
                content = ctx_shape.get("content", "")
                if content.strip():  # Only include non-empty content
                    prompt += f"""
- "{content.strip()}\""""

    if user_text:
        prompt += f"""

USER INSTRUCTIONS: {user_text}"""

    if file_text_content:
        prompt += f"""

SOURCE DATA:
{file_text_content}"""

    prompt += """

INSTRUCTIONS:
- Replace outdated or placeholder metrics with accurate values from the source data
- Update financial figures, percentages, growth rates, and KPIs based on source data
- Use the context from other text shapes to understand relationships (e.g., "$675K" might relate to "Quarterly Revenue")
- Maintain the writing style and tone of the original text
- Ensure all numbers and claims are factually correct and traceable to the source data
- If source data conflicts with current text, prioritize the source data
- Keep the same text structure and formatting
- If there is no updatable text, do not return updates.

Return JSON output:
{{
    "oldValue": "original text content",
    "value": "updated text content with accurate metrics",
    "citation": "source reference or data used for update"
}}"""

    return prompt


def build_combined_text_prompt(
    text_shapes: List[Dict[str, Any]],
    user_text: Optional[str],
    file_text_content: Optional[str],
) -> str:
    """Build specialized prompt for processing multiple text shapes together."""
    prompt = """You are a text content updater. Update multiple related text elements together with accurate data and metrics from the provided source data.

TASK: Update all text content below as a cohesive unit, maintaining relationships between elements. Each text element has a Shape ID that must be preserved.

CURRENT TEXT ELEMENTS:"""

    # Add all text shapes with their IDs
    for i, shape in enumerate(text_shapes):
        shape_id = shape.get("shapeId", "unknown")
        content = shape.get("content", "")
        prompt += f"""
[Shape {shape_id}]: "{content}\""""

    if user_text:
        prompt += f"""

USER INSTRUCTIONS: {user_text}"""

    if file_text_content:
        prompt += f"""

SOURCE DATA:
{file_text_content}"""

    prompt += """

INSTRUCTIONS:
- Update text elements together as a cohesive unit (e.g., update "$675K" AND "+68%" together when updating revenue)
- Replace outdated or placeholder metrics with accurate values from the source data
- Maintain relationships between related metrics (revenue amount, growth percentage, etc.)
- Update financial figures, percentages, growth rates, and KPIs based on source data
- Preserve the writing style and tone of the original text
- Ensure all numbers and claims are factually correct and traceable to the source data
- If source data conflicts with current text, prioritize the source data
- Keep the same text structure and formatting for each element
- If a text element doesn't need updating, return it unchanged

Return JSON output with updates for each Shape ID:
{
    "updates": [
        {
            "shapeId": 1,
            "oldValue": "original text content",
            "value": "updated text content with accurate metrics",
            "citation": "source reference or data used for update"
        }
    ]
}"""

    return prompt
