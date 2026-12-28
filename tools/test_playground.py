"""Exercise the same model, retrieval and export used by the public demo."""

import base64
import io
import json
import unittest
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from demo_deck import DECK, SLIDE
from demo_model import classify, csv_values
from playground import export, propose, review


class PlaygroundTests(unittest.TestCase):
    def test_synonym_retries_after_empty_search(self):
        result = review("Refresh sales", "147.5", "25")
        self.assertEqual(
            [(s["search"], s["matches"]) for s in result["searches"]],
            [("Sales", 0), ("Revenue", 4)],
        )
        [edit] = result["edits"]
        self.assertEqual(edit["new_value"], "$147.50")
        self.assertEqual(edit["row"], 1)

    def test_abstains_when_a_metric_is_missing_or_ambiguous(self):
        for prompt in (
            "Update expenses",
            "Update margin",
            "Don't update revenue",
            "Raise sales by 15%",
            "Use 2024 revenue",
        ):
            with self.subTest(prompt=prompt):
                result = review(prompt, "200", "")
                self.assertEqual(result["edits"], [])
                self.assertTrue(result["proposal"]["questions"])

    def test_matching_and_unchanged_rows(self):
        self.assertEqual(
            classify("Refresh revenues and margin"), ["Revenue", "Operating margin"]
        )
        self.assertEqual(classify("top line"), ["Revenue"])
        self.assertEqual(review("both", "100", "18")["edits"], [])
        self.assertEqual([e["row"] for e in review("margin", "233", "0")["edits"]], [2])

    def test_lookup_uses_row_labels_not_fixed_csv_coordinates(self):
        self.assertEqual(
            csv_values(
                {
                    "label": {"location": "Sheet1!R9C1", "text": "Revenue"},
                    "value": {"location": "Sheet1!R9C2", "text": "$245"},
                }
            ),
            {"Revenue": ("value", "$245")},
        )

    def test_invalid_input_cannot_add_csv_rows(self):
        with self.assertRaises(ValueError):
            review("Update both", "1\nExpenses,5", "20")

    def test_download_changes_only_the_reviewed_runs(self):
        result = json.loads(
            propose(
                json.dumps(
                    {"instruction": "Both", "revenue": "297.1", "margin": "22.4"}
                )
            )
        )
        self.assertEqual(len(result["searches"]), 2)
        self.assertEqual(len(result["edits"]), 2)
        data = base64.b64decode(export(json.dumps(result["edits"])))
        with ZipFile(DECK) as original, ZipFile(io.BytesIO(data)) as updated:
            before = ET.fromstring(original.read(SLIDE))
            after = ET.fromstring(updated.read(SLIDE))
            for new, old in [("$297.10", "$100.00"), ("22.4%", "18%")]:
                [run] = [node for node in after.iter() if node.text == new]
                run.text = old
            self.assertEqual(ET.tostring(before), ET.tostring(after))
