"""Check one revenue update through the API and write the sample PowerPoint file."""

import argparse
import io
import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

from demo_deck import DECK, EXAMPLES, read_table, updated_deck
from demo_model import TableModel
from diamyn.app import create_app
from diamyn.config import Settings

ROOT = Path(__file__).resolve().parents[1]
CSV = EXAMPLES / "synthetic-income.csv"


def run(directory: Path, model):
    settings = Settings(
        data_dir=directory,
        auth_mode="development",
        dev_token="synthetic-demo-token-32-characters",
    )
    client = create_app(settings, model=model).test_client()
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
    for search in proposal["searches"]:
        print(
            f"Search             {search['search'] or '(full document)'} · {search['matches']} cells returned"
        )
    if len(proposal["cell_edits"]) != 1:
        raise SystemExit(
            f"Expected one revenue change. Questions: {proposal['questions']}"
        )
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
    return updated_deck(edit)


def preview():
    npm = shutil.which("npm")
    if not npm or not (ROOT / "frontend/node_modules/vite").exists():
        raise SystemExit("Install Node.js 22 and run npm ci --prefix frontend first.")
    subprocess.run([npm, "run", "demo"], cwd=ROOT / "frontend", check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--gemini",
        action="store_true",
        help="Use GEMINI_API_KEY to run the sample with up to three billable calls",
    )
    mode.add_argument(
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
    model = TableModel()
    if args.gemini:
        from diamyn.llm.gemini import Gemini

        settings = Settings.from_env()
        if not settings.api_key:
            parser.error("Set GEMINI_API_KEY to run the live sample")
        model = Gemini(settings.api_key, settings.model)
    with TemporaryDirectory(prefix="diamyn-demo-") as directory:
        deck = run(Path(directory), model)
        if args.output:
            args.output.parent.mkdir(parents=True, exist_ok=True)
            try:
                with args.output.open("xb") as output:
                    output.write(deck)
            except FileExistsError:
                parser.error(f"{args.output} already exists. Choose a new filename.")
            print(f"Saved              {args.output}")
        if args.preview:
            preview()


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as error:
        raise SystemExit(error.returncode) from None
    except KeyboardInterrupt:
        pass
