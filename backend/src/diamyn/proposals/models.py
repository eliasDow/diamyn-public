"""Snapshot, model output and review contracts for a single proposal."""

from typing import Annotated, Literal

from pydantic import Field, StrictInt, StrictStr, model_validator

from diamyn.contracts import Contract, Identifier, Index, Text
from diamyn.proposals.table_data import check_dimensions


class Target(Contract):
    slide_id: Annotated[StrictInt, Field(ge=0)]
    shape_id: Annotated[StrictInt, Field(ge=0)]

    @property
    def key(self) -> tuple[int, int]:
        return self.slide_id, self.shape_id


class Shape(Target):
    kind: Literal["table", "chart", "text"]
    cells: list[list[Text]] = Field(default_factory=list)
    text: Text = ""
    source_ids: list[Identifier] | None = None

    @model_validator(mode="after")
    def dimensions(self):
        width = len(self.cells[0]) if self.cells else 0
        if any(len(row) != width for row in self.cells):
            raise ValueError("Selected table must be rectangular")
        check_dimensions(len(self.cells), width)
        if self.kind == "text" and self.cells:
            raise ValueError("Text shapes cannot contain cells")
        return self


class ProposalRequest(Contract):
    presentation_id: Identifier
    revision: Identifier
    instruction: Annotated[StrictStr, Field(min_length=1, max_length=10_000)]
    source_mode: Literal["inline", "search"] = "inline"
    shapes: Annotated[list[Shape], Field(min_length=1, max_length=50)]
    source_ids: Annotated[list[Identifier], Field(max_length=20)]

    @model_validator(mode="after")
    def unique_targets(self):
        if len({shape.key for shape in self.shapes}) != len(self.shapes):
            raise ValueError("Duplicate shape targets")
        if len(set(self.source_ids)) != len(self.source_ids):
            raise ValueError("Duplicate source IDs")
        for shape in self.shapes:
            if shape.source_ids is not None and not set(shape.source_ids) <= set(
                self.source_ids
            ):
                raise ValueError("Shape references an unselected source")
        return self


class EvidenceValue(Contract):
    value: Text
    evidence_ids: Annotated[list[Identifier], Field(min_length=1, max_length=10)]


class CellChange(Target):
    kind: Literal["cell"]
    row: Index
    column: Index
    replacement: EvidenceValue


class TextChange(Target):
    kind: Literal["text"]
    replacement: EvidenceValue


class AppendRow(Target):
    kind: Literal["append_row"]
    values: Annotated[list[EvidenceValue], Field(min_length=1, max_length=1000)]


class AppendColumn(Target):
    kind: Literal["append_column"]
    values: Annotated[list[EvidenceValue], Field(min_length=1, max_length=1000)]


Change = Annotated[
    CellChange | TextChange | AppendRow | AppendColumn, Field(discriminator="kind")
]


class SourceSearch(Contract):
    search: Annotated[StrictStr, Field(max_length=160)]
    source_ids: Annotated[list[Identifier], Field(min_length=1, max_length=20)]


class SearchResult(SourceSearch):
    matches: int


class Candidate(Contract):
    edits: Annotated[list[Change], Field(max_length=1000)] = Field(default_factory=list)
    questions: Annotated[list[Text], Field(max_length=20)] = Field(default_factory=list)

    @model_validator(mode="after")
    def explicit_answer(self):
        if "edits" not in self.model_fields_set and not self.questions:
            raise ValueError("Return edits or a question")
        if any(not question.strip() for question in self.questions):
            raise ValueError("Questions must not be blank")
        return self


class CellEdit(Target):
    row: Index
    column: Index
    old_value: Text
    new_value: Text
    evidence_ids: list[Identifier]


class TextEdit(Target):
    old_text: Text
    new_text: Text
    evidence_ids: list[Identifier]


class Proposal(Contract):
    id: Identifier
    presentation_id: Identifier
    revision: Identifier
    shapes: list[Shape]
    cell_edits: list[CellEdit]
    text_edits: list[TextEdit]
    evidence: dict[str, dict[str, str]]
    searches: list[SearchResult] = Field(default_factory=list)
    questions: list[str]
    warnings: list[str]
