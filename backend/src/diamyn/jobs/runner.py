"""Bounded in-process execution. Disconnects cancel delivery and later stages."""

import json
import queue
from contextlib import contextmanager
from threading import BoundedSemaphore, Event, Thread
from time import monotonic


class BusyError(RuntimeError):
    pass


class EventStream:
    """Close cancels work even if the HTTP server has not started iteration."""

    def __init__(self, iterator, cancelled: Event):
        self.iterator, self.cancelled = iterator, cancelled

    def __iter__(self):
        return self

    def __next__(self):
        return next(self.iterator)

    def close(self):
        self.cancelled.set()
        self.iterator.close()


class Runner:
    def __init__(self, workers: int):
        self.slots = BoundedSemaphore(workers)

    @contextmanager
    def slot(self):
        if not self.slots.acquire(blocking=False):
            raise BusyError("All proposal workers are busy")
        try:
            yield
        finally:
            self.slots.release()

    def run(self, job):
        with self.slot():
            return job()

    def stream(self, job):
        # Acquire before returning an HTTP response so saturation is an HTTP 429.
        if not self.slots.acquire(blocking=False):
            raise BusyError("All proposal workers are busy")
        events = queue.Queue(maxsize=100)
        cancelled, finished = Event(), Event()
        terminal = {}

        def publish(progress):
            if cancelled.is_set():
                return
            try:
                events.put_nowait(progress.to_dict())
            except queue.Full:
                pass

        def work():
            try:
                result = job(publish, cancelled)
                terminal.update(stage="complete", result=result)
            except InterruptedError:
                terminal.update(stage="error", error="Proposal cancelled")
            except Exception:
                terminal.update(
                    stage="error", error="Unable to produce a valid proposal"
                )
            finally:
                finished.set()
                self.slots.release()

        try:
            Thread(target=work, daemon=True, name="diamyn-proposal").start()
        except Exception:
            self.slots.release()
            raise

        def generate():
            heartbeat = monotonic() + 15
            try:
                while not finished.is_set() or not events.empty():
                    try:
                        event = events.get(timeout=0.1)
                    except queue.Empty:
                        if monotonic() < heartbeat:
                            continue
                        event = {"stage": "heartbeat"}
                        heartbeat = monotonic() + 15
                    yield f"data: {json.dumps(event)}\n\n"
                yield f"data: {json.dumps(terminal)}\n\n"
            finally:
                cancelled.set()

        return EventStream(generate(), cancelled)
