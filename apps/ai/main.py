from dotenv import load_dotenv
load_dotenv()  # must be before any other imports that read env vars

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from openai import AsyncOpenAI
from config import config
from routers import resume, matching, interview, jd_optimizer, analytics
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown events."""
    logger.info("🚀 Starting HireIQ AI Service...")

    # Test OpenAI connection
    try:
        client = AsyncOpenAI(api_key=config.OPENAI_API_KEY)
        await client.models.list()
        logger.info("✅ OpenAI connection verified")
    except Exception as e:
        logger.warning(f"⚠️ OpenAI connection test failed: {e}")

    # Initialize Pinecone index
    try:
        from services.matching_engine import get_pinecone_index
        index = get_pinecone_index()
        stats = index.describe_index_stats()
        logger.info(f"✅ Pinecone connected. Index stats: {stats.total_vector_count} vectors")
    except Exception as e:
        logger.warning(f"⚠️ Pinecone initialization failed: {e}. Vector operations will be unavailable. This is OK for local dev.")

    logger.info("✅ AI Service ready")
    yield

    logger.info("Shutting down AI Service...")


app = FastAPI(
    title="HireIQ AI Service",
    description="AI-powered hiring intelligence: resume screening, matching, interviews, and analytics",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3001", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routers
app.include_router(resume.router)
app.include_router(matching.router)
app.include_router(interview.router)
app.include_router(jd_optimizer.router)
app.include_router(analytics.router)


@app.get("/health")
async def health_check():
    return {
        "status": "ok",
        "service": "hireiq-ai",
        "version": "1.0.0",
        "models": {
            "chat": config.CHAT_MODEL,
            "embedding": config.EMBEDDING_MODEL,
            "embedding_dims": config.EMBEDDING_DIMS,
        },
    }
