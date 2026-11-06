import base64, os, re, time
from typing import Optional
from openai import OpenAI, RateLimitError
from .base import VisionProvider

class GroqProvider(VisionProvider):
    def __init__(self):
        self.client = OpenAI(api_key=os.environ["GROQ_API_KEY"],
                             base_url="https://api.groq.com/openai/v1",
                             max_retries=0)
        self.model = os.environ["GROQ_VISION_MODEL"]
        self.max_tokens = int(os.getenv("GROQ_MAX_TOKENS", "600"))

    def complete(self, prompt: str, image_bytes: Optional[bytes] = None, mime: str = "image/jpeg",
                 max_tokens: Optional[int] = None) -> str:
        if image_bytes is None:                      # text-only call (the study chatbot)
            content = prompt
        else:
            b64 = base64.b64encode(image_bytes).decode()
            content = [
                {"type": "text", "text": prompt},
                {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{b64}"}},
            ]
        kwargs = dict(model=self.model, temperature=0, max_tokens=max_tokens or self.max_tokens,
                      messages=[{"role": "user", "content": content}])
        for attempt in range(3):
            try:
                r = self.client.chat.completions.create(**kwargs)
                break
            except RateLimitError as e:
                # a request that is itself too large will never succeed, so don't retry it
                if "too large" in str(e).lower() or attempt == 2:
                    raise
                time.sleep(20 * (attempt + 1))   # wait out a per-minute window
        text = r.choices[0].message.content or ""
        return re.sub(r"<think>.*?</think>", "", text, flags=re.S).strip()
