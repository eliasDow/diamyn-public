"""
Unit tests for TagService integrations with LLMTableUpdater and IntelligentDataAdder.
Tests the new _process_with_table_updater and _process_with_row_adder methods.
"""

import os
import sys
from unittest.mock import Mock, patch

import pytest

from services.tag_processing import suggestions

# Add the parent directory to the path to import the module
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from services.tag_service import TagService


class TestTagServiceTableUpdaterIntegration:
    """Test TagService integration with LLMTableUpdater."""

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
            return service

    @pytest.fixture
    def sample_table_shape_data(self):
        """Sample table shape data."""
        return {
            "shapeId": 123,
            "slideId": 456,
            "slideIndex": 1,
            "shapeType": "table",
            "parent_tag_id": "tag_1",
            "parent_tag_name": "Financial Data",
            "contentRows": [
                {
                    "rowIndex": 0,
                    "cells": [
                        {"columnIndex": 0, "value": "Item"},
                        {"columnIndex": 1, "value": "Q1 2024"},
                        {"columnIndex": 2, "value": "Q2 2024"},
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
            ],
        }

    def test_process_with_table_updater_success(
        self, tag_service, sample_table_shape_data
    ):
        """Test successful table updater processing."""
        # Mock LLMTableUpdater
        mock_updater = Mock()
        mock_updater.convert_contentrows_to_2d_array.return_value = [
            ["Item", "Q1 2024", "Q2 2024"],
            ["Revenue", "$100k", "$120k"],
        ]
        mock_updater.update_table.return_value = {
            "updates": [
                {
                    "row": 1,
                    "column": 1,
                    "old_value": "$100k",
                    "new_value": "$110k",
                    "citation": "Financial Report",  # tag_service looks for 'citation' key, not 'source_reference'
                }
            ],
            "statistics": {"total_cells_updated": 1},
            "validation_report": {"confidence": 0.9},
        }

        with patch(
            "services.llm_table_updater.LLMTableUpdater", return_value=mock_updater
        ):
            result = tag_service._process_with_table_updater(
                sample_table_shape_data,
                "Revenue,Q1 2024,Q2 2024\nRevenue,$110k,$130k",
                "Update with latest figures",
                [],  # multimodal_files parameter
            )

        # Verify result structure
        assert result is not None
        assert result["shapeId"] == 123
        assert result["source"] == "table_updater"
        assert "suggestions" in result
        assert "statistics" in result
        assert "validation_report" in result

        # Verify LLMTableUpdater was called correctly
        mock_updater.update_table.assert_called_once()
        call_args = mock_updater.update_table.call_args
        assert call_args[1]["source_format"] == "csv"
        assert call_args[1]["tag_metadata"]["shape_id"] == 123
        assert call_args[1]["user_text"] == "Update with latest figures"

        # Verify suggestions format
        suggestions = result["suggestions"]
        assert len(suggestions) == 2  # 2 rows
        assert len(suggestions[0]) == 3  # 3 columns

        # Check that the update was applied
        updated_cell = suggestions[1][1]
        assert updated_cell["value"] == "$110k"
        assert updated_cell["oldValue"] == "$100k"
        assert (
            updated_cell["citation"] == "Financial Report"
        )  # Uses the source_reference from update

    def test_process_with_table_updater_not_table_shape(self, tag_service):
        """Test table updater skips non-table shapes."""
        shape_data = {"shapeType": "text", "shapeId": 123}

        result = tag_service._process_with_table_updater(
            shape_data,
            "some text content",
            "user text",
            [],  # multimodal_files parameter
        )

        assert result is None

    def test_process_with_table_updater_no_content(
        self, tag_service, sample_table_shape_data
    ):
        """Test table updater handles missing content."""
        shape_data = sample_table_shape_data.copy()
        shape_data["contentRows"] = []

        result = tag_service._process_with_table_updater(
            shape_data,
            "some content",
            "user text",
            [],  # multimodal_files parameter
        )

        assert result is None

    def test_process_with_table_updater_no_file_content(
        self, tag_service, sample_table_shape_data
    ):
        """Test table updater handles missing file content."""
        result = tag_service._process_with_table_updater(
            sample_table_shape_data,
            "",  # Empty file content
            "user text",
            [],  # multimodal_files parameter
        )

        assert result is None

    def test_process_with_table_updater_no_updates(
        self, tag_service, sample_table_shape_data
    ):
        """Test table updater when no updates are found."""
        mock_updater = Mock()
        mock_updater.convert_contentrows_to_2d_array.return_value = [
            ["Item", "Q1 2024", "Q2 2024"],
            ["Revenue", "$100k", "$120k"],
        ]
        mock_updater.update_table.return_value = {
            "updates": [],  # No updates
            "statistics": {},
            "validation_report": {},
        }

        with patch(
            "services.llm_table_updater.LLMTableUpdater", return_value=mock_updater
        ):
            result = tag_service._process_with_table_updater(
                sample_table_shape_data,
                "some content",
                "user text",
                [],  # multimodal_files parameter
            )

        assert result is None

    def test_process_with_table_updater_import_error(
        self, tag_service, sample_table_shape_data
    ):
        """Test table updater handles import errors."""
        with patch(
            "services.llm_table_updater.LLMTableUpdater",
            side_effect=ImportError("Module not found"),
        ):
            result = tag_service._process_with_table_updater(
                sample_table_shape_data,
                "some content",
                "user text",
                [],  # multimodal_files parameter
            )

        assert result is None
        tag_service.logger.warning.assert_called_with("LLMTableUpdater not available")

    def test_process_with_table_updater_exception(
        self, tag_service, sample_table_shape_data
    ):
        """Test table updater handles processing exceptions."""
        mock_updater = Mock()
        mock_updater.convert_contentrows_to_2d_array.side_effect = Exception(
            "Processing error"
        )

        with patch(
            "services.llm_table_updater.LLMTableUpdater", return_value=mock_updater
        ):
            result = tag_service._process_with_table_updater(
                sample_table_shape_data,
                "some content",
                "user text",
                [],  # multimodal_files parameter
            )

        assert result is None
        tag_service.logger.error.assert_called()


class TestTagServiceRowAdderIntegration:
    """Test TagService integration with IntelligentDataAdder."""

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
            return service

    @pytest.fixture
    def sample_table_shape_data(self):
        """Sample table shape data."""
        return {
            "shapeId": 123,
            "slideId": 456,
            "slideIndex": 1,
            "shapeType": "table",
            "parent_tag_id": "tag_1",
            "parent_tag_name": "Financial Data",
            "contentRows": [
                ["Item", "Q1 2024", "Q2 2024"],
                ["Revenue", "$100k", "$120k"],
                ["Expenses", "$80k", "$90k"],
            ],
        }

    def test_process_with_row_adder_success(self, tag_service):
        """Test successful row adder processing."""
        # Row adder only processes 'chart' type shapes (see tag_service.py:1330)
        chart_shape_data = {
            "shapeId": 123,
            "slideId": 456,
            "slideIndex": 1,
            "shapeType": "chart",  # Must be 'chart' for row_adder to process
            "parent_tag_id": "tag_1",
            "parent_tag_name": "Chart Data",
            "contentRows": [
                ["Item", "Q1 2024", "Q2 2024"],
                ["Revenue", "$100k", "$120k"],
                ["Expenses", "$80k", "$90k"],
            ],
        }

        # Mock IntelligentDataAdder
        mock_adder = Mock()
        mock_adder.add_data.return_value = {
            "new_rows": [
                {
                    "data": ["Profit", "$20k", "$30k"],
                    "source_reference": "Calculated from revenue and expenses",
                }
            ],
            "new_columns": [
                {
                    "header": "Q3 2024",
                    "data": ["$140k", "$95k"],
                    "source_reference": "Q3 Financial Report",
                }
            ],
            "statistics": {"rows_added": 1, "columns_added": 1},
            "validation_report": {"confidence": 0.85},
        }

        with patch(
            "services.intelligent_row_adder.IntelligentDataAdder",
            return_value=mock_adder,
        ):
            result = tag_service._process_with_row_adder(
                chart_shape_data,
                "Profit,$20k,$30k\nItem,Q1 2024,Q2 2024,Q3 2024\nRevenue,$100k,$120k,$140k",
                "Add new data",
                progress_callback=None,
                action="add",
            )

        # Verify result structure
        assert result is not None
        assert result["shapeId"] == 123
        assert result["source"] == "intelligent_row_adder"
        assert "suggestions" in result
        assert result["new_rows_count"] == 1
        assert result["new_columns_count"] == 1

        # Verify IntelligentDataAdder was called correctly
        mock_adder.add_data.assert_called_once()
        call_args = mock_adder.add_data.call_args
        assert call_args[1]["dimensions"] == "both"
        assert call_args[1]["user_text"] == "Add new data"

        # Verify suggestions format
        suggestions = result["suggestions"]
        assert len(suggestions) == 4  # Original 3 rows + 1 new row
        assert len(suggestions[0]) == 4  # Original 3 columns + 1 new column

        # Check new row was added
        new_row = suggestions[3]
        assert new_row[0]["value"] == "Profit"
        assert new_row[0]["oldValue"] == ""  # New content

        # Check new column was added
        new_column_header = suggestions[0][3]
        assert new_column_header["value"] == "Q3 2024"
        assert new_column_header["oldValue"] == ""  # New content

    def test_process_with_row_adder_not_chart_shape(self, tag_service):
        """Test row adder skips non-chart shapes (only processes chart shapes)."""
        shape_data = {
            "shapeType": "table",  # Row adder only processes 'chart' shapes, not 'table'
            "shapeId": 123,
        }

        result = tag_service._process_with_row_adder(
            shape_data, "some content", "user text"
        )

        assert result is None

    def test_process_with_row_adder_no_additions(self, tag_service):
        """Test row adder when no additions are found."""
        # Need 'chart' shapeType for row_adder to process
        chart_shape_data = {
            "shapeId": 123,
            "shapeType": "chart",
            "contentRows": [["Item", "Value"], ["A", "1"]],
        }

        mock_adder = Mock()
        mock_adder.add_data.return_value = {
            "new_rows": [],  # No new rows
            "new_columns": [],  # No new columns
            "statistics": {},
            "validation_report": {},
        }

        with patch(
            "services.intelligent_row_adder.IntelligentDataAdder",
            return_value=mock_adder,
        ):
            result = tag_service._process_with_row_adder(
                chart_shape_data,
                "some content",
                "user text",
                progress_callback=None,
                action="add",
            )

        assert result is None

    def test_process_with_row_adder_complex_contentrows(self, tag_service):
        """Test row adder with complex contentRows format."""
        shape_data = {
            "shapeId": 123,
            "shapeType": "chart",  # Must be 'chart' for row_adder to process
            "contentRows": [
                {
                    "rowIndex": 0,
                    "cells": [
                        {"columnIndex": 0, "value": "Item"},
                        {"columnIndex": 1, "value": "Value"},
                    ],
                }
            ],
        }

        mock_adder = Mock()
        mock_adder.add_data.return_value = {
            "new_rows": [{"data": ["New Item", "New Value"]}],
            "new_columns": [],
            "statistics": {},
            "validation_report": {},
        }

        with patch(
            "services.intelligent_row_adder.IntelligentDataAdder",
            return_value=mock_adder,
        ):
            result = tag_service._process_with_row_adder(
                shape_data,
                "New Item,New Value",
                "Add new item",
                progress_callback=None,
                action="add",
            )

        assert result is not None
        # Verify the contentRows were converted to 2D array correctly
        mock_adder.add_data.assert_called_once()
        call_args = mock_adder.add_data.call_args
        # Check that the method was called with correct arguments
        assert len(call_args) == 2  # (args, kwargs)
        args, kwargs = call_args
        if len(args) > 0:
            table_2d = args[0]  # First positional argument
            assert table_2d == [["Item", "Value"]]
        else:
            # Arguments might be in kwargs
            table_2d = kwargs.get("table", [])
            assert table_2d == [["Item", "Value"]]

    def test_process_with_row_adder_action_parameter(self, tag_service):
        """Test that action parameter is passed correctly to IntelligentDataAdder.add_data."""
        # Must use 'chart' shapeType for row_adder to process
        chart_shape_data = {
            "shapeId": 123,
            "shapeType": "chart",
            "contentRows": [["Item", "Value"], ["A", "1"]],
        }

        mock_adder = Mock()
        mock_adder.add_data.return_value = {
            "new_rows": [
                {"data": ["B", "2"]}
            ],  # Need some results so method doesn't return None early
            "new_columns": [],
            "updated_rows": [],
            "statistics": {},
            "validation_report": {},
        }

        # Test each action mode
        for action in ["add", "update", "add-and-update"]:
            mock_adder.reset_mock()

            with patch(
                "services.intelligent_row_adder.IntelligentDataAdder",
                return_value=mock_adder,
            ):
                tag_service._process_with_row_adder(
                    chart_shape_data,
                    "test content",
                    "test user text",
                    progress_callback=None,
                    action=action,
                )

            # Verify that add_data was called with the correct action parameter
            mock_adder.add_data.assert_called_once()
            call_args = mock_adder.add_data.call_args
            assert call_args is not None

            # Check that action parameter was passed correctly
            args, kwargs = call_args
            assert "action" in kwargs, f"Action parameter missing for mode '{action}'"
            assert kwargs["action"] == action, (
                f"Expected action '{action}', got '{kwargs['action']}'"
            )


class TestTagServiceHelperMethods:
    """Test TagService helper methods for format conversion."""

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
            return service

    def test_convert_table_updates_to_suggestions(self, tag_service):
        """Test converting table updater results to suggestions format."""
        updates = [
            {
                "row": 1,
                "column": 2,
                "old_value": "$100k",
                "new_value": "$110k",
                "source_reference": "Financial Report",
            },
            {
                "row": 2,
                "column": 1,
                "old_value": "$80k",
                "new_value": "$85k",
                "source_reference": "Expense Report",
            },
        ]

        table_2d = [
            ["Item", "Q1", "Q2"],
            ["Revenue", "$100k", "$120k"],
            ["Expenses", "$80k", "$90k"],
        ]

        result = suggestions.convert_table_updates_to_suggestions(updates, [], table_2d)

        # Verify structure
        assert len(result) == 3  # 3 rows
        assert len(result[0]) == 3  # 3 columns

        # Verify first update was applied
        updated_cell = result[1][2]
        assert updated_cell["value"] == "$110k"
        assert updated_cell["oldValue"] == "$120k"
        assert updated_cell["citation"] == "Financial Report"

        # Verify second update was applied
        updated_cell = result[2][1]
        assert updated_cell["value"] == "$85k"
        assert updated_cell["oldValue"] == "$80k"
        assert updated_cell["citation"] == "Expense Report"

        # Verify unchanged cells remain unchanged
        unchanged_cell = result[0][0]
        assert unchanged_cell["value"] == "Item"
        assert unchanged_cell["oldValue"] == "Item"
        assert unchanged_cell["citation"] is None

    def test_convert_table_updates_to_suggestions_bounds_check(self, tag_service):
        """Test bounds checking in table updates conversion."""
        updates = [
            {
                "row": 10,  # Out of bounds
                "column": 10,  # Out of bounds
                "old_value": "old",
                "new_value": "new",
            }
        ]

        table_2d = [["Header"]]

        # Should not crash on out-of-bounds updates - table now expands to accommodate
        result = suggestions.convert_table_updates_to_suggestions(updates, [], table_2d)

        # Table should expand to accommodate the out-of-bounds update (row 10, column 10)
        assert len(result) == 11  # Expanded to row 10 + 1
        # Original header should still be in place
        assert result[0][0]["value"] == "Header"
        assert result[0][0]["citation"] is None

    def test_convert_adder_results_to_suggestions(self, tag_service):
        """Test converting intelligent data adder results to suggestions format."""
        new_rows = [
            {"data": ["Profit", "$20k", "$30k"], "source_reference": "Calculated"}
        ]

        new_columns = [
            {
                "header": "Q3 2024",
                "data": ["$140k", "$95k"],
                "source_reference": "Q3 Report",
            }
        ]

        table_2d = [
            ["Item", "Q1 2024", "Q2 2024"],
            ["Revenue", "$100k", "$120k"],
            ["Expenses", "$80k", "$90k"],
        ]

        result = suggestions.convert_adder_results_to_suggestions(
            new_rows, new_columns, [], table_2d, {}
        )

        # Should have original 3 rows + 1 new row = 4 rows
        assert len(result) == 4
        # Should have original 3 columns + 1 new column = 4 columns
        assert len(result[0]) == 4

        # Check new row
        new_row = result[3]
        assert new_row[0]["value"] == "Profit"
        assert new_row[0]["oldValue"] == ""  # New content
        assert new_row[0]["citation"] == "Calculated"

        # Check new column header
        new_column_header = result[0][3]
        assert new_column_header["value"] == "Q3 2024"
        assert new_column_header["oldValue"] == ""
        assert new_column_header["citation"] == "Q3 Report"

        # Check new column data
        new_column_data1 = result[1][3]
        assert new_column_data1["value"] == "$140k"
        assert new_column_data1["oldValue"] == ""

        new_column_data2 = result[2][3]
        assert new_column_data2["value"] == "$95k"
        assert new_column_data2["oldValue"] == ""

    def test_convert_adder_results_to_suggestions_empty_results(self, tag_service):
        """Test converting empty adder results."""
        new_rows = []
        new_columns = []
        table_2d = [["Header"]]

        result = suggestions.convert_adder_results_to_suggestions(
            new_rows, new_columns, [], table_2d, {}
        )

        # Should return original table unchanged
        assert len(result) == 1
        assert len(result[0]) == 1
        assert result[0][0]["value"] == "Header"
        assert result[0][0]["citation"] is None


class TestTagServiceProgressCallback:
    """Test TagService integration with progress callbacks."""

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
            return service

    def test_table_updater_with_progress_callback(self, tag_service):
        """Test that progress callback is passed to table updater."""
        shape_data = {"shapeType": "table", "contentRows": [["Header"]], "shapeId": 123}

        progress_callback = Mock()

        mock_updater = Mock()
        mock_updater.convert_contentrows_to_2d_array.return_value = [["Header"]]
        mock_updater.update_table.return_value = {"updates": []}

        with patch("services.llm_table_updater.LLMTableUpdater") as mock_updater_class:
            mock_updater_class.return_value = mock_updater

            tag_service._process_with_table_updater(
                shape_data,
                "content",
                "user text",
                [],  # multimodal_files parameter
                progress_callback,
            )

        # Verify LLMTableUpdater was initialized with progress callback
        mock_updater_class.assert_called_once_with(progress_callback=progress_callback)


class TestTagServiceSimplifiedUpdaterIntegration:
    """Test TagService integration with SimplifiedTableUpdater (feature flag)."""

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
            return service

    @pytest.fixture
    def sample_table_shape_data(self):
        """Sample table shape data."""
        return {
            "shapeId": 123,
            "slideId": 456,
            "slideIndex": 1,
            "shapeType": "table",
            "parent_tag_id": "tag_1",
            "parent_tag_name": "Financial Data",
            "contentRows": [
                {
                    "rowIndex": 0,
                    "cells": [
                        {"columnIndex": 0, "value": "Item"},
                        {"columnIndex": 1, "value": "Q1 2024"},
                        {"columnIndex": 2, "value": "Q2 2024"},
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
            ],
        }

    @pytest.fixture
    def sample_chart_shape_data(self):
        """Sample chart shape data."""
        return {
            "shapeId": 124,
            "slideId": 456,
            "slideIndex": 1,
            "shapeType": "chart",
            "parent_tag_id": "tag_1",
            "parent_tag_name": "Chart Data",
            "contentRows": [["Category", "Value"], ["A", "100"], ["B", "200"]],
        }

    @pytest.mark.skip(
        reason="USE_SIMPLIFIED_UPDATER feature flag is commented out in tag_service.py (lines 561-569). Tables now use router-based strategy selection, not direct simplified_updater routing based on env var."
    )
    @patch.dict(os.environ, {"USE_SIMPLIFIED_UPDATER": "true"})
    def test_process_single_shape_sync_with_feature_flag_table(
        self, tag_service, sample_table_shape_data
    ):
        """Test that feature flag routes table shapes to simplified updater."""
        mock_updater = Mock()
        mock_updater.convert_contentrows_to_2d_array.return_value = [
            ["Item", "Q1 2024", "Q2 2024"],
            ["Revenue", "$100k", "$120k"],
        ]
        mock_updater.update_table.return_value = {
            "updates": [
                {
                    "row": 1,
                    "column": 1,
                    "new_value": "$110k",
                    "old_value": "$100k",
                    "source_reference": "Test",
                }
            ],
            "statistics": {"total_cells_updated": 1},
            "validation_report": {"recommendations": ["Updated successfully"]},
        }

        with patch(
            "services.simplified_table_updater.SimplifiedTableUpdater",
            return_value=mock_updater,
        ):
            result = tag_service._process_single_shape_sync(
                sample_table_shape_data,
                "table",
                "Update with latest data",
                "Revenue,$110k",
                [],
            )

        assert result is not None
        assert result["source"] == "simplified_table_updater"
        assert result["shapeId"] == 123
        assert "suggestions" in result

        # Verify SimplifiedTableUpdater was called
        mock_updater.update_table.assert_called_once()

    # NOTE: test_process_single_shape_sync_with_feature_flag_chart and
    # test_process_single_shape_sync_without_feature_flag were removed because
    # the USE_SIMPLIFIED_UPDATER feature flag has been removed from the codebase
    # (see tag_service.py lines 561-569 which are commented out).
    # Charts now route directly to _process_single_shape_regular without using
    # the simplified updater. Tables use router-based strategy selection.

    def test_process_with_simplified_updater_success(
        self, tag_service, sample_table_shape_data
    ):
        """Test successful simplified updater processing."""
        mock_updater = Mock()
        mock_updater.convert_contentrows_to_2d_array.return_value = [
            ["Item", "Q1 2024"],
            ["Revenue", "$100k"],
        ]
        mock_updater.update_table.return_value = {
            "updates": [
                {
                    "row": 1,
                    "column": 1,
                    "new_value": "$110k",
                    "old_value": "$100k",
                    "source_reference": "Source data",
                }
            ],
            "statistics": {"total_cells_updated": 1},
            "validation_report": {"recommendations": ["Successfully updated"]},
        }

        with patch(
            "services.simplified_table_updater.SimplifiedTableUpdater",
            return_value=mock_updater,
        ):
            result = tag_service._process_with_simplified_updater(
                sample_table_shape_data, "Revenue,$110k", "Update latest numbers", []
            )

        assert result is not None
        assert result["shapeId"] == 123
        assert result["source"] == "simplified_table_updater"
        assert "suggestions" in result
        assert "statistics" in result
        assert "validation_report" in result

    def test_process_with_simplified_updater_no_updates(
        self, tag_service, sample_table_shape_data
    ):
        """Test simplified updater when no updates are found."""
        mock_updater = Mock()
        mock_updater.convert_contentrows_to_2d_array.return_value = [
            ["Item", "Q1 2024"],
            ["Revenue", "$100k"],
        ]
        mock_updater.update_table.return_value = {
            "updates": [],  # No updates
            "statistics": {},
            "validation_report": {},
        }

        with patch(
            "services.simplified_table_updater.SimplifiedTableUpdater",
            return_value=mock_updater,
        ):
            result = tag_service._process_with_simplified_updater(
                sample_table_shape_data, "No matching data", "Update numbers", []
            )

        assert result is None

    def test_process_with_simplified_updater_wrong_shape_type(self, tag_service):
        """Test simplified updater with unsupported shape type."""
        shape_data = {
            "shapeType": "text",
            "contentRows": [["Some text"]],
            "shapeId": 123,
        }

        result = tag_service._process_with_simplified_updater(
            shape_data, "content", "user text", []
        )

        assert result is None


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
