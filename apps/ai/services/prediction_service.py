import json
import hashlib
from openai import AsyncOpenAI
from config import config
import redis.asyncio as aioredis

client = AsyncOpenAI(api_key=config.OPENAI_API_KEY)
redis_client = aioredis.from_url(config.REDIS_URL, decode_responses=True)

PREDICTION_PROMPT = """You are an expert talent analytics specialist predicting candidate success.

Based on the candidate profile and job requirements, predict:
1. Performance likelihood (how well they'll perform in the role)
2. Retention likelihood (how likely they are to stay 12+ months)
3. Ramp-up time (weeks to full productivity)
4. Key success factors
5. Risk factors

Return a JSON object with this exact schema:
{
  "performance_score": 0-100,
  "retention_score": 0-100,
  "ramp_up_weeks": number,
  "overall_success_probability": 0-100,
  "success_factors": ["string"],
  "risk_factors": ["string"],
  "reasoning": "2-3 sentence explanation",
  "confidence": 0.0-1.0,
  "recommendation": "STRONG_HIRE|HIRE|CONDITIONAL|PASS"
}

Return ONLY valid JSON."""


async def predict_candidate_success(
    candidate: dict,
    job: dict,
) -> dict:
    """
    Predict candidate performance and retention probability.
    """
    cache_key = f"predict:{hashlib.sha256(json.dumps({'c': candidate, 'j': job}, sort_keys=True).encode()).hexdigest()}"

    cached = await redis_client.get(cache_key)
    if cached:
        return json.loads(cached)

    candidate_profile = f"""
Candidate Skills: {', '.join(candidate.get('skills', []))}
Experience Years: {candidate.get('experienceYears', 0)}
Match Score: {candidate.get('matchScore', 0):.1%} if isinstance(candidate.get('matchScore'), float) else {candidate.get('matchScore', 0)}
Evaluation Scores: {json.dumps(candidate.get('evaluation', {}).get('scores', {}) if candidate.get('evaluation') else {}, indent=2)}
"""

    job_profile = f"""
Job Title: {job.get('title', '')}
Required Skills: {', '.join(job.get('requiredSkills', []))}
"""

    response = await client.chat.completions.create(
        model=config.CHAT_MODEL,
        messages=[
            {"role": "system", "content": PREDICTION_PROMPT},
            {
                "role": "user",
                "content": f"CANDIDATE:\n{candidate_profile}\n\nJOB:\n{job_profile}",
            },
        ],
        response_format={"type": "json_object"},
        temperature=0.3,
    )

    result = json.loads(response.choices[0].message.content)

    await redis_client.setex(cache_key, 3600, json.dumps(result))
    return result
