from copy import deepcopy

import pytest

from services.tag_processing.chart_suggestions import build_suggestions_from_compact
from services.tag_processing.suggestions import convert_table_updates_to_suggestions
from services.tag_processing.tables import content_rows_to_table


def test_uses_document_old_values_and_actual_source_references():
    original = [["Metric", "Q1"], ["Revenue", "100"]]
    snapshot = deepcopy(original)
    result = convert_table_updates_to_suggestions(
        [
            {
                "row": 1,
                "column": 1,
                "new_value": "120",
                "old_value": "999",
                "source_reference": "report:page-3",
            },
        ],
        [],
        original,
    )
    assert result[1][1] == {
        "value": "120",
        "oldValue": "100",
        "citation": "report:page-3",
    }
    assert original == snapshot


def test_does_not_invent_citations():
    result = convert_table_updates_to_suggestions(
        [{"row": 0, "column": 0, "new_value": 0}], [], [["1"]]
    )
    assert result[0][0] == {"value": "0", "oldValue": "1", "citation": None}


def test_explicit_new_columns_are_not_duplicated_by_positional_updates():
    result = convert_table_updates_to_suggestions(
        [{"row": 1, "column": 2, "new_value": "120"}],
        [{"header": "Q2", "data": ["120"]}],
        [["Metric", "Q1"], ["Revenue", "100"]],
    )
    assert len(result[0]) == 3
    assert [item["value"] for item in result[0]] == ["Metric", "Q1", "Q2"]


def test_removal_aligns_old_values_by_header():
    result = convert_table_updates_to_suggestions(
        [{"row": 1, "column": 1, "new_value": "130", "citation": "report:page-3"}],
        [],
        [["Metric", "Q1", "Q2"], ["Revenue", "100", "120"]],
        [["Metric", "Q2"], ["Revenue", "130"]],
    )
    assert result[1][1]["oldValue"] == "120"


@pytest.mark.parametrize(
    "row,column", [(-1, 0), (0, -1), (True, 0), (1.5, 0), (1000000, 0)]
)
def test_rejects_invalid_or_excessive_model_positions(row, column):
    with pytest.raises(ValueError):
        convert_table_updates_to_suggestions(
            [{"row": row, "column": column}], [], [["Header"]]
        )


def test_empty_input_stays_empty():
    assert convert_table_updates_to_suggestions([], [], []) == []


def test_normalizes_com_columns_without_mutating_input():
    rows = [
        {
            "cells": [
                {"columnIndex": 1, "value": "100"},
                {"columnIndex": 0, "value": "Revenue"},
            ]
        }
    ]
    snapshot = deepcopy(rows)
    assert content_rows_to_table(rows) == [["Revenue", "100"]]
    assert rows == snapshot


def test_chart_zero_values_and_commas_in_labels_are_preserved():
    result = build_suggestions_from_compact(
        ["New York, NY"], [{"name": "Revenue", "values": [0]}], "source:1"
    )
    assert [item["value"] for item in result[1]] == ["New York, NY", "0"]
