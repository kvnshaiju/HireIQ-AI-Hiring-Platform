import os
import sys


class Config:
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")
    PINECONE_API_KEY: str = os.getenv("PINECONE_API_KEY", "")
    PINECONE_INDEX: str = os.getenv("PINECONE_INDEX", "hireiq-candidates")
    PINECONE_ENVIRONMENT: str = os.getenv("PINECONE_ENVIRONMENT", "us-east-1-aws")
    REDIS_URL: str = os.getenv("REDIS_URL", "redis://localhost:6379")
    EMBEDDING_MODEL: str = "text-embedding-3-large"
    EMBEDDING_DIMS: int = 1536
    # Use gpt-4o if available, fall back to gpt-3.5-turbo for free tier
    CHAT_MODEL: str = os.getenv("OPENAI_MODEL", "gpt-3.5-turbo")
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")

    def validate(self):
        missing = []
        if not self.OPENAI_API_KEY or self.OPENAI_API_KEY == "sk-replace-me":
            missing.append("OPENAI_API_KEY")
        if missing:
            print(f"⚠️  Warning: Missing env vars: {', '.join(missing)}", file=sys.stderr)
            print("   AI features will not work until these are set.", file=sys.stderr)


config = Config()
config.validate()
