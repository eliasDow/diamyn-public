"""Check the editable PowerPoint fixture independently of the browser preview."""

import io
import unittest
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from demo_deck import DECK, SLIDE, updated_deck

EDIT = {"row": 1, "column": 1, "old_value": "$100.00", "new_value": "$120.00"}


class DemoDeckTest(unittest.TestCase):
    def test_only_the_revenue_text_changes(self):
        with (
            ZipFile(DECK) as original,
            ZipFile(io.BytesIO(updated_deck(EDIT))) as result,
        ):
            self.assertEqual(original.namelist(), result.namelist())
            for part in original.namelist():
                if part != SLIDE:
                    self.assertEqual(original.read(part), result.read(part))
            before = ET.fromstring(original.read(SLIDE))
            after = ET.fromstring(result.read(SLIDE))
            [amount] = [node for node in after.iter() if node.text == "$120.00"]
            amount.text = "$100.00"
            self.assertEqual(ET.tostring(before), ET.tostring(after))

    def test_changed_original_stops_export(self):
        with self.assertRaisesRegex(ValueError, "no longer matches"):
            updated_deck(EDIT | {"old_value": "$98.00"})
