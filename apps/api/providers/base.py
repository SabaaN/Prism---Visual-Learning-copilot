from abc import ABC, abstractmethod
from typing import Optional

class VisionProvider(ABC):
    @abstractmethod
    def complete(self, prompt: str, image_bytes: Optional[bytes] = None, mime: str = "image/jpeg",
                 max_tokens: Optional[int] = None) -> str: ...
