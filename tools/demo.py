"""Run a scripted revenue update through the task pane API and read it back."""

import argparse
import csv
import io
import json
import os
import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

from diamyn.app import create_app
from diamyn.config import Settings

ROOT = Path(__file__).resolve().parents[1]


class ExampleModel:
    """Only the model response is scripted. Evidence IDs come from the CSV parser."""

    def generate(self, *, instruction: str, context: str, schema: dict) -> str:
        evidence = json.loads(context)["evidence"]
        ref = next(key for key, item in evidence.items() if item["text"] == "$120")
        edit = {
            "kind": "cell",
            "slide_id": 256,
            "shape_id": 2,
            "row": 1,
            "column": 1,
            "replacement": {"value": "$120", "evidence_ids": [ref]},
        }
        return json.dumps({"edits": [edit]})


def run(directory: Path, example: dict) -> dict:
    settings = Settings(
        data_dir=directory,
        auth_mode="development",
        dev_token="synthetic-demo-token-32-characters",
    )
    client = create_app(settings, model=ExampleModel()).test_client()
    client.environ_base["HTTP_AUTHORIZATION"] = "Bearer " + settings.dev_token
    upload = client.post(
        "/sources",
        data={
            "file": (io.BytesIO(example["source_csv"].encode()), "synthetic-income.csv")
        },
    )
    assert upload.status_code == 201, upload.json
    source_id = upload.json["id"]
    tag = {
        "id": "results",
        "name": "Operating results",
        "fileIds": [source_id],
        "content": [
            {
                "slideId": 256,
                "slideIndex": 1,
                "shapeId": 2,
                "shapeType": "table",
                "contentRows": example["table"],
            }
        ],
    }
    result = client.post(
        "/tag-chat",
        json={
            "presentation_id": "synthetic-deck",
            "user_text": "Update revenue from the source.",
            "tags": [tag],
            "linked_files": [{"id": source_id}],
        },
    )
    assert result.status_code == 200, result.json
    saved = client.get("/proposals/" + result.json["proposal_id"])
    assert saved.status_code == 200, saved.json
    proposal = saved.json
    [edit] = proposal["cell_edits"]
    reference = proposal["evidence"][edit["evidence_ids"][0]]
    table = proposal["shapes"][0]["cells"]
    assert (edit["old_value"], edit["new_value"]) == ("$100.00", "$120.00")
    assert table == [example["table"][0], ["Revenue", "$120.00"], example["table"][2]]
    print(f"Revenue            {edit['old_value']} → {edit['new_value']}")
    print(f"Operating margin   {table[2][1]} (unchanged)")
    print(f"Source             {reference['name']} · {reference['location']}")
    return result.json


def preview(result: dict, example: dict):
    npm = shutil.which("npm")
    if not npm or not (ROOT / "frontend/node_modules/vite").exists():
        raise SystemExit("Install Node.js 22 and run npm ci --prefix frontend first.")
    data = {
        "proposal": result,
        "original": example["table"],
        "source": list(csv.reader(io.StringIO(example["source_csv"]))),
    }
    subprocess.run(
        [
            npm,
            "run",
            "dev",
            "--",
            "--host",
            "127.0.0.1",
            "--port",
            "4173",
            "--strictPort",
        ],
        cwd=ROOT / "frontend",
        env={**os.environ, "VITE_DEMO_REVIEW": json.dumps(data)},
        check=True,
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--preview",
        action="store_true",
        help="Show the proposal in the local Lit review UI",
    )
    args = parser.parse_args()
    example = json.loads((ROOT / "examples/quarterly-update.json").read_text())
    with TemporaryDirectory(prefix="diamyn-demo-") as directory:
        result = run(Path(directory), example)
    if args.preview:
        preview(result, example)


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as error:
        raise SystemExit(error.returncode) from None
    except KeyboardInterrupt:
        pass
