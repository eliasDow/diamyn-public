"""Build a proposal on copies of the selected shapes. Reject the batch on any error."""

from uuid import uuid4

from diamyn.proposals import charts, tables
from diamyn.proposals.evidence import check_evidence
from diamyn.proposals.models import (
    Candidate,
    CellChange,
    CellEdit,
    Proposal,
    ProposalRequest,
    TextChange,
    TextEdit,
)


def validate(
    request: ProposalRequest, candidate: Candidate, evidence: dict[str, dict[str, str]]
) -> Proposal:
    originals = {shape.key: shape for shape in request.shapes}
    proposed = {key: shape.model_copy(deep=True) for key, shape in originals.items()}
    text_edits: list[TextEdit] = []
    cell_edits: list[CellEdit] = []
    touched_text = set()
    touched_cells = set()

    for change in candidate.edits:
        shape = originals.get(change.key)
        if shape is None:
            raise ValueError("Proposal targets an unselected shape")
        allowed = (
            shape.source_ids if shape.source_ids is not None else request.source_ids
        )

        if isinstance(change, TextChange):
            if shape.kind != "text":
                raise ValueError("Text edit targets a non-text shape")
            if shape.key in touched_text:
                raise ValueError("Duplicate text edit")
            touched_text.add(shape.key)
            replacement = change.replacement
            check_evidence(shape, replacement, allowed, evidence)
            if replacement.value != shape.text:
                text_edits.append(
                    TextEdit(
                        slide_id=shape.slide_id,
                        shape_id=shape.shape_id,
                        old_text=shape.text,
                        new_text=replacement.value,
                        evidence_ids=replacement.evidence_ids,
                    )
                )
                proposed[shape.key] = shape.model_copy(
                    update={"text": replacement.value}
                )
            continue

        if shape.kind == "text":
            raise ValueError("Cell edit targets a text shape")
        values = (
            [change.replacement] if isinstance(change, CellChange) else change.values
        )
        for value in values:
            check_evidence(shape, value, allowed, evidence)

        for edit in tables.apply(
            proposed[shape.key].cells, change, match_format=shape.kind == "table"
        ):
            key = (*shape.key, edit.row, edit.column)
            if key in touched_cells:
                raise ValueError("Conflicting edits for the same cell")
            touched_cells.add(key)
            if edit.new_value != edit.old_value:
                cell_edits.append(edit)

    for shape in proposed.values():
        if shape.kind == "chart":
            charts.validate(shape.cells)

    return Proposal(
        id=uuid4().hex,
        presentation_id=request.presentation_id,
        revision=request.revision,
        shapes=list(proposed.values()),
        cell_edits=cell_edits,
        text_edits=text_edits,
        evidence=evidence,
        questions=candidate.questions,
        warnings=[
            "Check that each citation supports the metric, period, unit and wording before applying edits."
        ],
    )
