import base64, os
from typing import Optional
import anthropic
from .base import VisionProvider

class ClaudeProvider(VisionProvider):
    def __init__(self):
        self.client = anthropic.Anthropic()  # reads ANTHROPIC_API_KEY
        self.model = os.environ.get("CLAUDE_MODEL", "claude-sonnet-5-5")

    def complete(self, prompt: str, image_bytes: bytes, mime: str = "image/jpeg",
                 max_tokens: Optional[int] = None) -> str:
        b64 = base64.b64encode(image_bytes).decode()
        r = self.client.messages.create(
            model=self.model, max_tokens=max_tokens or 1500,
            messages=[{"role": "user", "content": [
                {"type": "image", "source": {"type": "base64", "media_type": mime, "data": b64}},
                {"type": "text", "text": prompt},
            ]}])
        return r.content[0].text