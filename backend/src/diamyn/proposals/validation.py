"""Validate the entire batch before returning any edits. No provider calls here."""

import re
from copy import deepcopy
from uuid import uuid4

from diamyn.proposals import charts, tables, text
from diamyn.proposals.models import (
    AppendRow,
    Candidate,
    CellChange,
    CellEdit,
    Proposal,
    ProposalRequest,
    TextChange,
)


def supported(value: str, passages: list[str]) -> bool:
    if not value:
        return True
    # Formatting-only commas and currency symbols can differ between cells and PDFs.
    normalize = lambda s: s.replace(",", "").replace("$", "").replace("€", "").strip()
    needle = normalize(value)
    return bool(needle) and any(
        re.search(r"(?<![\w.])" + re.escape(needle) + r"(?![\w.])", normalize(passage))
        for passage in passages
    )


def validate(
    request: ProposalRequest, candidate: Candidate, evidence: dict
) -> Proposal:
    originals = {shape.key: shape for shape in request.shapes}
    resulting = {key: deepcopy(shape.cells) for key, shape in originals.items()}
    cell_references, text_edits, touched = {}, [], set()
    for change in candidate.edits:
        shape = originals.get(change.key)
        if shape is None:
            raise ValueError("Proposal targets an unselected shape")
        values = (
            [change.replacement]
            if isinstance(change, (CellChange, TextChange))
            else change.values
        )
        for value in values:
            if any(ref not in evidence for ref in value.evidence_ids):
                raise ValueError("Proposal cites evidence outside this request")
            allowed = (
                shape.source_ids if shape.source_ids is not None else request.source_ids
            )
            if any(
                evidence[ref]["document_id"] not in [*allowed, "presentation"]
                for ref in value.evidence_ids
            ):
                raise ValueError("Evidence is not linked to this shape")
            if not isinstance(change, TextChange):
                external = [
                    evidence[ref]["text"]
                    for ref in value.evidence_ids
                    if evidence[ref]["document_id"] != "presentation"
                ]
                if not supported(value.value, external):
                    raise ValueError(
                        "Proposed cell value is not present in cited source evidence"
                    )
        if isinstance(change, TextChange):
            if change.key in touched:
                raise ValueError("Duplicate text edit")
            touched.add(change.key)
            text_edits.append(text.edit(shape, change))
            continue
        if shape.kind == "text":
            raise ValueError("Cell edit targets a text shape")
        cells = resulting[change.key]
        if isinstance(change, CellChange):
            positions = [(change.row, change.column)]
        elif isinstance(change, AppendRow):
            positions = [(len(cells), index) for index in range(len(change.values))]
        else:
            positions = [
                (index, len(cells[0]) if cells else 0)
                for index in range(len(change.values))
            ]
        for position, value in zip(positions, values):
            key = (*change.key, *position)
            if key in cell_references:
                raise ValueError("Conflicting edits for the same cell")
            cell_references[key] = value.evidence_ids
        tables.apply(cells, change)
    edits, final_shapes = [], []
    for key, shape in originals.items():
        cells = resulting[key]
        if shape.kind == "chart":
            charts.validate(cells)
        final_shapes.append(shape.model_copy(update={"cells": cells}))
        for row_index, row in enumerate(cells):
            for column, value in enumerate(row):
                old = (
                    shape.cells[row_index][column]
                    if row_index < len(shape.cells)
                    and column < len(shape.cells[row_index])
                    else ""
                )
                if (
                    value != old
                    or row_index >= len(shape.cells)
                    or column >= len(shape.cells[row_index])
                ):
                    edits.append(
                        CellEdit(
                            slide_id=shape.slide_id,
                            shape_id=shape.shape_id,
                            row=row_index,
                            column=column,
                            old_value=old,
                            new_value=value,
                            evidence_ids=cell_references[(*key, row_index, column)],
                        )
                    )
    return Proposal(
        id=uuid4().hex,
        presentation_id=request.presentation_id,
        revision=request.revision,
        shapes=final_shapes,
        cell_edits=edits,
        text_edits=[edit for edit in text_edits if edit.new_text != edit.old_text],
        evidence=evidence,
        questions=candidate.questions,
        warnings=[
            "References identify supplied evidence; metric, period, unit, and text entailment still require review."
        ],
    )
