"""Immutable source snapshots with locations that can be cited."""

from pydantic import Field

from diamyn.contracts import Contract, Identifier, Text


class Passage(Contract):
    id: Identifier
    location: Identifier
    text: Text


class Source(Contract):
    id: Identifier
    name: Identifier
    version: Identifier
    passages: list[Passage] = Field(max_length=10_000)
