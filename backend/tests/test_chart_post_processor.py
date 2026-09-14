"""
Unit tests for ChartPostProcessor service.
Tests the date normalization, deduplication, and sorting functionality.
"""

import os
import sys
from unittest.mock import patch

import pytest

# Add the parent directory to the path to import the module
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from services.chart_post_processor import (
    ChartPostProcessor,
    clean_chart_data,
    detect_and_report_date_issues,
    post_process_intelligent_adder_results,
)


class TestChartPostProcessorInit:
    """Test ChartPostProcessor initialization."""

    def test_initialization(self):
        """Test basic initialization."""
        processor = ChartPostProcessor()

        assert processor.logger is not None
        assert hasattr(processor, "logger")


class TestChartPostProcessorDateNormalization:
    """Test date normalization functionality."""

    @pytest.fixture
    def processor(self):
        """Create a ChartPostProcessor instance."""
        return ChartPostProcessor()

    def test_normalize_date_format_iso_with_t(self, processor):
        """Test normalizing ISO format with T separator."""
        date_str = "2025-03-06T00:00:00"
        result = processor.normalize_date_format(date_str)

        assert result == "2025-03-06"

    def test_normalize_date_format_iso_with_time(self, processor):
        """Test normalizing ISO format with space separator."""
        date_str = "2025-03-06 14:30:45"
        result = processor.normalize_date_format(date_str)

        assert result == "2025-03-06"

    def test_normalize_date_format_mm_dd_yyyy(self, processor):
        """Test normalizing MM/DD/YYYY format."""
        date_str = "03/06/2025"
        result = processor.normalize_date_format(date_str)

        assert result == "2025-03-06"

    def test_normalize_date_format_single_digit_month_day(self, processor):
        """Test normalizing MM/DD/YYYY with single digits."""
        date_str = "3/6/2025"
        result = processor.normalize_date_format(date_str)

        assert result == "2025-03-06"

    def test_normalize_date_format_already_normalized(self, processor):
        """Test normalizing already correct YYYY-MM-DD format."""
        date_str = "2025-03-06"
        result = processor.normalize_date_format(date_str)

        assert result == "2025-03-06"

    def test_normalize_date_format_with_extra_content(self, processor):
        """Test normalizing date with extra timestamp content."""
        date_str = "2025-03-06T12:34:56.789Z"
        result = processor.normalize_date_format(date_str)

        assert result == "2025-03-06"

    def test_normalize_date_format_empty_string(self, processor):
        """Test normalizing empty string."""
        result = processor.normalize_date_format("")

        assert result == ""

    def test_normalize_date_format_none(self, processor):
        """Test normalizing None value."""
        result = processor.normalize_date_format(None)

        assert result is None

    def test_normalize_date_format_invalid_format(self, processor):
        """Test normalizing invalid date format."""
        date_str = "invalid-date"
        result = processor.normalize_date_format(date_str)

        assert result == "invalid-date"  # Should return as-is


class TestChartPostProcessorDateComparison:
    """Test date comparison/normalization functionality."""

    @pytest.fixture
    def processor(self):
        """Create a ChartPostProcessor instance."""
        return ChartPostProcessor()

    def test_normalize_date_for_comparison(self, processor):
        """Test normalizing date for comparison purposes."""
        date_str = "2025-03-06T12:34:56"
        result = processor.normalize_date_for_comparison(date_str)

        assert result == "2025-03-06"

    def test_normalize_date_for_comparison_with_underscore(self, processor):
        """Test normalizing date with underscore separator."""
        date_str = "2025-03-06_12:34:56"
        result = processor.normalize_date_for_comparison(date_str)

        assert result == "2025-03-06"

    def test_normalize_date_for_comparison_case_insensitive(self, processor):
        """Test that comparison normalization is case insensitive."""
        date_str = "2025-03-06T12:34:56Z"
        result = processor.normalize_date_for_comparison(date_str)

        assert result == "2025-03-06"  # Should be lowercase


class TestChartPostProcessorDeduplication:
    """Test data deduplication functionality."""

    @pytest.fixture
    def processor(self):
        """Create a ChartPostProcessor instance."""
        return ChartPostProcessor()

    def test_deduplicate_rows_no_duplicates(self, processor):
        """Test deduplication with no duplicates."""
        data = [
            ["Date", "Value"],
            ["2025-01-01", "100"],
            ["2025-01-02", "200"],
            ["2025-01-03", "300"],
        ]

        result = processor._deduplicate_rows(data, 0)

        assert len(result) == 4  # Header + 3 data rows
        assert result == data

    def test_deduplicate_rows_with_duplicates(self, processor):
        """Test deduplication with actual duplicates."""
        data = [
            ["Date", "Value"],
            ["2025-01-01", "100"],
            ["2025-01-01T00:00:00", "150"],  # Same date, different format
            ["2025-01-02", "200"],
            ["01/01/2025", "175"],  # Same date, different format
        ]

        result = processor._deduplicate_rows(data, 0)

        assert len(result) == 3  # Header + 2 unique dates
        assert result[0] == ["Date", "Value"]  # Header preserved
        assert len([row for row in result[1:] if "2025-01-01" in str(row[0])]) == 1

    def test_deduplicate_rows_empty_data(self, processor):
        """Test deduplication with empty data."""
        result = processor._deduplicate_rows([], 0)

        assert result == []

    def test_deduplicate_rows_header_only(self, processor):
        """Test deduplication with header only."""
        data = [["Date", "Value"]]

        result = processor._deduplicate_rows(data, 0)

        assert result == data

    def test_deduplicate_candidates(self, processor):
        """Test deduplication of row candidates."""
        candidates = [
            {"data": ["2025-01-01", "100"], "confidence": 0.9},
            {"data": ["2025-01-01T00:00:00", "150"], "confidence": 0.8},
            {"data": ["2025-01-02", "200"], "confidence": 0.9},
            {"data": ["01/01/2025", "175"], "confidence": 0.7},
        ]

        result = processor._deduplicate_candidates(candidates)

        assert len(result) == 2  # Only 2 unique dates

    def test_deduplicate_candidates_empty(self, processor):
        """Test deduplication of empty candidates."""
        result = processor._deduplicate_candidates([])

        assert result == []


class TestChartPostProcessorSorting:
    """Test chronological sorting functionality."""

    @pytest.fixture
    def processor(self):
        """Create a ChartPostProcessor instance."""
        return ChartPostProcessor()

    def test_sort_chronologically(self, processor):
        """Test sorting data chronologically."""
        data = [
            ["Date", "Value"],
            ["2025-01-03", "300"],
            ["2025-01-01", "100"],
            ["2025-01-02", "200"],
        ]

        result = processor._sort_chronologically(data, 0)

        assert result[0] == ["Date", "Value"]  # Header preserved
        assert result[1][0] == "2025-01-01"
        assert result[2][0] == "2025-01-02"
        assert result[3][0] == "2025-01-03"

    def test_sort_chronologically_mixed_formats(self, processor):
        """Test sorting with mixed date formats."""
        data = [
            ["Date", "Value"],
            ["03/01/2025", "300"],
            ["2025-01-01T00:00:00", "100"],
            ["2025-01-02", "200"],
        ]

        result = processor._sort_chronologically(data, 0)

        assert len(result) == 4  # Header + 3 data rows
        # Should be sorted chronologically regardless of format

    def test_sort_chronologically_empty_data(self, processor):
        """Test sorting empty data."""
        result = processor._sort_chronologically([], 0)

        assert result == []

    def test_sort_chronologically_header_only(self, processor):
        """Test sorting with header only."""
        data = [["Date", "Value"]]

        result = processor._sort_chronologically(data, 0)

        assert result == data

    def test_sort_candidates(self, processor):
        """Test sorting candidates chronologically."""
        candidates = [
            {"data": ["2025-01-03", "300"]},
            {"data": ["2025-01-01", "100"]},
            {"data": ["2025-01-02", "200"]},
        ]

        result = processor._sort_candidates(candidates)

        assert result[0]["data"][0] == "2025-01-01"
        assert result[1]["data"][0] == "2025-01-02"
        assert result[2]["data"][0] == "2025-01-03"

    def test_sort_candidates_error_handling(self, processor):
        """Test sorting candidates with error handling."""
        candidates = [
            {"data": ["invalid-date", "300"]},
            {"data": ["2025-01-01", "100"]},
        ]

        # Should not raise an exception
        result = processor._sort_candidates(candidates)

        assert len(result) == 2  # Both candidates preserved


class TestChartPostProcessorDateParsing:
    """Test date parsing for sorting."""

    @pytest.fixture
    def processor(self):
        """Create a ChartPostProcessor instance."""
        return ChartPostProcessor()

    def test_parse_date_for_sorting_valid_date(self, processor):
        """Test parsing valid YYYY-MM-DD date."""
        date_str = "2025-01-15"
        result = processor._parse_date_for_sorting(date_str)

        assert isinstance(result, float)
        assert result > 0

    def test_parse_date_for_sorting_iso_format(self, processor):
        """Test parsing ISO format date."""
        date_str = "2025-01-15T12:30:45"
        result = processor._parse_date_for_sorting(date_str)

        assert isinstance(result, float)
        assert result > 0

    def test_parse_date_for_sorting_year_only(self, processor):
        """Test parsing date with year extraction."""
        date_str = "Year 2025 Report"
        result = processor._parse_date_for_sorting(date_str)

        assert result == 2025.0

    def test_parse_date_for_sorting_empty_string(self, processor):
        """Test parsing empty date string."""
        result = processor._parse_date_for_sorting("")

        assert result == 0.0

    def test_parse_date_for_sorting_invalid_date(self, processor):
        """Test parsing invalid date string."""
        result = processor._parse_date_for_sorting("not-a-date")

        assert result == 0.0


class TestChartPostProcessorMainMethods:
    """Test main processing methods."""

    @pytest.fixture
    def processor(self):
        """Create a ChartPostProcessor instance."""
        return ChartPostProcessor()

    def test_process_chart_data_full_pipeline(self, processor):
        """Test full chart data processing pipeline."""
        data = [
            ["Date", "Value", "Category"],
            ["2025-01-03T00:00:00", "300", "A"],
            ["01/01/2025", "100", "B"],
            ["2025-01-01T12:00:00", "150", "C"],  # Duplicate date
            ["2025-01-02", "200", "D"],
        ]

        result = processor.process_chart_data(data, 0)

        # Should normalize, deduplicate, and sort
        assert len(result) == 4  # Header + 3 unique dates (one duplicate removed)
        assert result[0] == ["Date", "Value", "Category"]  # Header preserved

        # Should be sorted chronologically
        dates = [row[0] for row in result[1:]]
        assert "2025-01-01" in dates[0]  # First should be Jan 1
        assert "2025-01-02" in dates[1]  # Second should be Jan 2
        assert "2025-01-03" in dates[2]  # Third should be Jan 3

    def test_process_chart_data_empty_input(self, processor):
        """Test processing empty chart data."""
        result = processor.process_chart_data([], 0)

        assert result == []

    def test_process_chart_data_header_only(self, processor):
        """Test processing chart data with header only."""
        data = [["Date", "Value"]]

        result = processor.process_chart_data(data, 0)

        assert result == data

    def test_process_row_candidates(self, processor):
        """Test processing row candidates."""
        candidates = [
            {"data": ["2025-01-03T00:00:00", "300"], "confidence": 0.9},
            {"data": ["01/01/2025", "100"], "confidence": 0.8},
            {"data": ["2025-01-02", "200"], "confidence": 0.7},
        ]

        result = processor.process_row_candidates(candidates)

        assert len(result) == 3
        # Should normalize dates
        assert result[0]["data"][0] == "2025-01-01"  # Sorted first
        assert result[1]["data"][0] == "2025-01-02"  # Sorted second
        assert result[2]["data"][0] == "2025-01-03"  # Sorted third

    def test_process_row_candidates_empty(self, processor):
        """Test processing empty row candidates."""
        result = processor.process_row_candidates([])

        assert result == []


class TestChartPostProcessorDateFormatDetection:
    """Test date format issue detection."""

    @pytest.fixture
    def processor(self):
        """Create a ChartPostProcessor instance."""
        return ChartPostProcessor()

    def test_detect_date_format_issues_consistent_format(self, processor):
        """Test detection with consistent date format."""
        data = [
            ["Date", "Value"],
            ["2025-01-01", "100"],
            ["2025-01-02", "200"],
            ["2025-01-03", "300"],
        ]

        result = processor.detect_date_format_issues(data, 0)

        assert len(result["issues"]) == 0
        assert len(result["formats_found"]) == 1
        assert "YYYY-MM-DD" in result["formats_found"]
        assert result["needs_normalization"] is False

    def test_detect_date_format_issues_mixed_formats(self, processor):
        """Test detection with mixed date formats."""
        data = [
            ["Date", "Value"],
            ["2025-01-01", "100"],
            ["01/02/2025", "200"],
            ["2025-01-03T12:00:00", "300"],
        ]

        result = processor.detect_date_format_issues(data, 0)

        assert len(result["issues"]) == 1
        assert result["issues"][0]["type"] == "multiple_date_formats"
        assert result["issues"][0]["severity"] == "high"
        assert len(result["formats_found"]) > 1
        assert result["needs_normalization"] is True

    def test_detect_date_format_issues_empty_data(self, processor):
        """Test detection with empty data."""
        result = processor.detect_date_format_issues([], 0)

        assert result["issues"] == []
        assert result["formats_found"] == []

    def test_detect_date_format_issues_various_formats(self, processor):
        """Test detection of various date formats."""
        data = [
            ["Date", "Value"],
            ["2025-01-01", "100"],  # YYYY-MM-DD
            ["2025-01-02 14:30:00", "200"],  # YYYY-MM-DD HH:MM:SS
            ["2025-01-03T12:00:00", "300"],  # ISO with T
            ["01/04/2025", "400"],  # MM/DD/YYYY
            ["random-string", "500"],  # Unknown
        ]

        result = processor.detect_date_format_issues(data, 0)

        assert len(result["issues"]) == 1
        assert result["issues"][0]["type"] == "multiple_date_formats"
        formats = result["formats_found"].keys()
        assert "YYYY-MM-DD" in formats
        assert "YYYY-MM-DD HH:MM:SS" in formats
        assert "ISO with T" in formats
        assert "MM/DD/YYYY" in formats
        assert "Unknown" in formats


class TestChartPostProcessorHelperFunctions:
    """Test module-level helper functions."""

    def test_post_process_intelligent_adder_results(self):
        """Test post-processing intelligent adder results."""
        input_result = {
            "new_rows": [
                {"data": ["2025-01-03T00:00:00", "300"], "confidence": 0.9},
                {"data": ["01/01/2025", "100"], "confidence": 0.8},
            ],
            "append_rows": [{"data": ["2025-01-02", "200"], "confidence": 0.7}],
            "statistics": {},
        }

        result = post_process_intelligent_adder_results(input_result)

        # Check that rows were processed
        assert len(result["new_rows"]) == 2
        assert len(result["append_rows"]) == 1

        # Check that statistics were updated
        assert "rows_added" in result["statistics"]
        assert "append_row_count" in result["statistics"]
        assert result["statistics"]["rows_added"] == 2
        assert result["statistics"]["append_row_count"] == 1

    def test_clean_chart_data_helper(self):
        """Test clean_chart_data helper function."""
        data = [
            ["Date", "Value"],
            ["2025-01-03T00:00:00", "300"],
            ["01/01/2025", "100"],
            ["2025-01-02", "200"],
        ]

        result = clean_chart_data(data, 0)

        assert len(result) == 4  # Header + 3 data rows
        assert result[0] == ["Date", "Value"]  # Header preserved

        # Should be sorted chronologically
        dates = [row[0] for row in result[1:]]
        assert "2025-01-01" in dates[0]

    def test_detect_and_report_date_issues_helper(self):
        """Test detect_and_report_date_issues helper function."""
        data = [["Date", "Value"], ["2025-01-01", "100"], ["01/02/2025", "200"]]

        result = detect_and_report_date_issues(data, 0)

        assert "issues" in result
        assert "formats_found" in result
        assert "needs_normalization" in result
        assert result["needs_normalization"] is True  # Mixed formats


class TestChartPostProcessorEdgeCases:
    """Test edge cases and error handling."""

    @pytest.fixture
    def processor(self):
        """Create a ChartPostProcessor instance."""
        return ChartPostProcessor()

    def test_process_chart_data_malformed_rows(self, processor):
        """Test processing chart data with malformed rows."""
        data = [
            ["Date", "Value"],
            ["2025-01-01"],  # Missing value
            [],  # Empty row
            ["2025-01-02", "200", "extra_column"],  # Extra column
            ["2025-01-03", "300"],
        ]

        # Should not raise an exception
        result = processor.process_chart_data(data, 0)

        assert len(result) >= 1  # At least header

    def test_normalize_date_format_numeric_input(self, processor):
        """Test normalizing numeric date input."""
        result = processor.normalize_date_format(20250106)

        assert result == "20250106"  # Should convert to string

    def test_parse_date_for_sorting_exception_handling(self, processor):
        """Test date parsing with exception handling."""
        # Mock the datetime module to raise ValueError
        with patch("services.chart_post_processor.datetime") as mock_datetime:
            mock_datetime.strptime.side_effect = ValueError("Invalid date")
            result = processor._parse_date_for_sorting("2025-01-01")

            # Should fall back gracefully
            assert result == 0.0

    def test_sort_chronologically_exception_handling(self, processor):
        """Test chronological sorting with exception handling."""
        data = [["Date", "Value"], ["invalid-date-1", "100"], ["invalid-date-2", "200"]]

        # Mock _parse_date_for_sorting to raise an exception
        with patch.object(
            processor, "_parse_date_for_sorting", side_effect=Exception("Parse error")
        ):
            result = processor._sort_chronologically(data, 0)

            # Should return original data when sorting fails
            assert result == data


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
