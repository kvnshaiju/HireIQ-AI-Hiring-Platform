import asyncio
import io
import json
import hashlib
from dataclasses import dataclass, field
from typing import Optional
import pdfplumber
import docx2txt
from openai import AsyncOpenAI
from config import config
import redis.asyncio as aioredis

client = AsyncOpenAI(api_key=config.OPENAI_API_KEY)
redis_client = aioredis.from_url(config.REDIS_URL, decode_responses=True)

EXTRACTION_PROMPT = """You are an expert resume parser. Extract all information from the resume text below and return a JSON object with EXACTLY this schema:

{
  "contact": {
    "name": "string or null",
    "email": "string or null",
    "phone": "string or null",
    "location": "string or null",
    "linkedin": "string or null"
  },
  "work_experience": [
    {
      "company": "string",
      "title": "string",
      "start_date": "YYYY-MM or null",
      "end_date": "YYYY-MM or null (use 'present' if current)",
      "description": "string",
      "achievements": ["string"]
    }
  ],
  "education": [
    {
      "institution": "string",
      "degree": "string",
      "field": "string",
      "graduation_year": "number or null"
    }
  ],
  "skills": ["string"],
  "certifications": ["string"],
  "total_years_experience": "number (float)"
}

Return ONLY valid JSON. No markdown, no explanation."""

EVALUATION_PROMPT = """You are a senior technical recruiter evaluating a candidate's resume against a job description.

Score the candidate across these 5 dimensions (0.0 to 1.0):
1. skill_match: How well do the candidate's skills match the required skills?
2. experience_relevance: How relevant is the candidate's work experience to this role?
3. seniority_fit: Does the candidate's seniority level match the role requirements?
4. education_match: Does the candidate's education meet the requirements?
5. achievement_quality: How impressive and relevant are the candidate's achievements?

Return a JSON object with this exact schema:
{
  "scores": {
    "skill_match": 0.0-1.0,
    "experience_relevance": 0.0-1.0,
    "seniority_fit": 0.0-1.0,
    "education_match": 0.0-1.0,
    "achievement_quality": 0.0-1.0
  },
  "overall_score": 0.0-1.0,
  "reasoning": {
    "skill_match": "explanation",
    "experience_relevance": "explanation",
    "seniority_fit": "explanation",
    "education_match": "explanation",
    "achievement_quality": "explanation",
    "overall": "2-3 sentence summary"
  },
  "recommendation": "STRONG_YES | YES | MAYBE | NO",
  "red_flags": ["string"],
  "confidence": 0.0-1.0
}

Return ONLY valid JSON."""


@dataclass
class ParsedResume:
    contact: dict = field(default_factory=dict)
    work_experience: list = field(default_factory=list)
    education: list = field(default_factory=list)
    skills: list = field(default_factory=list)
    certifications: list = field(default_factory=list)
    total_years_experience: float = 0.0
    embedding: Optional[list] = None
    raw_text: str = ""


@dataclass
class EvaluationResult:
    scores: dict = field(default_factory=dict)
    overall_score: float = 0.0
    reasoning: dict = field(default_factory=dict)
    recommendation: str = "MAYBE"
    red_flags: list = field(default_factory=list)
    confidence: float = 0.5


def extract_text_from_pdf(file_bytes: bytes) -> str:
    """Extract text from PDF using pdfplumber."""
    text_parts = []
    with pdfplumber.open(io.BytesIO(file_bytes)) as pdf:
        for page in pdf.pages:
            text = page.extract_text()
            if text:
                text_parts.append(text)
    return "\n".join(text_parts)


def extract_text_from_docx(file_bytes: bytes) -> str:
    """Extract text from DOCX using docx2txt."""
    with io.BytesIO(file_bytes) as f:
        return docx2txt.process(f)


def extract_text(file_bytes: bytes, mime_type: str) -> str:
    """Extract text from resume file based on MIME type."""
    if mime_type == "application/pdf":
        return extract_text_from_pdf(file_bytes)
    elif mime_type in (
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/msword",
    ):
        return extract_text_from_docx(file_bytes)
    else:
        raise ValueError(f"Unsupported MIME type: {mime_type}")


async def get_embedding(text: str) -> list[float]:
    """Generate embedding using text-embedding-3-large with Redis caching."""
    cache_key = f"embedding:{hashlib.sha256(text.encode()).hexdigest()}"

    cached = await redis_client.get(cache_key)
    if cached:
        return json.loads(cached)

    response = await client.embeddings.create(
        model=config.EMBEDDING_MODEL,
        input=text[:8000],  # Truncate to avoid token limits
    )
    embedding = response.data[0].embedding

    # Cache for 24 hours
    await redis_client.setex(cache_key, 86400, json.dumps(embedding))
    return embedding


async def extract_resume_data(text: str) -> dict:
    """Use GPT-4o to extract structured data from resume text."""
    cache_key = f"resume_extract:{hashlib.sha256(text.encode()).hexdigest()}"

    cached = await redis_client.get(cache_key)
    if cached:
        return json.loads(cached)

    response = await client.chat.completions.create(
        model=config.CHAT_MODEL,
        messages=[
            {"role": "system", "content": EXTRACTION_PROMPT},
            {"role": "user", "content": f"Resume text:\n\n{text[:12000]}"},
        ],
        response_format={"type": "json_object"},
        temperature=0.1,
    )

    result = json.loads(response.choices[0].message.content)

    # Cache for 1 hour
    await redis_client.setex(cache_key, 3600, json.dumps(result))
    return result


async def process_resume(file_bytes: bytes, mime_type: str) -> dict:
    """
    Full async pipeline:
    1. Extract raw text
    2. Run LLM extraction + embedding concurrently
    3. Return ParsedResume
    """
    raw_text = extract_text(file_bytes, mime_type)

    if not raw_text.strip():
        raise ValueError("Could not extract text from resume file")

    # Run extraction and embedding concurrently
    extraction_task = asyncio.create_task(extract_resume_data(raw_text))
    embedding_task = asyncio.create_task(get_embedding(raw_text))

    extracted, embedding = await asyncio.gather(extraction_task, embedding_task)

    return {
        **extracted,
        "embedding": embedding,
        "raw_text": raw_text[:5000],  # Store first 5k chars
    }


async def evaluate_resume_vs_job(parsed_resume: dict, job: dict) -> dict:
    """
    Score resume against job across 5 dimensions.
    Returns scores + reasoning + recommendation + red_flags.
    """
    cache_key = f"eval:{hashlib.sha256(json.dumps({'resume': parsed_resume, 'job': job}, sort_keys=True).encode()).hexdigest()}"

    cached = await redis_client.get(cache_key)
    if cached:
        return json.loads(cached)

    resume_summary = f"""
Candidate: {parsed_resume.get('contact', {}).get('name', 'Unknown')}
Experience: {parsed_resume.get('total_years_experience', 0)} years
Skills: {', '.join(parsed_resume.get('skills', [])[:20])}
Work History: {json.dumps(parsed_resume.get('work_experience', [])[:3], indent=2)}
Education: {json.dumps(parsed_resume.get('education', []), indent=2)}
"""

    job_summary = f"""
Job Title: {job.get('title', '')}
Description: {job.get('description', '')[:1000]}
Required Skills: {', '.join([s.get('name', '') for s in job.get('skills', [])])}
Requirements: {json.dumps(job.get('requirements', {}), indent=2)}
"""

    response = await client.chat.completions.create(
        model=config.CHAT_MODEL,
        messages=[
            {"role": "system", "content": EVALUATION_PROMPT},
            {
                "role": "user",
                "content": f"RESUME:\n{resume_summary}\n\nJOB:\n{job_summary}",
            },
        ],
        response_format={"type": "json_object"},
        temperature=0.2,
    )

    result = json.loads(response.choices[0].message.content)

    # Cache for 1 hour
    await redis_client.setex(cache_key, 3600, json.dumps(result))
    return result
