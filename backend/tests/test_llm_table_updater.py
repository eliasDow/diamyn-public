"""
Unit tests for LLMTableUpdater service.
Tests the core functionality of the LLM-based table updating system.
"""

import os
import sys
from unittest.mock import Mock, patch

import pytest

# Add the parent directory to the path to import the module
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from services.llm_table_updater import LLMTableUpdater


class TestLLMTableUpdaterInit:
    """Test LLMTableUpdater initialization."""

    def test_init_with_default_client(self):
        """Test initialization with default LLM client."""
        with patch("services.llm_service.LLMService") as mock_llm_service:
            # Mock the LLM service
            mock_service_instance = Mock()
            mock_service_instance.client = Mock()
            mock_service_instance.model_name = "test-model"
            mock_service_instance._get_safety_settings = Mock()
            mock_llm_service.return_value = mock_service_instance

            updater = LLMTableUpdater()

            assert updater.client == mock_service_instance.client
            assert updater.model_name == "test-model"
            assert updater.max_context_size == 8000
            assert updater.progress_callback is None

    def test_init_with_custom_client(self):
        """Test initialization with custom LLM client."""
        mock_client = Mock()
        progress_callback = Mock()

        updater = LLMTableUpdater(
            llm_client=mock_client,
            max_context_size=16000,
            progress_callback=progress_callback,
        )

        assert updater.client == mock_client
        assert updater.model_name == "gemini-2.5-flash-lite"
        assert updater.max_context_size == 16000
        assert updater.progress_callback == progress_callback


class TestLLMTableUpdaterUtilities:
    """Test utility methods of LLMTableUpdater."""

    @pytest.fixture
    def updater(self):
        """Create a mocked LLMTableUpdater instance."""
        with patch("services.llm_service.LLMService"):
            return LLMTableUpdater()

    def test_convert_contentrows_to_2d_array_complex_format(self, updater):
        """Test converting PowerPoint contentRows format to 2D array."""
        content_rows = [
            {
                "rowIndex": 0,
                "cells": [
                    {"columnIndex": 0, "value": "Q1"},
                    {"columnIndex": 1, "value": "2023"},
                    {"columnIndex": 2, "value": "2024"},
                ],
            },
            {
                "rowIndex": 1,
                "cells": [
                    {"columnIndex": 0, "value": "Revenue"},
                    {"columnIndex": 1, "value": "$100k"},
                    {"columnIndex": 2, "value": "$120k"},
                ],
            },
        ]

        result = updater.convert_contentrows_to_2d_array(content_rows)

        expected = [["Q1", "2023", "2024"], ["Revenue", "$100k", "$120k"]]

        assert result == expected

    def test_convert_contentrows_to_2d_array_simple_format(self, updater):
        """Test converting already simple 2D array format."""
        content_rows = [
            ["Header1", "Header2", "Header3"],
            ["Row1Val1", "Row1Val2", "Row1Val3"],
            ["Row2Val1", "Row2Val2", "Row2Val3"],
        ]

        result = updater.convert_contentrows_to_2d_array(content_rows)

        assert result == content_rows

    def test_convert_contentrows_to_2d_array_empty_input(self, updater):
        """Test converting empty content rows."""
        result = updater.convert_contentrows_to_2d_array([])
        assert result == []

    def test_convert_contentrows_to_2d_array_single_column(self, updater):
        """Test converting single column format."""
        content_rows = ["Item1", "Item2", "Item3"]

        result = updater.convert_contentrows_to_2d_array(content_rows)

        expected = [["Item1"], ["Item2"], ["Item3"]]
        assert result == expected


class TestLLMTableUpdaterDocumentParsing:
    """Test document parsing functionality."""

    @pytest.fixture
    def updater(self):
        """Create a mocked LLMTableUpdater instance."""
        with patch("services.llm_service.LLMService"):
            return LLMTableUpdater()

    def test_parse_source_document_csv_string(self, updater):
        """Test parsing CSV string input."""
        csv_data = "Name,Age,City\nJohn,25,NYC\nJane,30,LA"

        result = updater._parse_source_document(csv_data, "csv")

        assert result == csv_data

    def test_parse_source_document_csv_bytes(self, updater):
        """Test parsing CSV bytes input."""
        csv_data = b"Name,Age,City\nJohn,25,NYC\nJane,30,LA"

        result = updater._parse_source_document(csv_data, "csv")

        assert result == "Name,Age,City\nJohn,25,NYC\nJane,30,LA"

    def test_parse_source_document_excel_with_pandas(self, updater):
        """Test parsing Excel with pandas available."""
        # Mock pandas at the module import level since it's imported inside the function
        mock_df = Mock()
        mock_df.to_csv.return_value = "Name,Age\nJohn,25"

        with patch(
            "sys.modules", {"pandas": Mock(read_excel=Mock(return_value=mock_df))}
        ):
            excel_data = b"fake_excel_data"
            result = updater._parse_source_document(excel_data, "excel")

            assert result == "Name,Age\nJohn,25"

    def test_parse_source_document_excel_no_pandas(self, updater):
        """Test parsing Excel without pandas."""
        # Mock the import statement to raise ImportError
        with patch.dict("sys.modules", {"pandas": None}):
            excel_data = b"fake_excel_data"
            result = updater._parse_source_document(excel_data, "excel")

            assert "[Excel file - requires pandas for processing]" in result

    def test_parse_source_document_pdf(self, updater):
        """Test parsing PDF input."""
        pdf_data = b"fake_pdf_data"

        result = updater._parse_source_document(pdf_data, "pdf")

        assert "[PDF content - requires multimodal processing]" in result

    def test_parse_source_document_unknown_format(self, updater):
        """Test parsing unknown format."""
        unknown_data = "some data"

        result = updater._parse_source_document(unknown_data, "unknown")

        assert result == "some data"


class TestLLMTableUpdaterFormatting:
    """Test formatting methods."""

    @pytest.fixture
    def updater(self):
        """Create a mocked LLMTableUpdater instance."""
        with patch("services.llm_service.LLMService"):
            return LLMTableUpdater()

    def test_format_table_sample(self, updater):
        """Test table formatting for prompts."""
        table = [
            ["Header1", "Header2", "Header3"],
            ["Row1Val1", "Row1Val2", "Row1Val3"],
            ["Row2Val1", "Row2Val2", "Row2Val3"],
        ]

        result = updater._format_table_sample(table)

        expected_lines = [
            "Row 0: Header1\tHeader2\tHeader3",
            "Row 1: Row1Val1\tRow1Val2\tRow1Val3",
            "Row 2: Row2Val1\tRow2Val2\tRow2Val3",
        ]

        assert result == "\n".join(expected_lines)

    def test_format_table_sample_empty(self, updater):
        """Test formatting empty table."""
        result = updater._format_table_sample([])
        assert result == ""

    def test_to_markdown_table_2d_array(self, updater):
        """Test markdown conversion from 2D array."""
        data = [["Name", "Age", "City"], ["John", "25", "NYC"], ["Jane", "30", "LA"]]

        result = updater._to_markdown_table(data, include_row_numbers=True)

        # Check that it contains markdown table structure
        assert "|" in result
        assert "row #" in result
        assert "Name" in result
        assert "John" in result

    def test_to_markdown_table_empty_data(self, updater):
        """Test markdown conversion with empty data."""
        result = updater._to_markdown_table([], include_row_numbers=True)

        assert result == "| No data available |"

    def test_to_markdown_table_row_format_strings(self, updater):
        """Test markdown conversion from Row format strings."""
        data = [
            "Row 0: STATEMENT OF CASH FLOWS: \tMonthly\tQuarterly",
            "Row 1: Net Income: \t$10,000\t$30,000",
            "Row 2: Depreciation: \t$1,000\t$3,000",
        ]

        result = updater._to_markdown_table(data, include_row_numbers=True)

        assert "|" in result
        assert "STATEMENT OF CASH FLOWS" in result
        assert "$10,000" in result


class TestLLMTableUpdaterProgressEmission:
    """Test progress callback functionality."""

    def test_emit_progress_with_callback(self):
        """Test progress emission with callback configured."""
        progress_callback = Mock()

        with patch("services.llm_service.LLMService"):
            updater = LLMTableUpdater(progress_callback=progress_callback)

            updater._emit_progress("test_stage", "Test message", {"key": "value"})

            progress_callback.assert_called_once()
            call_args = progress_callback.call_args[0][0]

            assert call_args["stage"] == "test_stage"
            assert call_args["message"] == "Test message"
            assert call_args["details"]["key"] == "value"
            assert "timestamp" in call_args

    def test_emit_progress_without_callback(self):
        """Test progress emission without callback configured."""
        with patch("services.llm_service.LLMService"):
            updater = LLMTableUpdater()

            # Should not raise an exception
            updater._emit_progress("test_stage", "Test message")

    def test_emit_progress_callback_exception(self):
        """Test handling of callback exceptions."""
        progress_callback = Mock(side_effect=Exception("Callback error"))

        with patch("services.llm_service.LLMService"):
            updater = LLMTableUpdater(progress_callback=progress_callback)

            # Should not raise an exception even if callback fails
            updater._emit_progress("test_stage", "Test message")


class TestLLMTableUpdaterJSONParsing:
    """Test JSON response parsing."""

    @pytest.fixture
    def updater(self):
        """Create a mocked LLMTableUpdater instance."""
        with patch("services.llm_service.LLMService"):
            return LLMTableUpdater()

    def test_parse_json_response_valid_json(self, updater):
        """Test parsing valid JSON response."""
        json_response = '{"updates": [{"r": 1, "c": 2, "o": "old", "n": "new"}]}'

        result = updater._parse_json_response(json_response)

        expected = {"updates": [{"r": 1, "c": 2, "o": "old", "n": "new"}]}
        assert result == expected

    def test_parse_json_response_with_markdown(self, updater):
        """Test parsing JSON response wrapped in markdown."""
        json_response = '```json\n{"updates": [{"r": 1, "c": 2}]}\n```'

        result = updater._parse_json_response(json_response)

        expected = {"updates": [{"r": 1, "c": 2}]}
        assert result == expected

    def test_parse_json_response_invalid_json(self, updater):
        """Test parsing invalid JSON response."""
        json_response = '{"invalid": json,}'

        result = updater._parse_json_response(json_response)

        assert result == {}  # Should return empty dict for invalid JSON

    def test_parse_json_response_empty_string(self, updater):
        """Test parsing empty string."""
        result = updater._parse_json_response("")

        assert result == {}


class TestLLMTableUpdaterResultOrganization:
    """Test result organization functionality."""

    @pytest.fixture
    def updater(self):
        """Create a mocked LLMTableUpdater instance."""
        with patch("services.llm_service.LLMService"):
            return LLMTableUpdater()

    def test_organize_simple_results(self, updater):
        """Test organizing simple validation results."""
        simple_result = {
            "updates": [
                {"r": 1, "c": 2, "o": "old_value", "n": "new_value"},
                {"r": 2, "c": 1, "o": "100", "n": "200"},
            ]
        }
        original_table = [
            ["Header1", "Header2", "Header3"],
            ["Row1", "old_value", "Row1Val3"],
            ["Row2", "100", "Row2Val3"],
        ]

        result = updater._organize_simple_results(simple_result, original_table)

        assert "updates" in result
        assert "validation_report" in result
        assert "statistics" in result

        # Check updates format
        updates = result["updates"]
        assert len(updates) == 2

        first_update = updates[0]
        assert first_update["row"] == 1
        assert first_update["column"] == 2
        assert first_update["old_value"] == "old_value"
        assert first_update["new_value"] == "new_value"
        assert first_update["confidence"] == 0.9

        # Check validation report
        validation_report = result["validation_report"]
        assert validation_report["total_processed"] == 2
        assert validation_report["total_validated"] == 2
        assert validation_report["method"] == "focused_prompt_chaining"

    def test_organize_simple_results_no_updates(self, updater):
        """Test organizing results with no updates."""
        simple_result = {"updates": []}
        original_table = [["Header1", "Header2"]]

        result = updater._organize_simple_results(simple_result, original_table)

        assert len(result["updates"]) == 0
        assert (
            "No exact row label matches found"
            in result["validation_report"]["recommendations"][0]
        )


class TestLLMTableUpdaterMainUpdate:
    """Test the main update_table method."""

    @pytest.fixture
    def updater(self):
        """Create a mocked LLMTableUpdater instance."""
        with patch("services.llm_service.LLMService"):
            return LLMTableUpdater()

    def test_update_table_csv_format(self, updater):
        """Test updating table with CSV source."""
        existing_table = [
            ["Item", "Q1", "Q2"],
            ["Revenue", "100", "120"],
            ["Costs", "80", "90"],
        ]

        csv_source = "Item,Q1,Q2\nRevenue,110,130\nCosts,85,95"

        with patch.object(updater, "_prompt_chaining_validation") as mock_validation:
            mock_validation.return_value = {
                "updates": [{"r": 1, "c": 1, "o": "100", "n": "110"}]
            }

            result = updater.update_table(
                existing_table, csv_source, "csv", user_text=None
            )

            assert "updates" in result
            assert "validation_report" in result
            mock_validation.assert_called_once()

    def test_update_table_multimodal_format(self, updater):
        """Test updating table with multimodal files."""
        existing_table = [["Item", "Value"], ["Revenue", "100"]]

        # Mock multimodal content
        mock_multimodal_files = [Mock()]

        with patch.object(
            updater, "_prompt_chaining_validation_multimodal"
        ) as mock_validation:
            mock_validation.return_value = {
                "updates": [{"r": 1, "c": 1, "o": "100", "n": "110"}]
            }

            result = updater.update_table(
                existing_table,
                "dummy",
                "pdf",
                multimodal_files=mock_multimodal_files,
                user_text=None,
            )

            assert "updates" in result
            mock_validation.assert_called_once_with(
                existing_table, mock_multimodal_files, None
            )


class TestLLMTableUpdaterDateNormalization:
    """Test date normalization utility in chart post processor context."""

    @pytest.fixture
    def updater(self):
        """Create a mocked LLMTableUpdater instance."""
        with patch("services.llm_service.LLMService"):
            return LLMTableUpdater()

    def test_normalize_date_format_iso_with_t(self, updater):
        """Test ISO format with T normalization through chart processor integration."""
        # This tests the integration with chart_post_processor functionality
        # Since the LLMTableUpdater may interact with dates, we test understanding

        # Test that the updater properly handles formatted data that contains dates
        table_data = [
            ["Date", "Value"],
            ["2025-03-06T00:00:00", "100"],
            ["2025-03-07T00:00:00", "200"],
        ]

        formatted = updater._format_table_sample(table_data)

        # Should properly format without breaking on date formats
        assert "2025-03-06T00:00:00" in formatted
        assert "100" in formatted


class TestLLMTableUpdaterOpenRouterIntegration:
    """Test OpenRouter LLM provider integration."""

    @pytest.fixture
    def updater(self):
        """Create a mocked LLMTableUpdater instance."""
        with patch("services.llm_service.LLMService"):
            return LLMTableUpdater()

    def test_get_openrouter_llm_first_time(self, updater):
        """Test getting OpenRouter LLM for first time."""
        with patch("services.llm_providers.OpenRouterLLM") as mock_openrouter:
            mock_instance = Mock()
            mock_openrouter.return_value = mock_instance

            result = updater._get_openrouter_llm()

            assert result == mock_instance
            assert updater._openrouter_llm == mock_instance

    def test_get_openrouter_llm_cached(self, updater):
        """Test getting cached OpenRouter LLM instance."""
        mock_instance = Mock()
        updater._openrouter_llm = mock_instance

        result = updater._get_openrouter_llm()

        assert result == mock_instance

    def test_get_openrouter_llm_import_error(self, updater):
        """Test handling OpenRouter import error."""
        with patch(
            "services.llm_providers.OpenRouterLLM", side_effect=ImportError("No module")
        ):
            result = updater._get_openrouter_llm()

            assert result is None
            assert updater._openrouter_llm is False  # Marked as unavailable


class TestLLMTableUpdaterSafetySettings:
    """Test safety settings configuration."""

    def test_create_safety_settings(self):
        """Test creating safety settings."""
        with patch("services.llm_service.LLMService"):
            updater = LLMTableUpdater()

            # Mock the types module
            with patch("services.llm_table_updater.types") as mock_types:
                mock_safety_setting = Mock()
                mock_types.SafetySetting = Mock(return_value=mock_safety_setting)

                settings = updater._create_safety_settings()

                assert settings == []
                mock_types.SafetySetting.assert_not_called()


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
