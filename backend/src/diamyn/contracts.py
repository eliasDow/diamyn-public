"""Strict primitives shared by application contracts."""

from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StrictInt, StrictStr

Identifier = Annotated[StrictStr, Field(min_length=1, max_length=200)]
Text = Annotated[StrictStr, Field(max_length=10_000)]
Index = Annotated[StrictInt, Field(ge=0, le=10_000)]


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)
