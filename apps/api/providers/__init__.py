import os
from .groq_provider import GroqProvider
from .claude_provider import ClaudeProvider

def get_provider():
    return {"groq": GroqProvider, "claude": ClaudeProvider}[os.getenv("LLM_PROVIDER", "groq")]()