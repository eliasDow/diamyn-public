"""A rewrite may change the prose, but its figures must come from a citation."""

import pytest

from diamyn.proposals.evidence import check_evidence
from diamyn.proposals.models import EvidenceValue, Shape

SHAPE = Shape(slide_id=1, shape_id=2, kind="text", text="Q1 revenue was $100.")
SLIDE = "shape:1:2"
EVIDENCE = {
    SLIDE: {"document_id": "presentation", "text": SHAPE.text},
    "report": {"document_id": "source", "text": "Sales $120, margin 18%, loss (40)"},
}


def check(text, *refs):
    value = EvidenceValue(value=text, evidence_ids=list(refs))
    check_evidence(SHAPE, value, ["source"], EVIDENCE)


@pytest.mark.parametrize(
    "text",
    [
        " ",
        "Sales were $999.",
        "Sales were $120M.",
        "Sales were €120.",
        "Q2 revenue rose.",
        "Margin was 18.",
        "Margin was -18%.",
        "Profit was 40.",
    ],
)
def test_unsupported_rewrite(text):
    with pytest.raises(ValueError):
        check(text, SLIDE, "report")


def test_each_figure_must_be_in_the_cited_subset():
    sentence = "Q1 sales reached $120.00."
    with pytest.raises(ValueError, match="citations"):
        check(sentence, SLIDE)
    with pytest.raises(ValueError, match="citations"):
        check(sentence, "report")
    check(sentence, SLIDE, "report")
    check("Margin was 18%.", "report")
