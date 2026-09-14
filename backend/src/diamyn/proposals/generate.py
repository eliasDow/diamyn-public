"""The complete proposal workflow: retrieve, generate, validate, persist."""

import json
from pathlib import Path
from threading import Event

from pydantic import ValidationError

from diamyn.jobs.events import Progress, Publish
from diamyn.llm.client import ModelClient
from diamyn.llm.output import parse_json_object
from diamyn.proposals.models import Candidate, ProposalRequest
from diamyn.proposals.validation import validate
from diamyn.sources.retrieve import retrieve
from diamyn.storage.documents import Documents
from diamyn.storage.records import Records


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
    ):
        def stage(name, message):
            if cancelled is not None and cancelled.is_set():
                raise InterruptedError("Proposal cancelled")
            publish(Progress(name, message))

        stage("loading_sources", "Loading selected source versions")
        evidence = retrieve(self.documents, owner, request.source_ids)
        for shape in request.shapes:
            if shape.kind == "text":
                evidence[f"shape:{shape.slide_id}:{shape.shape_id}"] = {
                    "document_id": "presentation",
                    "version": request.revision,
                    "name": request.presentation_id,
                    "location": f"slide {shape.slide_id}, shape {shape.shape_id}",
                    "text": shape.text,
                }
        context = json.dumps({"request": request.model_dump(), "evidence": evidence})
        if len(context) > 220_000:
            raise ValueError(
                "Request exceeds model context budget; select fewer shapes or sources"
            )
        stage("generating", "Preparing proposed edits")
        output = self.model.generate(
            instruction=self.instructions,
            context=context,
            schema=Candidate.model_json_schema(),
        )
        stage("validating", "Checking targets, source references, and values")
        try:
            candidate = Candidate.model_validate(parse_json_object(output))
        except (ValueError, ValidationError) as error:
            raise ValueError("Model returned an invalid proposal") from error
        proposal = validate(request, candidate, evidence)
        if cancelled is not None and cancelled.is_set():
            raise InterruptedError("Proposal cancelled")
        self.records.create(
            owner, "proposals", proposal.model_dump(), record_id=proposal.id
        )
        return proposal
