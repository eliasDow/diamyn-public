"""
Unit tests for content_manager/crud.py.
Tests the patch_file function with parsedData in allowed_fields.
"""

import os
import sys
from unittest.mock import MagicMock

import pytest

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from content_manager.crud import patch_file


class TestPatchFile:
    """Tests for patch_file function."""

    def setup_method(self):
        """Set up mock database for each test."""
        self.mock_db = MagicMock()
        self.mock_file_ref = MagicMock()
        self.mock_doc = MagicMock()
        self.mock_doc.to_dict.return_value = {
            "name": "test.xlsx",
            "url": "https://storage.googleapis.com/test",
            "parsedData": {"key": "val"},
        }

        # Chain: db.collection('userWorkspaces').document(ws_id).collection('files').document(file_id)
        self.mock_db.collection.return_value.document.return_value.collection.return_value.document.return_value = self.mock_file_ref
        self.mock_file_ref.get.return_value = self.mock_doc

    def test_patch_file_accepts_parsedData_field(self):
        """Test that parsedData passes through to Firestore update."""
        patch_file(self.mock_db, "ws123", "file123", {"parsedData": {"key": "val"}})

        self.mock_file_ref.update.assert_called_once()
        call_args = self.mock_file_ref.update.call_args[0][0]
        assert "parsedData" in call_args
        assert call_args["parsedData"] == {"key": "val"}
        assert "updated" in call_args

    def test_patch_file_accepts_parsedData_with_delete_field(self):
        """Test that firestore.DELETE_FIELD sentinel works for parsedData."""
        from google.cloud import firestore

        patch_file(
            self.mock_db, "ws123", "file123", {"parsedData": firestore.DELETE_FIELD}
        )

        self.mock_file_ref.update.assert_called_once()
        call_args = self.mock_file_ref.update.call_args[0][0]
        assert "parsedData" in call_args
        assert call_args["parsedData"] is firestore.DELETE_FIELD

    def test_patch_file_rejects_unknown_field(self):
        """Test that unknown fields are filtered out, returning None if no valid fields."""
        result = patch_file(self.mock_db, "ws123", "file123", {"unknownField": "val"})

        assert result is None
        self.mock_file_ref.update.assert_not_called()

    def test_patch_file_filters_mixed_fields(self):
        """Test that only allowed fields reach update(), unknown fields are stripped."""
        patch_file(
            self.mock_db,
            "ws123",
            "file123",
            {
                "parsedData": "new_data",
                "badField": "should_be_filtered",
                "name": "renamed.xlsx",
            },
        )

        self.mock_file_ref.update.assert_called_once()
        call_args = self.mock_file_ref.update.call_args[0][0]
        assert "parsedData" in call_args
        assert "name" in call_args
        assert "badField" not in call_args
        assert "updated" in call_args


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
