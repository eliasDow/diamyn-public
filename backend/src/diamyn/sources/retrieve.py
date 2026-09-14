"""Load an explicit evidence set. Never silently truncate selected documents."""

from diamyn.storage.documents import Documents


def retrieve(
    documents: Documents, owner: str, source_ids: list[str]
) -> dict[str, dict[str, str]]:
    evidence = {}
    size = 0
    for source_id in source_ids:
        source = documents.get(owner, source_id)
        for passage in source.passages:
            reference = f"{source.id}:{passage.id}"
            item = {
                "document_id": source.id,
                "version": source.version,
                "name": source.name,
                "location": passage.location,
                "text": passage.text,
            }
            size += len(str(item))
            if size > 120_000:
                raise ValueError(
                    "Selected evidence exceeds context budget; use smaller source excerpts"
                )
            evidence[reference] = item
    return evidence
