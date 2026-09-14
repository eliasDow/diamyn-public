"""
Chart Post Processor - Handles date normalization, deduplication, and sorting for chart/table data.
Provides utilities to clean up data after extraction and before final output.
"""

import logging
import re
from datetime import datetime
from typing import Any, Dict, List


class ChartPostProcessor:
    """
    Post-processes chart and table data to ensure consistency:
    - Normalizes date formats
    - Removes duplicates
    - Sorts data chronologically
    """

    def __init__(self):
        self.logger = logging.getLogger(__name__)

    def process_chart_data(
        self, data: List[List[Any]], key_column: int = 0
    ) -> List[List[Any]]:
        """
        Main entry point - processes chart data for consistency.

        Args:
            data: 2D array of chart/table data
            key_column: Column index containing dates/keys (default: 0)

        Returns:
            Cleaned and sorted 2D array
        """
        if not data or len(data) <= 1:  # Empty or header only
            return data

        # Step 1: Normalize dates in all rows
        normalized_data = self._normalize_all_dates(data, key_column)

        # Step 2: Remove duplicates based on normalized dates
        deduplicated_data = self._deduplicate_rows(normalized_data, key_column)

        # Step 3: Sort chronologically
        sorted_data = self._sort_chronologically(deduplicated_data, key_column)

        return sorted_data

    def process_row_candidates(
        self, candidates: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        """
        Process row candidates from intelligent_row_adder output.

        Args:
            candidates: List of row candidate dictionaries

        Returns:
            Cleaned and sorted candidates
        """
        if not candidates:
            return candidates

        # Normalize dates in candidate data
        for candidate in candidates:
            if "data" in candidate and candidate["data"]:
                candidate["data"][0] = self.normalize_date_format(
                    str(candidate["data"][0])
                )

        # Remove duplicates
        unique_candidates = self._deduplicate_candidates(candidates)

        # Sort by date
        sorted_candidates = self._sort_candidates(unique_candidates)

        return sorted_candidates

    def normalize_date_format(self, date_str: str) -> str:
        """
        Normalize various date formats to consistent format.

        Args:
            date_str: Date string in various formats

        Returns:
            Normalized date string
        """
        if not date_str:
            return date_str

        date_str = str(date_str).strip()

        # Handle ISO format with T: 2025-03-06T00:00:00 -> 2025-03-06
        if "T" in date_str:
            base_date = date_str.split("T")[0]
            return base_date

        # Handle space format: 2025-03-06 00:00:00 -> 2025-03-06
        if " " in date_str and re.match(r"^\d{4}-\d{2}-\d{2}\s", date_str):
            base_date = date_str.split(" ")[0]
            return base_date

        # Handle MM/DD/YYYY format: 03/06/2025 -> 2025-03-06
        mm_dd_yyyy = re.match(r"^(\d{1,2})/(\d{1,2})/(\d{4})$", date_str)
        if mm_dd_yyyy:
            month, day, year = mm_dd_yyyy.groups()
            return f"{year}-{month.zfill(2)}-{day.zfill(2)}"

        # Handle other formats as needed
        # For now, return first 10 chars if it looks like YYYY-MM-DD
        if re.match(r"^\d{4}-\d{2}-\d{2}", date_str):
            return date_str[:10]

        return date_str

    def normalize_date_for_comparison(self, date_str: str) -> str:
        """
        Normalize date to YYYY-MM-DD format specifically for comparison/deduplication.
        More aggressive normalization than display format.

        Args:
            date_str: Date string in any format

        Returns:
            Normalized date string for comparison
        """
        normalized = self.normalize_date_format(date_str)

        # Further normalize for comparison - remove any remaining time components
        if len(normalized) > 10 and normalized[10] in [" ", "T", "_"]:
            normalized = normalized[:10]

        return normalized.lower()

    def _normalize_all_dates(
        self, data: List[List[Any]], key_column: int
    ) -> List[List[Any]]:
        """Normalize date formats in all rows."""
        normalized_data = []

        # Keep header as-is
        if data:
            normalized_data.append(data[0])

        # Process data rows
        for row in data[1:]:
            if row and len(row) > key_column:
                new_row = row[:]
                new_row[key_column] = self.normalize_date_format(str(row[key_column]))
                normalized_data.append(new_row)
            else:
                normalized_data.append(row)

        return normalized_data

    def _deduplicate_rows(
        self, data: List[List[Any]], key_column: int
    ) -> List[List[Any]]:
        """Remove duplicate rows based on normalized date in key column."""
        if len(data) <= 1:
            return data

        seen_dates = set()
        deduplicated = [data[0]]  # Keep header

        for row in data[1:]:
            if row and len(row) > key_column:
                normalized_key = self.normalize_date_for_comparison(
                    str(row[key_column])
                )

                if normalized_key not in seen_dates:
                    seen_dates.add(normalized_key)
                    deduplicated.append(row)
                else:
                    pass

        return deduplicated

    def _deduplicate_candidates(
        self, candidates: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        """Remove duplicate candidates based on date."""
        seen_dates = set()
        unique_candidates = []

        for candidate in candidates:
            if "data" in candidate and candidate["data"] and len(candidate["data"]) > 0:
                normalized_date = self.normalize_date_for_comparison(
                    str(candidate["data"][0])
                )

                if normalized_date not in seen_dates:
                    seen_dates.add(normalized_date)
                    unique_candidates.append(candidate)
                else:
                    pass

        return unique_candidates

    def _sort_chronologically(
        self, data: List[List[Any]], key_column: int
    ) -> List[List[Any]]:
        """Sort data chronologically by date column."""
        if len(data) <= 1:
            return data

        header = data[0]
        data_rows = data[1:]

        try:
            # Sort by parsed date
            sorted_rows = sorted(
                data_rows,
                key=lambda row: self._parse_date_for_sorting(
                    str(row[key_column]) if len(row) > key_column else ""
                ),
            )

            return [header] + sorted_rows
        except Exception as e:
            self.logger.warning(
                f"Error sorting chronologically: {e}, returning unsorted"
            )
            return data

    def _sort_candidates(
        self, candidates: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        """Sort candidates chronologically."""
        try:
            return sorted(
                candidates,
                key=lambda c: self._parse_date_for_sorting(
                    str(c["data"][0]) if c.get("data") and len(c["data"]) > 0 else ""
                ),
            )
        except Exception as e:
            self.logger.warning(f"Error sorting candidates: {e}")
            return candidates

    def _parse_date_for_sorting(self, date_str: str) -> float:
        """Parse date string to numeric value for sorting."""
        if not date_str:
            return 0.0

        # Normalize first
        normalized = self.normalize_date_format(date_str)

        try:
            # Try parsing as YYYY-MM-DD
            if re.match(r"^\d{4}-\d{2}-\d{2}", normalized):
                return datetime.strptime(normalized[:10], "%Y-%m-%d").timestamp()

            # Try extracting year for simple year comparison
            year_match = re.search(r"\d{4}", normalized)
            if year_match:
                return float(year_match.group())

            return 0.0
        except Exception:
            return 0.0

    def detect_date_format_issues(
        self, data: List[List[Any]], key_column: int = 0
    ) -> Dict[str, Any]:
        """
        Detect date format inconsistencies in data.

        Returns:
            Dictionary with format analysis
        """
        if not data or len(data) <= 1:
            return {"issues": [], "formats_found": []}

        formats_found = {}
        issues = []

        for i, row in enumerate(data[1:], 1):
            if row and len(row) > key_column:
                date_str = str(row[key_column])

                # Detect format
                if "T" in date_str:
                    format_type = "ISO with T"
                elif re.match(r"^\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}", date_str):
                    format_type = "YYYY-MM-DD HH:MM:SS"
                elif re.match(r"^\d{1,2}/\d{1,2}/\d{4}", date_str):
                    format_type = "MM/DD/YYYY"
                elif re.match(r"^\d{4}-\d{2}-\d{2}$", date_str):
                    format_type = "YYYY-MM-DD"
                else:
                    format_type = "Unknown"

                if format_type not in formats_found:
                    formats_found[format_type] = []
                formats_found[format_type].append(i)

        # Check for inconsistencies
        if len(formats_found) > 1:
            issues.append(
                {
                    "type": "multiple_date_formats",
                    "severity": "high",
                    "formats": list(formats_found.keys()),
                    "message": f"Found {len(formats_found)} different date formats",
                }
            )

        return {
            "issues": issues,
            "formats_found": formats_found,
            "needs_normalization": len(formats_found) > 1,
        }


# Integration helper functions
def post_process_intelligent_adder_results(result: Dict[str, Any]) -> Dict[str, Any]:
    """
    Post-process results from IntelligentDataAdder.

    Args:
        result: Output from IntelligentDataAdder.add_data()

    Returns:
        Cleaned result with deduplicated and sorted data
    """
    processor = ChartPostProcessor()

    # Process new_rows
    if "new_rows" in result and result["new_rows"]:
        result["new_rows"] = processor.process_row_candidates(result["new_rows"])

    # Process append_rows
    if "append_rows" in result and result["append_rows"]:
        result["append_rows"] = processor.process_row_candidates(result["append_rows"])

    # Process insert_rows
    if "insert_rows" in result and result["insert_rows"]:
        result["insert_rows"] = processor.process_row_candidates(result["insert_rows"])

    # Update statistics
    if "statistics" in result:
        total_rows = len(result.get("new_rows", []))
        result["statistics"]["rows_added"] = total_rows
        result["statistics"]["append_row_count"] = len(result.get("append_rows", []))
        result["statistics"]["insert_row_count"] = len(result.get("insert_rows", []))

    return result


def clean_chart_data(data: List[List[Any]], key_column: int = 0) -> List[List[Any]]:
    """
    Clean chart/table data by normalizing dates, removing duplicates, and sorting.

    Args:
        data: 2D array of chart/table data
        key_column: Column containing dates (default: 0)

    Returns:
        Cleaned 2D array
    """
    processor = ChartPostProcessor()
    return processor.process_chart_data(data, key_column)


def detect_and_report_date_issues(
    data: List[List[Any]], key_column: int = 0
) -> Dict[str, Any]:
    """
    Detect and report date format issues in data.

    Args:
        data: 2D array of chart/table data
        key_column: Column containing dates (default: 0)

    Returns:
        Report of date format issues
    """
    processor = ChartPostProcessor()
    return processor.detect_date_format_issues(data, key_column)
