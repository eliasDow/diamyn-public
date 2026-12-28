"""The reviewer and PowerPoint must see the same formatted value."""

import pytest
from test_workflow import EVIDENCE, candidate, domain_request

from diamyn.proposals import charts
from diamyn.proposals.tables import match_amount_format
from diamyn.proposals.validation import validate


@pytest.mark.parametrize(
    "original, replacement, expected",
    [
        ("$100.00", "$120", "$120.00"),
        ("$1,200.00", "-$15250.5", "-$15,250.50"),
        ("1,200", "(3500)", "(3,500)"),
        ("18.0%", "21%", "21.0%"),
        ("1.0", "1.235", "1.235"),
        ("18.0%", "21", "21"),
        ("€1,200.00", "$1300", "$1300"),
        ("1,200.00", "01234", "01234"),
        ("£2.00", "pending", "pending"),
        ("2025", "2026", "2026"),
    ],
)
def test_table_display(original, replacement, expected):
    assert match_amount_format(original, replacement) == expected


def test_saved_shape_and_change_list_share_the_formatted_amount():
    request = domain_request()
    request.shapes[0].cells[0][1] = "100.00"
    proposal = validate(request, candidate(), EVIDENCE)
    [edit] = proposal.cell_edits
    assert edit.old_value == request.shapes[0].cells[0][1] == "100.00"
    assert edit.new_value == proposal.shapes[0].cells[0][1] == "120.00"
    assert proposal.evidence["ref"]["text"] == "Revenue 120"


def test_formats_only_after_validating_the_source():
    request = domain_request()
    request.shapes[0].cells[0][1] = "100.00"
    unsupported = candidate(replacement={"value": "120.75", "evidence_ids": ["ref"]})
    with pytest.raises(ValueError, match="evidence"):
        validate(request, unsupported, EVIDENCE)


def test_chart_values_stay_numeric_for_the_embedded_worksheet():
    request = domain_request("chart")
    request.shapes[0].cells[:] = [["Period", "Revenue"], ["Q1", "100.00"]]
    proposal = validate(request, candidate(row=1), EVIDENCE)
    assert proposal.shapes[0].cells[1][1] == "120"


@pytest.mark.parametrize("value", ["1,20", "1,2,3", "9" * 400, "NaN"])
def test_chart_rejects_ambiguous_or_unrepresentable_values(value):
    with pytest.raises(ValueError, match="finite numbers"):
        charts.validate([["Quarter", "Amount"], ["Q1", value]])
