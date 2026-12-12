from __future__ import annotations

from typing import Optional
from pydantic import BaseModel, ConfigDict, Field


class KeywordExtractionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    requestId: Optional[str] = Field(default=None, max_length=128)
    title: str = Field(min_length=1, max_length=2000)
    abstract: str = Field(min_length=1, max_length=16000)
    modelId: Optional[str] = Field(default=None, max_length=256)
    modelRevision: Optional[str] = Field(default=None, max_length=128)
    publicationVector: Optional[list[float]] = Field(default=None, max_length=4096)
    maxKeywords: int = Field(default=8, ge=1, le=15)
    maxCandidates: int = Field(default=48, ge=1, le=120)
    useMmr: bool = Field(default=True)
    mmrLambda: float = Field(default=0.7, ge=0.0, le=1.0)


class ExtractedKeywordOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    phrase: str
    normalizedPhrase: str
    relevanceScore: float
    rank: int


class KeywordExtractionResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: str
    modelId: str
    modelRevision: str
    methodologyVersion: str
    useMmr: bool
    mmrLambda: float
    candidateCount: int
    keywords: list[ExtractedKeywordOutput]
