"""Application contracts. No HTTP, storage, or provider SDK objects belong here."""

from typing import Annotated, Literal

from pydantic import Field, StrictInt, StrictStr, model_validator

from diamyn.contracts import Contract, Identifier, Index, Text


class Shape(Contract):
    slide_id: Annotated[StrictInt, Field(ge=0)]
    shape_id: Annotated[StrictInt, Field(ge=0)]
    kind: Literal["table", "chart", "text"]
    cells: list[list[Text]] = Field(default_factory=list)
    text: Text = ""
    source_ids: list[Identifier] | None = None

    @model_validator(mode="after")
    def dimensions(self):
        width = len(self.cells[0]) if self.cells else 0
        if any(len(row) != width for row in self.cells):
            raise ValueError("Selected table must be rectangular")
        if len(self.cells) * max(width, 1) > 10_000 or width > 10_000:
            raise ValueError("Selected table exceeds 10,000 cells")
        if self.kind == "text" and self.cells:
            raise ValueError("Text shapes cannot contain cells")
        return self

    @property
    def key(self):
        return self.slide_id, self.shape_id


class ProposalRequest(Contract):
    presentation_id: Identifier
    revision: Identifier
    instruction: Annotated[StrictStr, Field(min_length=1, max_length=10_000)]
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


class Target(Contract):
    slide_id: Annotated[StrictInt, Field(ge=0)]
    shape_id: Annotated[StrictInt, Field(ge=0)]

    @property
    def key(self):
        return self.slide_id, self.shape_id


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


class Candidate(Contract):
    edits: Annotated[list[Change], Field(max_length=1000)] = Field(default_factory=list)
    questions: Annotated[list[Text], Field(max_length=20)] = Field(default_factory=list)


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
    questions: list[str]
    warnings: list[str]
