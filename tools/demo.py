"""Run the proposal agent offline with a scripted search and a real PowerPoint table."""

import argparse
import io
import json
import os
import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

from demo_deck import DECK, EXAMPLES, read_table, updated_deck
from diamyn.app import create_app
from diamyn.config import Settings

ROOT = Path(__file__).resolve().parents[1]
CSV = EXAMPLES / "synthetic-income.csv"


class ExampleModel:
    """Script the two model decisions. The search and validation run normally."""

    def generate(self, *, instruction: str, context: str, schema: dict) -> str:
        state = json.loads(context)
        if not state["searches"]:
            return json.dumps(
                {"search": "Revenue", "source_ids": list(state["sources"])}
            )
        [shape] = state["request"]["shapes"]
        ref, passage = next(
            (key, item)
            for key, item in state["evidence"].items()
            if item["location"] == "Sheet1!R2C2"
        )
        edit = {
            "kind": "cell",
            "slide_id": shape["slide_id"],
            "shape_id": shape["shape_id"],
            "row": 1,
            "column": 1,
            "replacement": {"value": passage["text"], "evidence_ids": [ref]},
        }
        return json.dumps({"edits": [edit]})


def run(directory: Path):
    settings = Settings(
        data_dir=directory,
        auth_mode="development",
        dev_token="synthetic-demo-token-32-characters",
    )
    client = create_app(settings, model=ExampleModel()).test_client()
    client.environ_base["HTTP_AUTHORIZATION"] = "Bearer " + settings.dev_token
    upload = client.post(
        "/sources", data={"file": (io.BytesIO(CSV.read_bytes()), CSV.name)}
    )
    assert upload.status_code == 201, upload.json
    source_id = upload.json["id"]
    shape = read_table()
    tag = {
        "id": "results",
        "name": "Operating results",
        "fileIds": [source_id],
        "content": [shape],
    }
    result = client.post(
        "/tag-chat",
        json={
            "presentation_id": DECK.stem,
            "user_text": "Update revenue from the source.",
            "source_mode": "search",
            "tags": [tag],
            "linked_files": [{"id": source_id}],
        },
    )
    assert result.status_code == 200, result.json
    saved = client.get("/proposals/" + result.json["proposal_id"])
    assert saved.status_code == 200, saved.json
    proposal = saved.json
    [edit] = proposal["cell_edits"]
    assert (edit["slide_id"], edit["shape_id"]) == (shape["slideId"], shape["shapeId"])
    reference = proposal["evidence"][edit["evidence_ids"][0]]
    table = proposal["shapes"][0]["cells"]
    original = shape["contentRows"]
    assert (edit["old_value"], edit["new_value"]) == ("$100.00", "$120.00")
    assert table == [original[0], ["Revenue", "$120.00"], original[2]]
    print(f"Revenue            {edit['old_value']} → {edit['new_value']}")
    print(f"Operating margin   {table[2][1]} (unchanged)")
    print(f"Source             {reference['name']} · {reference['location']}")
    return {
        "proposal": result.json,
        "original": original,
        "source": reference,
    }, updated_deck(edit)


def preview(review: dict, deck: bytes, public: Path):
    npm = shutil.which("npm")
    if not npm or not (ROOT / "frontend/node_modules/vite").exists():
        raise SystemExit("Install Node.js 22 and run npm ci --prefix frontend first.")
    # Only the synthetic example belongs in Vite's public directory.
    public.mkdir()
    (public / "review.json").write_text(json.dumps(review), encoding="utf-8")
    shutil.copyfile(DECK, public / DECK.name)
    (public / "updated.pptx").write_bytes(deck)
    subprocess.run(
        [npm, "run", "dev", "--", "--host", "127.0.0.1", "--port", "4173"],
        cwd=ROOT / "frontend",
        env={**os.environ, "DIAMYN_DEMO_DIR": str(public), "VITE_DEMO_REVIEW": "1"},
        check=True,
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--preview",
        action="store_true",
        help="Review the change at http://127.0.0.1:4173",
    )
    parser.add_argument(
        "--output", type=Path, help="Save the updated sample as a new .pptx file"
    )
    args = parser.parse_args()
    if args.output and args.output.suffix.lower() != ".pptx":
        parser.error("--output must end in .pptx")
    with TemporaryDirectory(prefix="diamyn-demo-") as directory:
        review, deck = run(Path(directory))
        if args.output:
            args.output.parent.mkdir(parents=True, exist_ok=True)
            try:
                with args.output.open("xb") as output:
                    output.write(deck)
            except FileExistsError:
                parser.error(f"{args.output} already exists. Choose a new filename.")
            print(f"Saved              {args.output}")
        if args.preview:
            preview(review, deck, Path(directory) / "public")


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as error:
        raise SystemExit(error.returncode) from None
    except KeyboardInterrupt:
        pass
