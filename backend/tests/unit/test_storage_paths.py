import pytest

from utils.storage_paths import user_object


def test_accepts_only_current_users_configured_bucket(monkeypatch):
    monkeypatch.setenv("GCS_BUCKET_NAME", "demo-bucket")
    assert user_object(
        "https://storage.googleapis.com/demo-bucket/alice/report.xlsx", "alice"
    ) == ("demo-bucket", "alice/report.xlsx")


@pytest.mark.parametrize(
    "url",
    [
        "https://storage.googleapis.com/demo-bucket/bob/report.xlsx",
        "https://storage.googleapis.com/other-bucket/alice/report.xlsx",
        "https://storage.googleapis.com.evil.example/demo-bucket/alice/report.xlsx",
        "https://storage.googleapis.com/demo-bucket/alice/../bob/report.xlsx",
        "https://storage.googleapis.com/demo-bucket/alice/%2e%2e/bob/report.xlsx",
        "https://storage.googleapis.com/demo-bucket/alice/report.xlsx?alt=media",
    ],
)
def test_rejects_cross_user_bucket_and_ambiguous_urls(monkeypatch, url):
    monkeypatch.setenv("GCS_BUCKET_NAME", "demo-bucket")
    with pytest.raises(ValueError):
        user_object(url, "alice")


def test_requires_authenticated_identity():
    with pytest.raises(ValueError):
        user_object("https://storage.googleapis.com/fin-llm/alice/report.xlsx", None)
