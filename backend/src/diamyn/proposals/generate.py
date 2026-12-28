"""Run a bounded evidence search and save only a validated proposal."""

import json
from pathlib import Path
from threading import Event

from pydantic import TypeAdapter

from diamyn.jobs.events import Progress, Publish
from diamyn.llm.client import ModelClient
from diamyn.llm.output import parse_json_object
from diamyn.proposals.models import (
    Candidate,
    Proposal,
    ProposalRequest,
    SearchResult,
    SourceSearch,
)
from diamyn.proposals.validation import validate
from diamyn.sources.retrieve import MAX_EVIDENCE_CHARS, retrieve
from diamyn.storage.documents import Documents
from diamyn.storage.records import Records

MAX_TURNS = 3
DECISION = TypeAdapter(SourceSearch | Candidate)
FINAL = TypeAdapter(Candidate)


class GenerateProposal:
    def __init__(self, model: ModelClient, documents: Documents, records: Records):
        self.model, self.documents, self.records = model, documents, records
        self.instructions = (Path(__file__).parent / "prompts/proposal.txt").read_text()

    def run(
        self,
        owner: str,
        request: ProposalRequest,
        publish: Publish = lambda _: None,
        cancelled: Event | None = None,
    ) -> Proposal:
        def stage(name, message):
            if cancelled is not None and cancelled.is_set():
                raise InterruptedError("Proposal cancelled")
            publish(Progress(name, message))

        stage("loading_sources", "Loading selected source versions")
        sources = {key: self.documents.get(owner, key) for key in request.source_ids}
        search = request.source_mode == "search"
        evidence = {} if search else retrieve(sources.values())
        for shape in request.shapes:
            if shape.kind == "text":
                evidence[f"shape:{shape.slide_id}:{shape.shape_id}"] = {
                    "document_id": "presentation",
                    "version": request.revision,
                    "name": request.presentation_id,
                    "location": f"slide {shape.slide_id}, shape {shape.shape_id}",
                    "text": shape.text,
                }

        searches: list[SearchResult] = []
        context = {
            "request": request.model_dump(),
            "sources": {key: doc.name for key, doc in sources.items()},
            "evidence": evidence,
        }
        turns = MAX_TURNS if search else 1
        for turn in range(1, turns + 1):
            last = turn == turns
            contract = DECISION if sources and not last else FINAL
            context["turns_remaining"] = turns - turn
            context["searches"] = [result.model_dump() for result in searches]
            serialized = json.dumps(context)
            if len(serialized) > 220_000:
                raise ValueError(
                    "Request exceeds model context budget. Select fewer shapes or sources."
                )
            stage("generating", f"Reviewing evidence (step {turn} of {turns})")
            output = self.model.generate(
                instruction=self.instructions,
                context=serialized,
                schema=contract.json_schema(),
            )
            try:
                decision = contract.validate_python(parse_json_object(output))
            except ValueError as error:
                raise ValueError("Model returned an invalid proposal") from error

            if isinstance(decision, SourceSearch):
                keys = set(decision.source_ids)
                if not keys <= sources.keys():
                    raise ValueError("Search requested an unselected source")
                stage("loading_sources", "Searching selected documents")
                matches = retrieve(
                    (doc for key, doc in sources.items() if key in keys),
                    decision.search.strip(),
                )
                evidence.update(matches)
                if len(json.dumps(evidence)) > MAX_EVIDENCE_CHARS:
                    raise ValueError("Combined searches exceed the evidence budget")
                searches.append(
                    SearchResult(
                        search=decision.search.strip(),
                        source_ids=decision.source_ids,
                        matches=len(matches),
                    )
                )
                continue

            stage("validating", "Checking targets, source references, and values")
            try:
                proposal = validate(request, decision, evidence)
                break
            except ValueError as error:
                if last:
                    raise
                # A rejected draft is feedback only. Recheck its replacement from scratch.
                context["rejected"] = {
                    "draft": decision.model_dump(),
                    "reason": str(error),
                }
                stage("validating", "Requesting a correction to the rejected draft")

        if cancelled is not None and cancelled.is_set():
            raise InterruptedError("Proposal cancelled")
        proposal = proposal.model_copy(update={"searches": searches})
        self.records.create(
            owner, "proposals", proposal.model_dump(), record_id=proposal.id
        )
        return proposal
