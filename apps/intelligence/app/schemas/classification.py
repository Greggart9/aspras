from __future__ import annotations

from typing import Optional
from pydantic import BaseModel, ConfigDict, Field


class ClassificationCategoryInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    areaId: str = Field(min_length=1, max_length=128)
    vector: list[float] = Field(min_length=1, max_length=4096)


class ClassificationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    requestId: Optional[str] = Field(default=None, max_length=128)
    modelId: str = Field(min_length=1, max_length=256)
    modelRevision: str = Field(min_length=1, max_length=128)
    taxonomyVersion: str = Field(min_length=1, max_length=128)
    publicationVector: list[float] = Field(min_length=1, max_length=4096)
    categories: list[ClassificationCategoryInput] = Field(min_length=1, max_length=250)
    threshold: float = Field(default=0.45, ge=-1.0, le=1.0)
    maxLabels: int = Field(default=3, ge=1, le=10)


class ClassificationSuggestionOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    areaId: str
    similarityScore: float
    rank: int


class ClassificationResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: str
    modelId: str
    modelRevision: str
    taxonomyVersion: str
    methodologyVersion: str
    threshold: float
    maxLabels: int
    evaluatedCategoryCount: int
    suggestions: list[ClassificationSuggestionOutput]
