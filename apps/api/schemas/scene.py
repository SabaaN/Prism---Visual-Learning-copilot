from pydantic import BaseModel, Field
from typing import Literal

class SceneObject(BaseModel):
    id: str
    type: str
    params: dict[str, float | str] = {}

class Scene(BaseModel):
    diagram_type: str = "other"          # e.g. "free body diagram", "cell diagram", "bar chart"
    summary: str = ""                    # one-sentence description of the image
    domain: Literal["mechanics", "other"]
    template: Literal["block_on_incline", "pendulum", "projectile", "unknown"]
    objects: list[SceneObject] = []
    labels: list[str] = []
    confidence: float = Field(ge=0, le=1)
    uncertain_fields: list[str] = []