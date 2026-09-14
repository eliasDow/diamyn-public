import json

import pytest

from diamyn.app import create_app
from diamyn.config import Settings


class Model:
    def __init__(self):
        self.calls = []
        self.output = None

    def generate(self, **kwargs):
        context = json.loads(kwargs["context"])
        self.calls.append(context)
        if self.output is not None:
            return self.output
        reference = next(
            key for key, item in context["evidence"].items() if item["text"] == "120"
        )
        shape = context["request"]["shapes"][0]
        return json.dumps(
            {
                "edits": [
                    {
                        "kind": "cell",
                        "slide_id": shape["slide_id"],
                        "shape_id": shape["shape_id"],
                        "row": 1,
                        "column": 1,
                        "replacement": {"value": "120", "evidence_ids": [reference]},
                    }
                ]
            }
        )


@pytest.fixture
def app(tmp_path):
    application = create_app(
        Settings(data_dir=tmp_path),
        model=Model(),
        identity=lambda header: header[7:]
        if header in ("Bearer alice", "Bearer bob")
        else "",
    )
    application.config["TESTING"] = True
    return application


@pytest.fixture
def client(app):
    client = app.test_client()
    client.environ_base["HTTP_AUTHORIZATION"] = "Bearer alice"
    return client
