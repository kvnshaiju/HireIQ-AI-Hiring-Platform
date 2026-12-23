import json
import hashlib
from dataclasses import dataclass, field
from typing import Optional
import numpy as np
from sklearn.metrics.pairwise import cosine_similarity
from pinecone import Pinecone
from config import config
import redis.asyncio as aioredis

redis_client = aioredis.from_url(config.REDIS_URL, decode_responses=True)

# Initialize Pinecone
_pinecone_client: Optional[Pinecone] = None
_pinecone_index = None


def get_pinecone_index():
    global _pinecone_client, _pinecone_index
    if _pinecone_index is None:
        _pinecone_client = Pinecone(api_key=config.PINECONE_API_KEY)
        _pinecone_index = _pinecone_client.Index(config.PINECONE_INDEX)
    return _pinecone_index


@dataclass
class MatchResult:
    overall_score: float = 0.0
    semantic_score: float = 0.0
    skill_coverage: float = 0.0
    matched_skills: list = field(default_factory=list)
    missing_skills: list = field(default_factory=list)
    explanation: str = ""


def compute_cosine_similarity(vec1: list[float], vec2: list[float]) -> float:
    """Compute cosine similarity between two vectors."""
    if not vec1 or not vec2:
        return 0.0
    a = np.array(vec1).reshape(1, -1)
    b = np.array(vec2).reshape(1, -1)
    return float(cosine_similarity(a, b)[0][0])


def compute_skill_coverage(
    candidate_skills: list[str],
    required_skills: list[dict],
) -> tuple[float, list[str], list[str]]:
    """
    Compute weighted skill coverage.
    Returns (coverage_score, matched_skills, missing_skills).
    """
    if not required_skills:
        return 1.0, [], []

    candidate_skills_lower = {s.lower() for s in candidate_skills}
    total_weight = sum(s.get("weight", 1.0) for s in required_skills)
    matched_weight = 0.0
    matched = []
    missing = []

    for skill in required_skills:
        skill_name = skill.get("name", "")
        weight = skill.get("weight", 1.0)
        required = skill.get("required", True)

        # Check exact match or partial match
        skill_lower = skill_name.lower()
        is_matched = (
            skill_lower in candidate_skills_lower
            or any(skill_lower in cs for cs in candidate_skills_lower)
            or any(cs in skill_lower for cs in candidate_skills_lower)
        )

        if is_matched:
            matched_weight += weight
            matched.append(skill_name)
        else:
            missing.append(skill_name)

    coverage = matched_weight / total_weight if total_weight > 0 else 0.0
    return min(coverage, 1.0), matched, missing


async def compute_match_score(
    candidate_embedding: list[float],
    job_embedding: list[float],
    candidate_skills: list[str],
    required_skills: list[dict],
) -> dict:
    """
    Hybrid scoring:
    - 55% cosine similarity between embeddings
    - 45% weighted skill coverage
    """
    cache_key = f"match:{hashlib.sha256(json.dumps({'ce': candidate_embedding[:10], 'je': job_embedding[:10], 'cs': sorted(candidate_skills)}, sort_keys=True).encode()).hexdigest()}"

    cached = await redis_client.get(cache_key)
    if cached:
        return json.loads(cached)

    # Semantic similarity
    semantic_score = compute_cosine_similarity(candidate_embedding, job_embedding)

    # Skill coverage
    skill_coverage, matched_skills, missing_skills = compute_skill_coverage(
        candidate_skills, required_skills
    )

    # Hybrid score
    if candidate_embedding and job_embedding:
        overall_score = (0.55 * semantic_score) + (0.45 * skill_coverage)
    else:
        # Fall back to skill-only if no embeddings
        overall_score = skill_coverage

    explanation = (
        f"Semantic similarity: {semantic_score:.1%}, "
        f"Skill coverage: {skill_coverage:.1%} "
        f"({len(matched_skills)}/{len(required_skills)} required skills matched)"
    )

    result = {
        "overall_score": round(overall_score, 4),
        "semantic_score": round(semantic_score, 4),
        "skill_coverage": round(skill_coverage, 4),
        "matched_skills": matched_skills,
        "missing_skills": missing_skills,
        "explanation": explanation,
    }

    await redis_client.setex(cache_key, 3600, json.dumps(result))
    return result


async def upsert_candidate_vector(
    candidate_id: str,
    embedding: list[float],
    metadata: dict,
) -> None:
    """Upsert candidate embedding into Pinecone namespace='candidates'."""
    index = get_pinecone_index()
    index.upsert(
        vectors=[
            {
                "id": candidate_id,
                "values": embedding,
                "metadata": {
                    "candidateId": candidate_id,
                    "skills": json.dumps(metadata.get("skills", [])),
                    "experienceYears": float(metadata.get("experienceYears", 0)),
                },
            }
        ],
        namespace="candidates",
    )


async def rank_candidates_for_job(
    job_embedding: list[float],
    top_k: int = 100,
) -> list[dict]:
    """Query Pinecone for top-k candidate matches."""
    index = get_pinecone_index()
    results = index.query(
        vector=job_embedding,
        top_k=top_k,
        namespace="candidates",
        include_metadata=True,
    )

    return [
        {
            "candidateId": match["id"],
            "score": match["score"],
            "metadata": match.get("metadata", {}),
        }
        for match in results.get("matches", [])
    ]
