from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


class SceneObject(BaseModel):
    id: str = "obj"
    type: str = "object"
    params: dict[str, Optional[float | str]] = Field(default_factory=dict)


class Scene(BaseModel):
    model_config = ConfigDict(coerce_numbers_to_str=True)
    diagram_type: str = "other"
    summary: str = ""
    domain: Literal["mechanics", "other"] = "other"
    template: Literal["block_on_incline", "pendulum", "projectile", "spring_mass", "atwood", "unknown"] = "unknown"
    objects: list[SceneObject] = Field(default_factory=list)
    labels: list[str] = Field(default_factory=list)
    confidence: float = Field(default=0.3, ge=0, le=1)   # honest default if the reply was cut off
    uncertain_fields: list[str] = Field(default_factory=list)

    @field_validator("labels")
    @classmethod
    def _cap_labels(cls, v):
        return v[:12]          # a page full of text must never flood the response
