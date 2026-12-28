"""Translate the retired tag-chat wire format. No model or storage logic here."""

import hashlib
import json

from diamyn.proposals.models import Proposal, ProposalRequest, Shape
from diamyn.proposals.table_data import content_rows_to_table, unchanged_grid


def normalize(
    tags: list,
    instruction: str,
    sources: dict[str, str],
    presentation_id="legacy",
    revision=None,
    source_mode="inline",
):
    shapes = []
    metadata = {}
    for tag in tags:
        slide = tag.get("slideMetadata", {})
        # Older clients omitted fileIds when all sources applied to every tag.
        # An explicit empty list means this tag has no linked sources.
        file_ids = tag.get("fileIds", list(sources))
        if not isinstance(file_ids, list) or any(
            key not in sources for key in file_ids
        ):
            raise ValueError("A tagged source is missing from the request")
        scoped = [sources[key] for key in file_ids]
        for content in tag.get("content", []):
            kind = str(content.get("shapeType", "text")).lower()
            kind = (
                "chart" if "chart" in kind else "table" if "table" in kind else "text"
            )
            if kind == "text" and str(content.get("shapeType", "text")).lower() not in (
                "text",
                "textbox",
            ):
                raise ValueError("Only table, chart, and text shapes are supported")
            nested = content.get("content", {})
            rows = content.get("contentRows") or (
                nested.get("contentRows", []) if isinstance(nested, dict) else []
            )
            cells = [
                [str(value) if value is not None else "" for value in row]
                for row in content_rows_to_table(rows)
            ]
            if kind == "chart" and not cells:
                series = content.get("series", [])
                categories = content.get("categories", [])
                if series and categories:
                    cells = [
                        ["Category", *[s["name"] for s in series]],
                        *[
                            [str(category), *[str(s["values"][i]) for s in series]]
                            for i, category in enumerate(categories)
                        ],
                    ]
            text = content.get("text") or (
                nested
                if isinstance(nested, str)
                else nested.get("text", "")
                if isinstance(nested, dict)
                else ""
            )
            shape = Shape(
                slide_id=content.get("slideId", slide.get("slideId")),
                shape_id=content["shapeId"],
                kind=kind,
                cells=cells if kind != "text" else [],
                text=text or "",
                source_ids=scoped,
            )
            shapes.append(shape)
            metadata[shape.key] = {
                "tag_id": tag["id"],
                "name": tag.get("name", ""),
                "slideIndex": content.get("slideIndex", slide.get("slideIndex", 1)),
            }
    snapshot = json.dumps([shape.model_dump() for shape in shapes], sort_keys=True)
    result = ProposalRequest(
        presentation_id=presentation_id,
        source_mode=source_mode,
        revision=revision or hashlib.sha256(snapshot.encode()).hexdigest(),
        instruction=instruction
        or "Update the selected content using the supplied sources.",
        shapes=shapes,
        source_ids=list(dict.fromkeys(sources.values())),
    )
    return result, metadata


def response(proposal: Proposal, original: ProposalRequest, metadata: dict) -> dict:
    def citation(refs: list[str]) -> str:
        return "; ".join(
            f"{proposal.evidence[ref]['name']} — {proposal.evidence[ref]['location']}"
            for ref in refs
        )

    tags, refinements = {}, []
    before = {shape.key: shape for shape in original.shapes}
    for shape in proposal.shapes:
        meta = metadata[shape.key]
        if shape.kind == "text":
            continue
        grid = unchanged_grid(shape.cells)
        for row_index, row in enumerate(grid):
            for column, cell in enumerate(row):
                old = before[shape.key].cells
                cell["oldValue"] = (
                    old[row_index][column]
                    if row_index < len(old) and column < len(old[row_index])
                    else ""
                )
        for edit in proposal.cell_edits:
            if edit.key == shape.key:
                cell = grid[edit.row][edit.column]
                cell["citation"] = citation(edit.evidence_ids)
        tag = tags.setdefault(
            meta["tag_id"], {"id": meta["tag_id"], "name": meta["name"], "content": []}
        )
        tag["content"].append(
            {
                "shapeId": shape.shape_id,
                "slideId": shape.slide_id,
                "slideIndex": meta["slideIndex"],
                "shapeType": shape.kind,
                "suggestions": grid,
            }
        )
    for edit in proposal.text_edits:
        refinements.append(
            {
                "shapeId": edit.shape_id,
                "slideId": edit.slide_id,
                "slideIndex": metadata[edit.key]["slideIndex"],
                "originalText": edit.old_text,
                "suggestedText": edit.new_text,
                "reasoning": citation(edit.evidence_ids),
            }
        )
    return {
        "updated_tags": list(tags.values()),
        "text_refinements": refinements,
        "proposal_id": proposal.id,
        "revision": proposal.revision,
        "questions": proposal.questions,
        "warnings": proposal.warnings,
    }
