"""
Unit tests for chart data processing functionality in TagService.
Covers strict JSON parsing, chart transformations, and CSV chart responses.
"""

import json
import os
import sys
from unittest.mock import Mock, patch

import pytest

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from services.tag_service import TagService


class TestStrictChartJson:
    """Incomplete model output must never become an apparently valid edit."""

    @pytest.mark.parametrize(
        "payload",
        [
            '{"key": "value"',
            '{"array": [1, 2, 3',
            '{"data": {"nested": [1, 2',
            '{"categories": ["a", "b"], "series": [{"name": "test", "values": [1, 2]',
            '{"categories":["2024-01-01"],"series":[{"name":"Close","values":[100]}]',
        ],
    )
    def test_rejects_truncated_chart(self, payload):
        from services.model_output import ModelOutputError, parse_json_object

        with pytest.raises(ModelOutputError):
            parse_json_object(payload)

    @pytest.mark.parametrize(
        "value",
        [
            {"key": "value", "array": [1, 2, 3]},
            {"text": "has [brackets] and {braces}"},
            {"text": 'has "escaped" quotes'},
        ],
    )
    def test_accepts_complete_json(self, value):
        from services.model_output import parse_json_object

        assert parse_json_object(json.dumps(value)) == value


class TestPostProcessChartShapeResponse:
    """Test the _post_process_chart_shape_response method."""

    @pytest.fixture
    def tag_service(self):
        """Create a mocked TagService instance."""
        with (
            patch("services.tag_service.BaseLLMService.__init__", return_value=None),
            patch("concurrent.futures.ThreadPoolExecutor"),
        ):
            service = TagService()
            service.logger = Mock()
            service.client = Mock()
            service.model_name = "test-model"
            service._current_progress_callback = None
            service.executor = Mock()
            service.content_extractor = Mock()
            return service

    def test_processes_compact_format(self, tag_service):
        """Test that compact format with categories and series is processed correctly."""
        data = {
            "categories": ["Q1", "Q2"],
            "series": [{"name": "Revenue", "values": [100, 200]}],
            "citation": "source.xlsx",
        }
        shape_data = {"shapeId": 1, "contentRows": []}

        result = tag_service._post_process_chart_shape_response(data, shape_data)

        assert "suggestions" in result
        assert result["shapeType"] == "chart"

    def test_builds_suggestions_from_compact_format(self, tag_service):
        """Test that suggestions are built correctly from compact format."""
        data = {
            "categories": ["Jan", "Feb", "Mar"],
            "series": [
                {"name": "Sales", "values": [100, 150, 200]},
                {"name": "Costs", "values": [80, 90, 100]},
            ],
            "citation": "data.csv",
        }
        shape_data = {"shapeId": 1, "contentRows": []}

        result = tag_service._post_process_chart_shape_response(data, shape_data)

        suggestions = result["suggestions"]
        # First row should be headers
        assert suggestions[0][0]["value"] == "Category"  # Category header cell
        assert suggestions[0][1]["value"] == "Sales"
        assert suggestions[0][2]["value"] == "Costs"
        # Second row should be Jan data
        assert suggestions[1][0]["value"] == "Jan"
        assert suggestions[1][1]["value"] == "100"
        assert suggestions[1][2]["value"] == "80"

    def test_legacy_format_with_suggestions_passthrough(self, tag_service):
        """Test that legacy format with suggestions passes through."""
        data = {
            "suggestions": [
                [{"value": "A"}, {"value": "B"}],
                [{"value": "1"}, {"value": "2"}],
            ]
        }
        shape_data = {"shapeId": 1, "contentRows": []}

        result = tag_service._post_process_chart_shape_response(data, shape_data)

        assert result["suggestions"] == data["suggestions"]

    def test_series_included_in_response(self, tag_service):
        """Test that series data is included in response."""
        data = {
            "categories": ["Q1"],
            "series": [{"name": "Revenue", "values": [100]}],
            "citation": "source.xlsx",
        }
        shape_data = {"shapeId": 1, "contentRows": []}

        result = tag_service._post_process_chart_shape_response(data, shape_data)

        assert "series" in result
        assert result["series"][0]["name"] == "Revenue"


class TestParseCsvChartResponse:
    """Test the _parse_csv_chart_response method."""

    @pytest.fixture
    def tag_service(self):
        """Create a mocked TagService instance."""
        with (
            patch("services.tag_service.BaseLLMService.__init__", return_value=None),
            patch("concurrent.futures.ThreadPoolExecutor"),
        ):
            service = TagService()
            service.logger = Mock()
            service.client = Mock()
            service.model_name = "test-model"
            service._current_progress_callback = None
            service.executor = Mock()
            service.content_extractor = Mock()
            return service

    def test_parses_valid_csv_response(self, tag_service):
        """Test parsing a valid CSV-style response."""
        response = """rowCount:3
schema:Category,Close,Volume
data:
9/4/2025,56.23,692303655
9/3/2025,57.01,699775544
9/2/2025,55.89,668786428"""

        result = tag_service._parse_csv_chart_response(response)

        assert len(result["categories"]) == 3
        assert result["categories"][0] == "9/4/2025"
        assert len(result["series"]) == 2
        assert result["series"][0]["name"] == "Close"
        assert result["series"][0]["values"] == [56.23, 57.01, 55.89]
        assert result["series"][1]["name"] == "Volume"
        assert result["series"][1]["values"] == [692303655, 699775544, 668786428]

    def test_parses_response_with_markdown_code_block(self, tag_service):
        """Test parsing response wrapped in markdown code block."""
        response = """```
rowCount:2
schema:Category,Sales
data:
Q1,100
Q2,200
```"""

        result = tag_service._parse_csv_chart_response(response)

        assert result["categories"] == ["Q1", "Q2"]
        assert result["series"][0]["values"] == [100, 200]

    def test_row_count_mismatch_is_not_error(self, tag_service):
        """Test that row count mismatch is logged but not an error.

        The implementation treats declared rowCount as informational -
        the LLM might declare the wrong count or intentionally return
        a different number of rows based on the data.
        """
        response = """rowCount:5
schema:Category,Value
data:
A,1
B,2
C,3"""

        # Should NOT raise - row count mismatch is logged, not an error
        result = tag_service._parse_csv_chart_response(response)

        # Should parse successfully with actual 3 rows
        assert len(result["categories"]) == 3
        assert result["categories"] == ["A", "B", "C"]

    def test_detects_malformed_row(self, tag_service):
        """Test that malformed rows (wrong column count) raise error."""
        response = """rowCount:3
schema:Category,Col1,Col2
data:
A,1,2
B,3
C,5,6"""

        with pytest.raises(ValueError) as exc_info:
            tag_service._parse_csv_chart_response(response)

        assert "values" in str(exc_info.value).lower()

    def test_skips_truncated_last_row(self, tag_service):
        """Test that incomplete last row is skipped with warning when it's the only issue."""
        response = """rowCount:2
schema:Category,Value
data:
A,100
B,200
C"""  # Last row completely truncated (single value, no comma)

        # The last row 'C' has only 1 value, will be skipped
        # But we have 2 complete rows matching rowCount, so should succeed
        result = tag_service._parse_csv_chart_response(response)
        assert len(result["categories"]) == 2
        assert result["categories"] == ["A", "B"]

    def test_missing_schema_raises_error(self, tag_service):
        """Test that missing schema line raises error."""
        response = """data:
A,1
B,2"""

        with pytest.raises(ValueError) as exc_info:
            tag_service._parse_csv_chart_response(response)

        assert "schema" in str(exc_info.value).lower()

    def test_missing_data_marker_raises_error(self, tag_service):
        """Test that missing 'data:' marker raises error."""
        response = """schema:Category,Value
A,1
B,2"""

        with pytest.raises(ValueError) as exc_info:
            tag_service._parse_csv_chart_response(response)

        assert "data:" in str(exc_info.value).lower()

    def test_converts_numeric_strings_to_numbers(self, tag_service):
        """Test that numeric values are converted to proper types."""
        response = """rowCount:2
schema:Category,IntVal,FloatVal
data:
A,100,10.5
B,200,20.75"""

        result = tag_service._parse_csv_chart_response(response)

        assert result["series"][0]["values"] == [100, 200]  # integers
        assert result["series"][1]["values"] == [10.5, 20.75]  # floats

    def test_empty_data_rows_raises_error(self, tag_service):
        """Test that no data rows raises error."""
        response = """rowCount:0
schema:Category,Value
data:"""

        with pytest.raises(ValueError) as exc_info:
            tag_service._parse_csv_chart_response(response)

        assert "no data rows" in str(exc_info.value).lower()

    def test_parses_large_dataset(self, tag_service):
        """Test parsing a larger dataset similar to real-world use."""
        # Generate 50 rows of test data
        rows = [f"2025-01-{i:02d},100.{i:02d},{1000000 + i}" for i in range(1, 51)]
        response = f"""rowCount:50
schema:Category,Close,Volume
data:
{chr(10).join(rows)}"""

        result = tag_service._parse_csv_chart_response(response)

        assert len(result["categories"]) == 50
        assert len(result["series"]) == 2
        assert result["series"][0]["name"] == "Close"
        assert result["series"][1]["name"] == "Volume"


class TestParseChartQuestionResponse:
    """Test the _parse_chart_question_response method."""

    @pytest.fixture
    def tag_service(self):
        """Create a mocked TagService instance."""
        with (
            patch("services.tag_service.BaseLLMService.__init__", return_value=None),
            patch("concurrent.futures.ThreadPoolExecutor"),
        ):
            service = TagService()
            service.logger = Mock()
            service.client = Mock()
            service.model_name = "test-model"
            service._current_progress_callback = None
            service.executor = Mock()
            service.content_extractor = Mock()
            return service

    def test_parses_valid_question_response(self, tag_service):
        """Test parsing a valid question response."""
        response = """QUESTION: The source file has data from 2025, but the chart shows 2024 data. How should I update?
OPTIONS:
- Replace all: Remove 2024 data and use only 2025 data
- Add to end: Keep 2024 data and append 2025 data after it
- Merge by date: Combine both datasets, sorted by date"""

        result = tag_service._parse_chart_question_response(response)

        assert (
            result["question"]
            == "The source file has data from 2025, but the chart shows 2024 data. How should I update?"
        )
        assert len(result["options"]) == 3
        assert result["options"][0]["label"] == "Replace all"
        assert (
            result["options"][0]["description"]
            == "Remove 2024 data and use only 2025 data"
        )
        assert result["options"][1]["label"] == "Add to end"
        assert result["options"][2]["label"] == "Merge by date"

    def test_parses_question_without_descriptions(self, tag_service):
        """Test parsing options without descriptions."""
        response = """QUESTION: Which series should I update?
OPTIONS:
- Revenue only
- Expenses only
- Both"""

        result = tag_service._parse_chart_question_response(response)

        assert len(result["options"]) == 3
        assert result["options"][0]["label"] == "Revenue only"
        assert result["options"][0]["description"] == ""

    def test_provides_default_options_when_missing(self, tag_service):
        """Test that default options are provided when none are parsed."""
        response = """QUESTION: How should I update the chart?"""

        result = tag_service._parse_chart_question_response(response)

        assert len(result["options"]) == 2
        assert result["options"][0]["label"] == "Replace all data"
        assert result["options"][1]["label"] == "Keep existing"


class TestChartQuestionDetection:
    """Test that _parse_single_shape_response correctly detects question responses."""

    @pytest.fixture
    def tag_service(self):
        """Create a mocked TagService instance."""
        with (
            patch("services.tag_service.BaseLLMService.__init__", return_value=None),
            patch("concurrent.futures.ThreadPoolExecutor"),
        ):
            service = TagService()
            service.logger = Mock()
            service.client = Mock()
            service.model_name = "test-model"
            service._current_progress_callback = None
            service.executor = Mock()
            service.content_extractor = Mock()
            return service

    def test_detects_question_response(self, tag_service):
        """Test that question responses are detected and parsed correctly."""
        response = """QUESTION: Should I replace or add data?
OPTIONS:
- Replace: Use only new data
- Add: Append new data"""

        shape_data = {
            "shapeId": 123,
            "shapeType": "chart",
            "parent_tag_id": "tag-1",
            "series": [{"name": "Revenue"}],
            "contentRows": [["Date", "Revenue"], ["2024-01", "100"]],
        }

        result = tag_service._parse_single_shape_response(response, shape_data)

        assert result["responseType"] == "question"
        assert result["shapeId"] == 123
        assert result["question"] == "Should I replace or add data?"
        assert len(result["options"]) == 2
        assert "pendingShapeData" in result

    def test_detects_data_response(self, tag_service):
        """Test that data responses are detected and parsed correctly."""
        response = """rowCount:2
schema:Category,Revenue
data:
2024-01,100
2024-02,200"""

        shape_data = {
            "shapeId": 123,
            "shapeType": "chart",
            "parent_tag_id": "tag-1",
            "series": [{"name": "Revenue"}],
            "contentRows": [["Date", "Revenue"]],
        }

        result = tag_service._parse_single_shape_response(response, shape_data)

        assert result["responseType"] == "data"
        assert result["shapeId"] == 123
        assert "suggestions" in result
        assert "series" in result


class TestIsJsonResponse:
    """Test the _is_json_response method for detecting JSON format."""

    @pytest.fixture
    def tag_service(self):
        """Create a mocked TagService instance."""
        with (
            patch("services.tag_service.BaseLLMService.__init__", return_value=None),
            patch("concurrent.futures.ThreadPoolExecutor"),
        ):
            service = TagService()
            service.logger = Mock()
            service.client = Mock()
            service.model_name = "test-model"
            service._current_progress_callback = None
            service.executor = Mock()
            service.content_extractor = Mock()
            return service

    def test_detects_json_object(self, tag_service):
        """Test that JSON objects are detected."""
        json_response = '{"rowCount": 250, "schema": "Category,Close", "data": []}'
        assert tag_service._is_json_response(json_response) is True

    def test_detects_json_array(self, tag_service):
        """Test that JSON arrays are detected."""
        json_response = '[["2024-01", 100], ["2024-02", 200]]'
        assert tag_service._is_json_response(json_response) is True

    def test_detects_json_with_markdown_blocks(self, tag_service):
        """Test that JSON wrapped in markdown is detected."""
        json_response = '```json\n{"rowCount": 3}\n```'
        assert tag_service._is_json_response(json_response) is True

    def test_detects_json_structure_in_response(self, tag_service):
        """Test that responses starting with JSON structure are detected."""
        # JSON object starting with {"rowCount"
        json_response = '{"rowCount": 250, "data": []}'
        assert tag_service._is_json_response(json_response) is True

        # JSON array
        json_array = '[{"category": "A", "value": 1}]'
        assert tag_service._is_json_response(json_array) is True

        # JSON in markdown code block
        markdown_json = '```json\n{"rowCount": 5}\n```'
        assert tag_service._is_json_response(markdown_json) is True

    def test_csv_format_not_detected_as_json(self, tag_service):
        """Test that valid CSV format is not detected as JSON."""
        csv_response = """rowCount:3
schema:Category,Close,Volume
data:
9/4/2025,91.76,681027055
9/3/2025,75.5,694883812
9/2/2025,90.93,685816437"""
        assert tag_service._is_json_response(csv_response) is False

    def test_question_format_not_detected_as_json(self, tag_service):
        """Test that question responses are not detected as JSON."""
        question_response = """QUESTION: Should I replace or add data?
OPTIONS:
- Replace: Use only new data
- Add: Append new data"""
        assert tag_service._is_json_response(question_response) is False


class TestContinueChartUpdateRetry:
    """Test the continue_chart_update retry logic for JSON responses."""

    @pytest.fixture
    def tag_service(self):
        """Create a mocked TagService instance."""
        with (
            patch("services.tag_service.BaseLLMService.__init__", return_value=None),
            patch("concurrent.futures.ThreadPoolExecutor"),
        ):
            service = TagService()
            service.logger = Mock()
            service.client = Mock()
            service.model_name = "test-model"
            service._current_progress_callback = None
            service.executor = Mock()
            service.content_extractor = Mock()
            return service

    def test_retries_on_json_response_then_succeeds(self, tag_service):
        """Test that JSON response triggers retry and succeeds on second attempt."""
        # First call returns JSON, second returns CSV
        json_response = (
            '{"rowCount": 2, "schema": "Category,Revenue", "data": [["2024-01", 100]]}'
        )
        csv_response = """rowCount:2
schema:Category,Revenue
data:
2024-01,100
2024-02,200"""

        tag_service._call_llm_for_shape = Mock(
            side_effect=[json_response, csv_response]
        )

        result = tag_service.continue_chart_update(
            shape_id=123,
            selected_option="Replace all data",
            pending_shape_data={
                "series": [{"name": "Revenue"}],
                "contentRows": [["Date", "Revenue"]],
            },
            linked_files=[{"parsedData": "Date,Revenue\n2024-01,100\n2024-02,200"}],
            tag_id="test-tag",
        )

        assert "error" not in result
        assert result["updated_tags"][0]["content"][0]["responseType"] == "data"
        assert tag_service._call_llm_for_shape.call_count == 2

    def test_fails_after_max_retries(self, tag_service):
        """Test that after max retries, an error is returned."""
        json_response = '{"rowCount": 2, "schema": "Category,Revenue", "data": []}'

        # All attempts return JSON
        tag_service._call_llm_for_shape = Mock(return_value=json_response)

        result = tag_service.continue_chart_update(
            shape_id=123,
            selected_option="Replace all data",
            pending_shape_data={
                "series": [{"name": "Revenue"}],
                "contentRows": [["Date", "Revenue"]],
            },
            linked_files=[{"parsedData": "Date,Revenue\n2024-01,100"}],
            tag_id="test-tag",
        )

        # Should have error after 3 attempts (initial + 2 retries)
        assert tag_service._call_llm_for_shape.call_count == 3
        content = result["updated_tags"][0]["content"][0]
        assert "error" in content
        assert "wrong format" in content["error"]

    def test_succeeds_first_try_with_csv(self, tag_service):
        """Test that CSV response on first try doesn't trigger retry."""
        csv_response = """rowCount:2
schema:Category,Revenue
data:
2024-01,100
2024-02,200"""

        tag_service._call_llm_for_shape = Mock(return_value=csv_response)

        result = tag_service.continue_chart_update(
            shape_id=123,
            selected_option="Replace all data",
            pending_shape_data={
                "series": [{"name": "Revenue"}],
                "contentRows": [["Date", "Revenue"]],
            },
            linked_files=[{"parsedData": "Date,Revenue\n2024-01,100\n2024-02,200"}],
            tag_id="test-tag",
        )

        assert "error" not in result
        assert tag_service._call_llm_for_shape.call_count == 1
