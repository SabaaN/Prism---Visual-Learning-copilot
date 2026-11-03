from abc import ABC, abstractmethod

class VisionProvider(ABC):
    @abstractmethod
    def complete(self, prompt: str, image_bytes: bytes, mime: str = "image/jpeg") -> str: ...