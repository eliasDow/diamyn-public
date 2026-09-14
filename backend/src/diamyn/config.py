"""Configuration is read once when the application is constructed."""

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    data_dir: Path = Path(".diamyn-data")
    auth_mode: str = "firebase"
    dev_token: str = ""
    model: str = "gemini-2.5-flash-lite"
    api_key: str = ""
    workers: int = 4
    origins: tuple[str, ...] = ("http://localhost:3000",)

    def __post_init__(self):
        if self.auth_mode not in ("firebase", "development"):
            raise ValueError("Unknown authentication mode")
        if self.auth_mode == "development" and len(self.dev_token) < 24:
            raise ValueError(
                "Development auth requires DIAMYN_DEV_TOKEN of at least 24 characters"
            )
        if not 1 <= self.workers <= 16:
            raise ValueError("Workers must be between 1 and 16")

    @classmethod
    def from_env(cls):
        return cls(
            data_dir=Path(os.getenv("DIAMYN_DATA_DIR", ".diamyn-data")),
            auth_mode=os.getenv("DIAMYN_AUTH_MODE", "firebase"),
            dev_token=os.getenv("DIAMYN_DEV_TOKEN", ""),
            model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash-lite"),
            api_key=os.getenv("GEMINI_API_KEY", ""),
            workers=int(os.getenv("DIAMYN_WORKERS", "4")),
            origins=tuple(
                os.getenv("DIAMYN_ORIGINS", "http://localhost:3000").split(",")
            ),
        )
