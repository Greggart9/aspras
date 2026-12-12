from __future__ import annotations

from typing import Optional
from pydantic import BaseModel, ConfigDict, Field


class EmbeddingRequestItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=128)
    text: str = Field(min_length=1)
    contextPrefix: Optional[str] = Field(default=None, max_length=512)


class EmbeddingRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    requestId: Optional[str] = Field(default=None, max_length=128)
    items: list[EmbeddingRequestItem] = Field(min_length=1, max_length=32)


class EmbeddingModelSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    revision: str
    dimension: int
    maxSeqLength: int
    preprocessingVersion: str
    representationVersion: str
    normalized: bool
    device: str


class EmbeddingResponseItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    embedding: list[float]
    chunkCount: int
    tokenCount: int


class EmbeddingResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    model: EmbeddingModelSummary
    items: list[EmbeddingResponseItem]


class AggregateEmbeddingsRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    requestId: Optional[str] = Field(default=None, max_length=128)
    modelId: str = Field(min_length=1, max_length=256)
    modelRevision: str = Field(min_length=1, max_length=128)
    vectors: list[list[float]] = Field(min_length=1, max_length=64)
    weights: Optional[list[float]] = Field(default=None, max_length=64)


class AggregateEmbeddingsResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    modelId: str
    modelRevision: str
    dimension: int
    normalized: bool
    vectorCount: int
    embedding: list[float]
