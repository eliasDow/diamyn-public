"""Deterministic contract evaluations, including a documented semantic limitation."""

import json
from pathlib import Path

import pytest
from test_workflow import EVIDENCE, domain_request

from diamyn.proposals.models import Candidate
from diamyn.proposals.validation import validate

CASES = json.loads((Path(__file__).parents[1] / "evals/cases.json").read_text())


@pytest.mark.parametrize("case", CASES, ids=lambda case: case["name"])
def test_validation_cases(case):
    candidate = Candidate.model_validate(
        {
            "edits": [
                {
                    "kind": "cell",
                    "slide_id": 1,
                    "shape_id": 2,
                    "row": 0,
                    "column": 1,
                    "replacement": {
                        "value": case["value"],
                        "evidence_ids": [case["reference"]],
                    },
                }
            ]
        }
    )
    evidence = {"source": EVIDENCE["ref"] | {"text": case["evidence"]}}
    if case["accepted"]:
        assert (
            validate(domain_request(), candidate, evidence).cell_edits[0].new_value
            == case["value"]
        )
    else:
        with pytest.raises(ValueError):
            validate(domain_request(), candidate, evidence)
