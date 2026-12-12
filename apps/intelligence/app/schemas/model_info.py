from __future__ import annotations

from pydantic import BaseModel, ConfigDict


class ModelInfoResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    revision: str
    dimension: int
    maxSeqLength: int
    normalized: bool
    preprocessingVersion: str
    representationVersion: str
    device: str
    packageVersions: dict[str, str]
