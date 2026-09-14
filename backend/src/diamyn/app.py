"""Composition root: construct dependencies once; no work at import time."""

import json

from flask import Flask, jsonify
from flask_cors import CORS
from pydantic import ValidationError
from werkzeug.exceptions import HTTPException, ServiceUnavailable

from diamyn.api import conversations, proposals, sources, workspaces
from diamyn.api.auth import Identity, authenticated
from diamyn.config import Settings
from diamyn.jobs.runner import BusyError, Runner
from diamyn.proposals.generate import GenerateProposal
from diamyn.sources.ingest import Ingest
from diamyn.storage.documents import Documents
from diamyn.storage.records import Records


class UnconfiguredModel:
    def generate(self, **kwargs):
        raise ServiceUnavailable("Configure GEMINI_API_KEY to generate proposals")


def create_app(settings: Settings | None = None, *, model=None, identity=None) -> Flask:
    settings = settings or Settings.from_env()
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 10_000_000
    CORS(app, origins=list(settings.origins))
    records = Records(settings.data_dir / "records.sqlite3")
    documents = Documents(records)
    if model is None and settings.api_key:
        from diamyn.llm.gemini import Gemini

        model = Gemini(settings.api_key, settings.model)
    app.extensions.update(
        records=records,
        documents=documents,
        ingest=Ingest(documents),
        workflow=GenerateProposal(model or UnconfiguredModel(), documents, records),
        identity=identity or Identity(settings),
        runner=Runner(settings.workers),
        uploads=sources.Uploads(),
    )
    for blueprint in (proposals.bp, sources.bp, workspaces.bp, conversations.bp):
        app.register_blueprint(blueprint)

    @app.get("/health")
    @app.get("/healthz")
    def health():
        return jsonify(status="ok")

    @app.get("/users/access-status")
    @authenticated
    def access_status():
        # The retired access-code program is not a gate on the source release.
        return jsonify(hasAccess=True, accessTier="standard")

    @app.errorhandler(HTTPException)
    def http_error(error):
        return jsonify(error=error.description), error.code

    @app.errorhandler(ValidationError)
    def validation_error(error):
        return jsonify(
            error="Invalid request",
            details=[
                {"location": issue["loc"], "message": issue["msg"]}
                for issue in error.errors(include_input=False, include_context=False)
            ],
        ), 400

    @app.errorhandler(ValueError)
    @app.errorhandler(json.JSONDecodeError)
    def bad_input(error):
        return jsonify(error=str(error)), 422

    @app.errorhandler(LookupError)
    def missing(_error):
        return jsonify(error="Record not found"), 404

    @app.errorhandler(BusyError)
    def busy(error):
        return jsonify(error=str(error)), 429

    @app.errorhandler(Exception)
    def failed(error):
        app.logger.error("Request failed: %s", type(error).__name__)
        return jsonify(error="Unable to complete this request"), 500

    return app
