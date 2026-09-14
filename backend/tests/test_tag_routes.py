"""
Unit tests for tag processing routes.
Tests streaming and regular tag processing endpoints.
"""

import json
import os
import sys
from unittest.mock import patch

import pytest

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from flask import Flask

from routes.tag_routes import tag_bp


class TestTagRoutesSetup:
    def setup_method(self):
        self.app = Flask(__name__)
        self.app.register_blueprint(tag_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    def test_blueprint_registration(self):
        assert "tags" in self.app.blueprints

    def test_blueprint_name(self):
        blueprint = self.app.blueprints["tags"]
        assert blueprint.name == "tags"


class TestTagChatStreamEndpoint:
    def setup_method(self):
        self.app = Flask(__name__)
        self.app.register_blueprint(tag_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    @patch("routes.tag_routes.log_structured")
    @patch("llm.tag_chat_llm")
    def test_tag_chat_stream_json_request(self, mock_llm, mock_log):
        mock_llm.return_value = {
            "tag_updates": [{"tag_id": "tag1", "new_value": "Updated"}],
            "summary": "Done",
        }
        data = {
            "user_text": "Update tags",
            "tags": [{"id": "tag1", "value": "Original"}],
            "linked_files": [],
        }
        response = self.client.post(
            "/tag-chat/stream", data=json.dumps(data), content_type="application/json"
        )
        assert response.status_code == 200
        assert response.mimetype == "text/event-stream"

    @patch("routes.tag_routes.log_structured")
    @patch("llm.tag_chat_llm")
    def test_tag_chat_stream_no_data(self, mock_llm, mock_log):
        mock_llm.return_value = {"tag_updates": [], "summary": "No updates"}
        response = self.client.post(
            "/tag-chat/stream", data="{}", content_type="application/json"
        )
        assert response.status_code == 200


class TestTagChatEndpoint:
    def setup_method(self):
        self.app = Flask(__name__)
        self.app.register_blueprint(tag_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    @patch("routes.tag_routes.log_structured")
    @patch("llm.tag_chat_llm")
    def test_tag_chat_json_request_success(self, mock_llm, mock_log):
        mock_llm.return_value = {
            "tag_updates": [{"tag_id": "tag1", "new_value": "Updated"}],
            "summary": "Done",
        }
        data = {
            "user_text": "Update",
            "tags": [{"id": "tag1", "value": "v1"}],
            "linked_files": [{"id": "f1"}],
        }
        response = self.client.post(
            "/tag-chat", data=json.dumps(data), content_type="application/json"
        )
        assert response.status_code == 200
        result = json.loads(response.data)
        assert "tag_updates" in result
        mock_llm.assert_called_once()
        call_args = mock_llm.call_args
        assert call_args[0][0] == data["tags"]
        assert call_args[1]["action"] == "add"

    @patch("routes.tag_routes.log_structured")
    @patch("llm.tag_chat_llm")
    def test_tag_chat_no_data(self, mock_llm, mock_log):
        mock_llm.return_value = {"tag_updates": [], "summary": "No updates"}
        response = self.client.post(
            "/tag-chat", data="{}", content_type="application/json"
        )
        assert response.status_code == 200

    @patch("routes.tag_routes.log_structured")
    @patch("llm.tag_chat_llm")
    def test_tag_chat_llm_error(self, mock_llm, mock_log):
        mock_llm.side_effect = Exception("LLM processing failed")
        data = {"user_text": "Update", "tags": [{"id": "tag1", "value": "test"}]}
        response = self.client.post(
            "/tag-chat", data=json.dumps(data), content_type="application/json"
        )
        assert response.status_code == 500


class TestTagRoutesDataHandling:
    def setup_method(self):
        self.app = Flask(__name__)
        self.app.register_blueprint(tag_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    @patch("routes.tag_routes.log_structured")
    @patch("llm.tag_chat_llm")
    def test_tag_chat_empty_tags_and_files(self, mock_llm, mock_log):
        mock_llm.return_value = {"tag_updates": [], "summary": "No updates"}
        data = {"user_text": "Check", "tags": [], "linked_files": []}
        response = self.client.post(
            "/tag-chat", data=json.dumps(data), content_type="application/json"
        )
        assert response.status_code == 200

    @patch("routes.tag_routes.log_structured")
    @patch("llm.tag_chat_llm")
    def test_tag_chat_missing_optional_fields(self, mock_llm, mock_log):
        mock_llm.return_value = {"tag_updates": [], "summary": "Processed"}
        data = {"user_text": "Just process this text"}
        response = self.client.post(
            "/tag-chat", data=json.dumps(data), content_type="application/json"
        )
        assert response.status_code == 200
        mock_llm.assert_called_once()
        call_args = mock_llm.call_args
        assert call_args[0][0] == []
        assert call_args[0][1] == "Just process this text"
        assert call_args[1]["action"] == "add"

    @patch("routes.tag_routes.log_structured")
    @patch("llm.tag_chat_llm")
    def test_tag_chat_multipart_json_parsing(self, mock_llm, mock_log):
        mock_llm.return_value = {"tag_updates": [], "summary": "Parsed"}
        data = {
            "user_text": "Process",
            "tags": json.dumps([{"id": "tag1", "value": "v1"}]),
            "linked_files": json.dumps([{"id": "f1"}]),
        }
        response = self.client.post(
            "/tag-chat", data=data, content_type="multipart/form-data"
        )
        assert response.status_code == 200
        mock_llm.assert_called_once()
        call_args = mock_llm.call_args
        assert call_args[0][0] == [{"id": "tag1", "value": "v1"}]
        assert call_args[1]["action"] == "add"


class TestTagRoutesErrorHandling:
    def setup_method(self):
        self.app = Flask(__name__)
        self.app.register_blueprint(tag_bp)
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Basic YWRtaW46Y2hhbmdlbWU="

    def test_tag_chat_invalid_json(self):
        response = self.client.post(
            "/tag-chat", data="invalid json", content_type="application/json"
        )
        assert response.status_code == 400

    def test_route_coverage(self):
        response = self.client.post("/tag-chat/stream")
        assert response.status_code != 404
        response = self.client.post("/tag-chat")
        assert response.status_code != 404


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
