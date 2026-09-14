# ABOUTME: Unit tests for the usage tracking service
# ABOUTME: Tests cost estimation, logging, and Firestore integration

import unittest
from unittest.mock import Mock, patch

from services.usage_tracker import UsageTracker


class TestUsageTracker(unittest.TestCase):
    def setUp(self):
        """Set up test fixtures"""
        self.tracker = UsageTracker()
        # Mock Firestore to avoid actual database calls in tests
        self.tracker._db = Mock()

    def test_cost_estimation_openai_gpt4(self):
        """Test cost estimation for OpenAI GPT-4"""
        usage_data = {
            "prompt_tokens": 1000,
            "completion_tokens": 500,
            "total_tokens": 1500,
        }

        cost = self.tracker._estimate_cost(usage_data, "openai/gpt-4")

        # GPT-4: $0.03/1k prompt + $0.06/1k completion
        expected_cost = (1000 / 1000 * 0.03) + (500 / 1000 * 0.06)
        self.assertEqual(cost, expected_cost)  # 0.03 + 0.03 = 0.06

    def test_cost_estimation_claude(self):
        """Test cost estimation for Claude models"""
        usage_data = {
            "prompt_tokens": 2000,
            "completion_tokens": 1000,
            "total_tokens": 3000,
        }

        cost = self.tracker._estimate_cost(usage_data, "anthropic/claude-3-sonnet")

        # Claude Sonnet: $0.003/1k prompt + $0.015/1k completion
        expected_cost = (2000 / 1000 * 0.003) + (1000 / 1000 * 0.015)
        self.assertAlmostEqual(cost, expected_cost, places=6)  # 0.006 + 0.015 = 0.021

    def test_cost_estimation_unknown_model(self):
        """Test cost estimation for unknown model uses defaults"""
        usage_data = {
            "prompt_tokens": 1000,
            "completion_tokens": 500,
            "total_tokens": 1500,
        }

        with patch.object(self.tracker, "logger") as mock_logger:
            cost = self.tracker._estimate_cost(usage_data, "unknown/model")

            # Should use default costs: $0.001/1k prompt + $0.002/1k completion
            expected_cost = (1000 / 1000 * 0.001) + (500 / 1000 * 0.002)
            self.assertEqual(cost, expected_cost)  # 0.001 + 0.001 = 0.002
            mock_logger.warning.assert_called_once()

    @patch("services.usage_tracker.firestore")
    def test_track_llm_usage_success(self, mock_firestore):
        """Test successful usage tracking"""
        mock_collection = Mock()
        mock_firestore.SERVER_TIMESTAMP = "mock_timestamp"
        self.tracker._db.collection.return_value = mock_collection

        usage_data = {
            "prompt_tokens": 100,
            "completion_tokens": 50,
            "total_tokens": 150,
        }

        self.tracker.track_llm_usage(
            user_id="test_user",
            endpoint="autocomplete",
            model="openai/gpt-3.5-turbo",
            usage_data=usage_data,
            duration_ms=1500,
        )

        # Verify Firestore collection was called
        self.tracker._db.collection.assert_called_with("usage_events")
        mock_collection.add.assert_called_once()

        # Verify the data structure
        call_args = mock_collection.add.call_args[0][0]
        self.assertEqual(call_args["userId"], "test_user")
        self.assertEqual(call_args["endpoint"], "autocomplete")
        self.assertEqual(call_args["model"], "openai/gpt-3.5-turbo")
        self.assertEqual(call_args["duration_ms"], 1500)
        self.assertIn("estimated_cost_usd", call_args)
        self.assertIn("tokens", call_args)

    @patch("services.usage_tracker.firestore")
    def test_track_llm_usage_firestore_error(self, mock_firestore):
        """Test usage tracking handles Firestore errors gracefully"""
        self.tracker._db.collection.side_effect = Exception("Firestore error")

        # Should not raise exception
        with patch.object(self.tracker, "logger") as mock_logger:
            self.tracker.track_llm_usage(
                user_id="test_user",
                endpoint="autocomplete",
                model="openai/gpt-4",
                usage_data={
                    "prompt_tokens": 100,
                    "completion_tokens": 50,
                    "total_tokens": 150,
                },
            )

            mock_logger.error.assert_called_once()

    def test_usage_logging_structure(self):
        """Test usage logs contain metadata without document content"""
        with patch.object(self.tracker, "logger") as mock_logger:
            self.tracker._log_usage_event(
                user_id="test_user",
                endpoint="autocomplete",
                model="openai/gpt-4",
                usage_data={"total_tokens": 150},
                cost=0.05,
            )

            mock_logger.info.assert_called_once()
            call_args = mock_logger.info.call_args

            # Verify structured logging format
            self.assertEqual(call_args[0][0], "LLM_USAGE_EVENT")
            extra_data = call_args[1]["extra"]

            self.assertIn("json_fields", extra_data)
            self.assertIn("labels", extra_data)

            json_fields = extra_data["json_fields"]
            self.assertEqual(json_fields["user_id"], "test_user")
            self.assertEqual(json_fields["event_type"], "llm_usage")
            self.assertNotIn("prompt", json_fields)
            self.assertNotIn("response", json_fields)

    @patch("services.usage_tracker.firestore")
    def test_get_user_usage_summary(self, mock_firestore):
        """Test user usage summary calculation"""
        # Mock query results
        mock_doc1 = Mock()
        mock_doc1.to_dict.return_value = {
            "tokens": {"total": 100},
            "estimated_cost_usd": 0.01,
            "endpoint": "autocomplete",
            "model": "openai/gpt-4",
            "timestamp": "mock_timestamp",
        }

        mock_doc2 = Mock()
        mock_doc2.to_dict.return_value = {
            "tokens": {"total": 200},
            "estimated_cost_usd": 0.02,
            "endpoint": "text_refine",
            "model": "openai/gpt-4",
            "timestamp": "mock_timestamp",
        }

        # Mock query chain
        mock_query = Mock()
        mock_query.stream.return_value = [mock_doc1, mock_doc2]

        mock_collection = Mock()
        mock_collection.where.return_value.where.return_value.order_by.return_value = (
            mock_query
        )

        self.tracker._db.collection.return_value = mock_collection

        # Test the summary
        summary = self.tracker.get_user_usage_summary("test_user", 30)

        self.assertEqual(summary["user_id"], "test_user")
        self.assertEqual(summary["total_requests"], 2)
        self.assertEqual(summary["total_tokens"], 300)
        self.assertEqual(summary["estimated_total_cost_usd"], 0.03)
        self.assertEqual(
            summary["endpoints_used"], {"autocomplete": 1, "text_refine": 1}
        )
        self.assertEqual(summary["models_used"], {"openai/gpt-4": 2})

    def test_cloud_logging_setup(self):
        """Test Cloud Logging setup"""
        with patch("os.getenv") as mock_getenv:
            with patch("google.cloud.logging.Client") as mock_client:
                mock_getenv.return_value = "test-project"
                mock_client_instance = Mock()
                mock_client.return_value = mock_client_instance

                UsageTracker()

                mock_client.assert_called_once()
                mock_client_instance.setup_logging.assert_called_once()


if __name__ == "__main__":
    unittest.main()
