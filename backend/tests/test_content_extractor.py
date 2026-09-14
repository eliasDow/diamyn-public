"""Tests for the ContentExtractor service."""

from unittest.mock import Mock

from services.content_extractor import ContentExtractor


class MockLLMResponse:
    """Mock LLM response object."""

    def __init__(self, text):
        self.text = text


class TestContentExtractor:
    """Test cases for ContentExtractor with LLM-guided extraction."""

    def setup_method(self):
        """Set up test fixtures."""
        self.extractor = ContentExtractor()
        self.mock_client = Mock()

    def _setup_llm_response(
        self,
        relevant_sheets=None,
        relevant_columns=None,
        relevant_rows=None,
        reasoning="Test",
    ):
        """Helper to set up mock LLM response."""
        import json

        response_data = {
            "relevant_sheets": relevant_sheets or [],
            "relevant_columns": relevant_columns or [],
            "relevant_rows": relevant_rows or [],
            "reasoning": reasoning,
        }
        self.mock_client.models.generate_content.return_value = MockLLMResponse(
            json.dumps(response_data)
        )

    def test_extract_relevant_content_with_llm_guidance(self):
        """Test that LLM-guided extraction works correctly."""
        file_content = """Category,Revenue,Expenses,Profit
Q1,1000,800,200
Q2,1200,900,300
Q3,1500,1100,400
Q4,1800,1300,500
Total,5500,4100,1400"""

        shape_data = {
            "contentRows": [["Category", "Revenue", "Expenses"], ["Q1", "1000", "800"]]
        }

        # LLM identifies Revenue and Q4 as relevant
        self._setup_llm_response(
            relevant_columns=["Revenue", "Expenses"],
            relevant_rows=["Q4"],
            reasoning="User wants Q4 financial data",
        )

        result = self.extractor.extract_relevant_content(
            file_content, shape_data, "table", "Update with Q4 data", self.mock_client
        )

        # Should include the header and Q4 row
        assert "Revenue" in result
        assert "Q4" in result

    def test_extract_from_multi_sheet_with_llm(self):
        """Test LLM-guided extraction from multi-sheet file."""
        file_content = """=== SHEET: Summary ===
Category,Total
Revenue,5000
Expenses,4000

=== SHEET: Q4 Details ===
Month,Revenue,Expenses
Oct,500,400
Nov,600,450
Dec,700,500

=== SHEET: Notes ===
This is a notes sheet
No data here"""

        shape_data = {
            "contentRows": [["Month", "Revenue", "Expenses"], ["Oct", "500", "400"]]
        }

        # LLM identifies Q4 Details sheet as relevant
        self._setup_llm_response(
            relevant_sheets=["Q4 Details"],
            relevant_columns=["Revenue", "Expenses"],
            relevant_rows=["Oct", "Nov", "Dec"],
            reasoning="Q4 Details contains monthly breakdown",
        )

        result = self.extractor.extract_relevant_content(
            file_content, shape_data, "table", None, self.mock_client
        )

        # Should extract from Q4 Details sheet
        assert "Revenue" in result
        assert "Oct" in result or "Month" in result

    def test_empty_file_content_returns_empty(self):
        """Test that empty content returns empty string."""
        result = self.extractor.extract_relevant_content(
            "", {"contentRows": [["A", "B"]]}, "table", None, self.mock_client
        )
        assert result == ""

    def test_llm_failure_returns_fallback(self):
        """Test fallback when LLM call fails."""
        file_content = """Header1,Header2,Header3
Row1,Data1,More1
Row2,Data2,More2
Row3,Data3,More3"""

        shape_data = {"contentRows": [["Header1", "Header2"]]}

        # Simulate LLM failure
        self.mock_client.models.generate_content.side_effect = Exception("API Error")

        result = self.extractor.extract_relevant_content(
            file_content, shape_data, "table", None, self.mock_client
        )

        # Should return expanded summary as fallback
        assert len(result) > 0
        assert "Header1" in result

    def test_llm_invalid_json_returns_fallback(self):
        """Test fallback when LLM returns invalid JSON."""
        file_content = """Col1,Col2
Data1,Data2"""

        shape_data = {"contentRows": [["Col1", "Col2"]]}

        # Return invalid JSON
        self.mock_client.models.generate_content.return_value = MockLLMResponse(
            "This is not valid JSON"
        )

        result = self.extractor.extract_relevant_content(
            file_content, shape_data, "table", None, self.mock_client
        )

        # Should return fallback content
        assert len(result) > 0


class TestContentExtractorHelpers:
    """Test helper methods of ContentExtractor."""

    def setup_method(self):
        self.extractor = ContentExtractor()

    def test_build_file_structure_summary_single_sheet(self):
        """Test file summary for single sheet."""
        content = """Header1,Header2
Row1,Data1
Row2,Data2
Row3,Data3"""

        summary = self.extractor._build_file_structure_summary(
            content, max_preview_rows=2
        )

        assert "Single sheet" in summary
        assert "4 rows" in summary
        assert "Header1" in summary
        assert "Row1" in summary

    def test_build_file_structure_summary_multi_sheet(self):
        """Test file summary for multi-sheet file."""
        content = """=== SHEET: Data ===
Col1,Col2
A,B

=== SHEET: Summary ===
Total,100"""

        summary = self.extractor._build_file_structure_summary(content)

        assert "Sheet: Data" in summary
        assert "Sheet: Summary" in summary

    def test_describe_shape_table(self):
        """Test shape description for table."""
        shape_data = {
            "contentRows": [["Category", "Value", "Total"], ["Q1", "100", "200"]]
        }

        desc = self.extractor._describe_shape(shape_data, "table")

        assert "Type: table" in desc
        assert "Headers:" in desc
        assert "Category" in desc

    def test_describe_shape_chart_with_series(self):
        """Test shape description for chart with series."""
        shape_data = {
            "series": [{"name": "Revenue"}, {"name": "Expenses"}],
            "contentRows": [["", "Revenue", "Expenses"], ["Q1", "100", "80"]],
        }

        desc = self.extractor._describe_shape(shape_data, "chart")

        assert "Type: chart" in desc
        assert "Series:" in desc
        assert "Revenue" in desc

    def test_filter_to_sheets(self):
        """Test sheet filtering."""
        content = """=== SHEET: Data ===
Col1,Col2

=== SHEET: Summary ===
Total,100

=== SHEET: Notes ===
Text here"""

        filtered = self.extractor._filter_to_sheets(content, {"data", "summary"})

        assert "Data" in filtered
        assert "Summary" in filtered
        assert "Notes" not in filtered

    def test_extract_rows_with_context(self):
        """Test row extraction with context."""
        csv_content = """Header,Value
Row1,100
Row2,200
TARGET,300
Row4,400
Row5,500"""

        result = self.extractor._extract_rows_with_context(csv_content, {"TARGET"})

        assert "Header" in result  # Header always included
        assert "TARGET" in result  # Match included
        # Context rows should be included
        lines = result.split("\n")
        assert len(lines) > 2

    def test_extract_rows_no_matches_returns_sample(self):
        """Test that no matches returns sample data."""
        csv_content = """Header1,Header2
Row1,Data1
Row2,Data2
Row3,Data3"""

        result = self.extractor._extract_rows_with_context(csv_content, {"NONEXISTENT"})

        # Should return sample data (headers + first rows)
        assert "Header1" in result
        assert "Row1" in result

    def test_get_all_sheet_headers(self):
        """Test getting headers from all sheets."""
        content = """=== SHEET: Sheet1 ===
Col1,Col2
Data1,Data2
More,Data

=== SHEET: Sheet2 ===
Header1,Header2
Value1,Value2"""

        result = self.extractor._get_all_sheet_headers(content, rows_per_sheet=2)

        assert "Sheet1" in result
        assert "Sheet2" in result
        assert "Col1" in result
        assert "Header1" in result
