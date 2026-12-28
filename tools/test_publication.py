"""Check publication rules against a disposable Git index."""

import io
import subprocess
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from tempfile import TemporaryDirectory

from check_publication import check


class PublicationTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.git("init", "--quiet")
        (self.root / ".gitignore").write_text(".env*\n!.env.example\n*.sqlite3\nbin/\n")

    def git(self, *args):
        subprocess.run(["git", *args], cwd=self.root, check=True)

    def scan(self):
        output = io.StringIO()
        with redirect_stdout(output):
            failed = check(self.root)
        return failed, output.getvalue()

    def test_local_environment_is_ignored_but_tracked_environment_fails(self):
        (self.root / ".env.local").write_text("private-value")
        (self.root / ".env.example").write_text("GEMINI_API_KEY=")
        self.assertFalse(self.scan()[0])
        self.git("add", "-f", ".env.local")
        failed, report = self.scan()
        self.assertTrue(failed)
        self.assertIn(".env.local: excluded artifact", report)
        self.assertNotIn("private-value", report)

    def test_force_added_database_and_build_output_are_reported(self):
        (self.root / "bin").mkdir()
        (self.root / "bin" / "output").touch()
        (self.root / "records.sqlite3").touch()
        self.git("add", "-f", "bin/output", "records.sqlite3")
        failed, report = self.scan()
        self.assertTrue(failed)
        self.assertIn("bin/output", report)
        self.assertIn("records.sqlite3", report)

    def test_untracked_files_and_examples_are_checked_without_printing_keys(self):
        sample = "ghp_" + "A" * 36
        (self.root / ".env.example").write_text(sample)
        (self.root / "new file.md").write_text(sample)
        failed, report = self.scan()
        self.assertTrue(failed)
        self.assertIn("new file.md: GitHub token", report)
        self.assertIn(".env.example: GitHub token", report)
        self.assertNotIn(sample, report)
