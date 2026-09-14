# ABOUTME: Usage tracking service for monitoring LLM token usage and costs
# ABOUTME: Provides simple tracking without complex billing logic

import logging
import os
from datetime import datetime
from typing import Any, Dict, Optional

from google.cloud import firestore

# Import Cloud Logging with graceful fallback
try:
    from google.cloud import logging as cloud_logging

    CLOUD_LOGGING_AVAILABLE = True
except ImportError:
    CLOUD_LOGGING_AVAILABLE = False
    cloud_logging = None


class UsageTracker:
    """Simple usage tracking service for internal cost monitoring and operational auditing"""

    def __init__(self):
        self.logger = logging.getLogger(__name__)
        self._db = None
        self._cloud_logging_client = None

        # Set up structured logging for usage monitoring
        self._setup_cloud_logging()

        # Model cost estimates (per 1k tokens) for internal tracking
        self.MODEL_COSTS = {
            "openai/gpt-4": {"prompt": 0.03, "completion": 0.06},
            "openai/gpt-4-turbo": {"prompt": 0.01, "completion": 0.03},
            "openai/gpt-4-turbo-preview": {"prompt": 0.01, "completion": 0.03},
            "openai/gpt-3.5-turbo": {"prompt": 0.001, "completion": 0.002},
            "anthropic/claude-3-opus": {"prompt": 0.015, "completion": 0.075},
            "anthropic/claude-3-sonnet": {"prompt": 0.003, "completion": 0.015},
            "anthropic/claude-3.7-sonnet": {
                "prompt": 0.003,
                "completion": 0.015,
            },  # Same as claude-3-sonnet
            "anthropic/claude-3-haiku": {"prompt": 0.00025, "completion": 0.00125},
            "google/gemini-pro": {"prompt": 0.000125, "completion": 0.000375},
            "google/gemini-2.5-flash": {"prompt": 0.0001, "completion": 0.0003},
            "google/gemini-2.5-flash-lite": {
                "prompt": 0.0001,
                "completion": 0.0003,
            },  # Same as regular flash
            "mistralai/mixtral-8x7b-instruct": {
                "prompt": 0.00027,
                "completion": 0.00027,
            },
            "meta-llama/llama-3-70b-instruct": {
                "prompt": 0.00081,
                "completion": 0.00081,
            },
        }

    @property
    def db(self):
        """Lazy load Firestore client"""
        if self._db is None:
            self._db = firestore.Client()
        return self._db

    @property
    def cloud_logging_client(self):
        """Lazy load Cloud Logging client for usage audit trails"""
        if not CLOUD_LOGGING_AVAILABLE:
            return None
        if self._cloud_logging_client is None:
            self._cloud_logging_client = cloud_logging.Client()
            self._cloud_logging_client.setup_logging()
        return self._cloud_logging_client

    def track_llm_usage(
        self,
        user_id: str,
        endpoint: str,
        model: str,
        usage_data: Dict[str, int],
        duration_ms: Optional[int] = None,
        additional_metadata: Optional[Dict[str, Any]] = None,
        actual_cost: Optional[float] = None,
    ) -> None:
        """
        Track LLM usage event for internal monitoring

        Args:
            user_id: Firebase user ID
            endpoint: API endpoint name (e.g., 'autocomplete', 'refine_text')
            model: LLM model used
            usage_data: Token usage from LLM response (prompt_tokens, completion_tokens, total_tokens)
            duration_ms: Request duration in milliseconds
            additional_metadata: Extra data for tracking
        """
        try:
            # Use actual cost from provider (OpenRouter) if available, otherwise estimate
            final_cost = (
                actual_cost
                if actual_cost is not None
                else self._estimate_cost(usage_data, model)
            )

            # Simple event log for Firestore
            usage_event = {
                "userId": user_id,
                "timestamp": firestore.SERVER_TIMESTAMP,
                "endpoint": endpoint,
                "model": model,
                "tokens": {
                    "prompt": usage_data.get("prompt_tokens", 0),
                    "completion": usage_data.get("completion_tokens", 0),
                    "total": usage_data.get("total_tokens", 0),
                },
                "estimated_cost_usd": final_cost,
                "actual_cost_provided": actual_cost
                is not None,  # Track whether this is actual or estimated
                "duration_ms": duration_ms,
                "metadata": additional_metadata or {},
            }

            # Write to Firestore (creates automatic audit trail)
            self.db.collection("usage_events").add(usage_event)

            # Cloud Logging for usage monitoring
            self._log_usage_event(user_id, endpoint, model, usage_data, final_cost)

        except Exception as e:
            self.logger.error(f"Failed to track usage: {str(e)}")
            # Don't raise exception - usage tracking shouldn't break app functionality

    def _estimate_cost(self, usage_data: Dict[str, int], model: str) -> float:
        """
        Estimate cost for internal tracking based on token usage

        Args:
            usage_data: Token counts from LLM response
            model: Model name

        Returns:
            Estimated cost in USD
        """
        if model not in self.MODEL_COSTS:
            # Use default cost for unknown models
            self.logger.warning(f"Unknown model for cost estimation: {model}")
            model_costs = {"prompt": 0.001, "completion": 0.002}
        else:
            model_costs = self.MODEL_COSTS[model]

        prompt_tokens = usage_data.get("prompt_tokens", 0)
        completion_tokens = usage_data.get("completion_tokens", 0)

        # Cost per 1k tokens
        prompt_cost = (prompt_tokens / 1000) * model_costs["prompt"]
        completion_cost = (completion_tokens / 1000) * model_costs["completion"]

        return round(prompt_cost + completion_cost, 6)  # Round to 6 decimal places

    def _setup_cloud_logging(self) -> None:
        """Set up Google Cloud Logging for usage monitoring"""
        if not CLOUD_LOGGING_AVAILABLE:
            return

        try:
            # Only set up if running in GCP environment
            if os.getenv("GOOGLE_CLOUD_PROJECT"):
                client = cloud_logging.Client()
                client.setup_logging()

        except Exception as e:
            self.logger.warning(f"Could not set up Cloud Logging: {str(e)}")

    def _log_usage_event(
        self,
        user_id: str,
        endpoint: str,
        model: str,
        usage_data: Dict[str, int],
        cost: float,
    ) -> None:
        """Record usage metadata without prompts, source documents, or output text."""
        self.logger.info(
            "LLM_USAGE_EVENT",
            extra={
                "json_fields": {
                    "event_type": "llm_usage",
                    "user_id": user_id,
                    "endpoint": endpoint,
                    "model": model,
                    "tokens_used": usage_data.get("total_tokens", 0),
                    "estimated_cost": cost,
                },
                "labels": {"service": "diamyn-api", "audit_type": "usage_tracking"},
            },
        )

    def get_user_usage_summary(self, user_id: str, days: int = 30) -> Dict[str, Any]:
        """
        Get usage summary for a user (for internal monitoring)

        Args:
            user_id: Firebase user ID
            days: Number of days to look back

        Returns:
            Dictionary with usage statistics
        """
        try:
            from datetime import timedelta

            # Query usage events for the user in the specified timeframe
            cutoff_date = datetime.now() - timedelta(days=days)

            query = (
                self.db.collection("usage_events")
                .where("userId", "==", user_id)
                .where("timestamp", ">=", cutoff_date)
                .order_by("timestamp", direction=firestore.Query.DESCENDING)
            )

            events = list(query.stream())

            # Calculate summary statistics
            total_tokens = 0
            total_cost = 0.0
            endpoint_counts = {}
            model_usage = {}

            for doc in events:
                data = doc.to_dict()
                tokens = data.get("tokens", {})

                total_tokens += tokens.get("total", 0)
                total_cost += data.get("estimated_cost_usd", 0)

                endpoint = data.get("endpoint", "unknown")
                endpoint_counts[endpoint] = endpoint_counts.get(endpoint, 0) + 1

                model = data.get("model", "unknown")
                model_usage[model] = model_usage.get(model, 0) + 1

            return {
                "user_id": user_id,
                "period_days": days,
                "total_requests": len(events),
                "total_tokens": total_tokens,
                "estimated_total_cost_usd": round(total_cost, 4),
                "endpoints_used": endpoint_counts,
                "models_used": model_usage,
                "last_activity": events[0].to_dict().get("timestamp")
                if events
                else None,
            }

        except Exception as e:
            self.logger.error(f"Failed to get user usage summary: {str(e)}")
            return {"error": str(e)}


# Global singleton instance
usage_tracker = UsageTracker()
