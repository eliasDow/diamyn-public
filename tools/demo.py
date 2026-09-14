"""Run the real proposal transformation on synthetic data without cloud credentials."""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from services.model_output import parse_json_object
from services.tag_processing.suggestions import convert_table_updates_to_suggestions


def main():
    example = json.loads((ROOT / "examples/quarterly-update.json").read_text())
    proposal = parse_json_object(json.dumps(example["model_output"]))
    grid = convert_table_updates_to_suggestions(
        updates=proposal["updates"],
        new_columns=[],
        table_2d=example["table"],
    )
    print("Diamyn · synthetic proposal review (no model call or PowerPoint write)\n")
    for row in grid:
        for item in row:
            if item["value"] != item["oldValue"]:
                print(f"{item['oldValue']} → {item['value']}  [{item['citation']}]")
    print(
        "\nThe model claimed an old value of 999. The selected table correctly supplied 100."
    )
    print("Operating margin stays unchanged because no supporting update was supplied.")


if __name__ == "__main__":
    main()
