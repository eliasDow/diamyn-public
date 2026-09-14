"""Bounded progress streaming with a separate, guaranteed terminal result."""

import json
import logging
import queue
import threading
import time
from collections.abc import Callable, Iterator
from datetime import datetime, timezone
from typing import Any

logger = logging.getLogger(__name__)
_WORKER_SLOTS = threading.BoundedSemaphore(4)


class ProgressStream:
    """Slow or disconnected clients must never block model-processing workers."""

    def __init__(
        self,
        job: Callable[[Callable[[dict], None]], dict],
        *,
        capacity: int = 200,
        heartbeat: float = 15,
    ):
        if capacity <= 0 or heartbeat <= 0:
            raise ValueError("Capacity and heartbeat must be positive")
        self.job = job
        self.progress: queue.Queue[dict] = queue.Queue(maxsize=capacity)
        self.heartbeat = heartbeat
        self.finished = threading.Event()
        self.closed = threading.Event()
        self.terminal: dict[str, Any] | None = None

    def publish(self, event: dict) -> None:
        if self.closed.is_set():
            return
        event = {
            **event,
            "timestamp": event.get("timestamp")
            or datetime.now(timezone.utc).isoformat(),
        }
        # Only the job result can terminate the request; sub-operations may finish earlier.
        if event.get("stage") in ("complete", "error"):
            event["stage"] = f"operation_{event['stage']}"
        try:
            self.progress.put_nowait(event)
        except queue.Full:
            # Progress is advisory; the final result contains the complete proposal.
            pass

    def start(self) -> bool:
        if not _WORKER_SLOTS.acquire(blocking=False):
            return False
        try:
            threading.Thread(
                target=self._run, name="diamyn-proposal", daemon=True
            ).start()
        except Exception:
            _WORKER_SLOTS.release()
            raise
        return True

    def _run(self) -> None:
        try:
            self.publish({"stage": "starting", "message": "Preparing proposal..."})
            result = self.job(self.publish)
            self.terminal = (
                {"stage": "error", "error": result["error"]}
                if result.get("error") and not result.get("updated_tags")
                else {"stage": "complete", "result": result}
            )
        except Exception:
            logger.exception("Proposal processing failed")
            self.terminal = {
                "stage": "error",
                "error": "Unable to process this request.",
            }
        finally:
            self.finished.set()
            _WORKER_SLOTS.release()

    def events(self) -> Iterator[str]:
        next_heartbeat = time.monotonic() + self.heartbeat
        try:
            while True:
                if self.finished.is_set() and self.progress.empty():
                    yield self._encode(
                        self.terminal
                        or {"stage": "error", "error": "Missing processing result"}
                    )
                    return
                try:
                    yield self._encode(
                        self.progress.get(timeout=min(0.25, self.heartbeat))
                    )
                except queue.Empty:
                    if (
                        not self.finished.is_set()
                        and time.monotonic() >= next_heartbeat
                    ):
                        next_heartbeat = time.monotonic() + self.heartbeat
                        yield self._encode({"stage": "heartbeat"})
        finally:
            self.closed.set()

    @staticmethod
    def _encode(event: dict) -> str:
        return f"data: {json.dumps(event)}\n\n"
