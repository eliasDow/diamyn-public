"""
Structured logging utilities for the API.
Provides consistent JSON-formatted logging across the application.
"""

import json
import logging
from datetime import datetime

# Configure structured logging
logging.basicConfig(
    level=logging.INFO, format="%(message)s", handlers=[logging.StreamHandler()]
)

logger = logging.getLogger(__name__)


def log_structured(level, message, **kwargs):
    """Log structured JSON messages."""
    log_data = {
        "timestamp": datetime.utcnow().isoformat(),
        "level": level,
        "message": message,
        "service": "fin-llm-api",
        **kwargs,
    }
    try:
        logger.log(getattr(logging, level.upper()), json.dumps(log_data))
    except TypeError:
        # Handle non-serializable objects by converting to strings
        safe_data = {
            k: str(v)
            if not isinstance(v, (str, int, float, bool, type(None), list, dict))
            else v
            for k, v in log_data.items()
        }
        logger.log(getattr(logging, level.upper()), json.dumps(safe_data))
