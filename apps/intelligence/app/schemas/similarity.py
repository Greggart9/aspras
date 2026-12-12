from __future__ import annotations

from typing import Optional
from pydantic import BaseModel, ConfigDict, Field


class SimilarityPairInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=128)
    vectorA: list[float] = Field(min_length=1, max_length=4096)
    vectorB: list[float] = Field(min_length=1, max_length=4096)


class SimilarityRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    requestId: Optional[str] = Field(default=None, max_length=128)
    pairs: list[SimilarityPairInput] = Field(min_length=1, max_length=64)


class SimilarityResultItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    similarity: float


class SimilarityResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[SimilarityResultItem]
