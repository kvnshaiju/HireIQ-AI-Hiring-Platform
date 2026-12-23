from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from services.matching_engine import (
    compute_match_score,
    upsert_candidate_vector,
    rank_candidates_for_job,
)

router = APIRouter(prefix="/matching", tags=["matching"])


class MatchScoreRequest(BaseModel):
    candidate_embedding: list[float]
    job_embedding: list[float]
    candidate_skills: list[str]
    required_skills: list[dict]


class UpsertVectorRequest(BaseModel):
    candidate_id: str
    embedding: list[float]
    metadata: dict


class RankCandidatesRequest(BaseModel):
    job_embedding: list[float]
    top_k: int = 100


@router.post("/score")
async def match_score_endpoint(request: MatchScoreRequest):
    """Compute hybrid match score between candidate and job."""
    try:
        result = await compute_match_score(
            request.candidate_embedding,
            request.job_embedding,
            request.candidate_skills,
            request.required_skills,
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Match scoring failed: {str(e)}")


@router.post("/upsert")
async def upsert_vector_endpoint(request: UpsertVectorRequest):
    """Upsert candidate vector into Pinecone."""
    try:
        await upsert_candidate_vector(
            request.candidate_id,
            request.embedding,
            request.metadata,
        )
        return {"message": "Vector upserted successfully", "candidateId": request.candidate_id}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Vector upsert failed: {str(e)}")


@router.post("/rank")
async def rank_candidates_endpoint(request: RankCandidatesRequest):
    """Get top-k candidate matches for a job using Pinecone."""
    try:
        results = await rank_candidates_for_job(request.job_embedding, request.top_k)
        return {"results": results, "count": len(results)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Ranking failed: {str(e)}")
