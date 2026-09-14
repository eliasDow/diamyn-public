"""One progress vocabulary for API streaming and local runs."""

from dataclasses import asdict, dataclass
from typing import Callable, Literal


@dataclass(frozen=True)
class Progress:
    stage: Literal["loading_sources", "generating", "validating"]
    message: str

    def to_dict(self):
        return asdict(self)


Publish = Callable[[Progress], None]
