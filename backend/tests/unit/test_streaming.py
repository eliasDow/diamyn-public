import json
import threading

from services.streaming import ProgressStream


def decoded(stream):
    return [json.loads(event.removeprefix("data: ")) for event in stream.events()]


def test_full_progress_buffer_cannot_drop_completion_or_block_worker():
    def job(publish):
        for index in range(100):
            publish({"stage": "mapping", "index": index})
        return {"updated_tags": [], "text_refinements": []}

    stream = ProgressStream(job, capacity=1, heartbeat=0.01)
    assert stream.start()
    assert stream.finished.wait(1)
    events = decoded(stream)
    assert events[-1]["stage"] == "complete"
    assert stream.closed.is_set()


def test_operation_completion_is_not_request_completion():
    def job(publish):
        publish({"stage": "complete", "message": "One shape finished"})
        return {"updated_tags": [{"id": "tag1"}]}

    stream = ProgressStream(job, heartbeat=0.01)
    assert stream.start()
    events = decoded(stream)
    assert any(event["stage"] == "operation_complete" for event in events)
    assert events[-1]["result"]["updated_tags"] == [{"id": "tag1"}]


def test_disconnecting_client_does_not_block_worker():
    release = threading.Event()

    def job(publish):
        release.wait(1)
        for _ in range(1000):
            publish({"stage": "mapping"})
        return {}

    stream = ProgressStream(job, capacity=1, heartbeat=0.01)
    assert stream.start()
    events = stream.events()
    next(events)
    events.close()
    release.set()
    assert stream.finished.wait(1)


def test_failure_is_terminal_and_does_not_expose_internal_errors():
    def job(_publish):
        raise RuntimeError("Private provider diagnostic")

    stream = ProgressStream(job, heartbeat=0.01)
    assert stream.start()
    events = decoded(stream)
    assert events[-1] == {"stage": "error", "error": "Unable to process this request."}
