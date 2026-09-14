"""Text changes retain the exact original text for review and stale-state checks."""

from diamyn.proposals.models import Shape, TextChange, TextEdit


def edit(shape: Shape, change: TextChange) -> TextEdit:
    if shape.kind != "text":
        raise ValueError("Text edit targets a non-text shape")
    return TextEdit(
        slide_id=shape.slide_id,
        shape_id=shape.shape_id,
        old_text=shape.text,
        new_text=change.replacement.value,
        evidence_ids=change.replacement.evidence_ids,
    )
