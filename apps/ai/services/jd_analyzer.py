import json
import re
import hashlib
from openai import AsyncOpenAI
from config import config
import redis.asyncio as aioredis

client = AsyncOpenAI(api_key=config.OPENAI_API_KEY)
redis_client = aioredis.from_url(config.REDIS_URL, decode_responses=True)

# Bias pattern dictionaries
BIAS_PATTERNS = {
    "gendered_language": [
        r"\b(rockstar|ninja|guru|wizard|superhero|badass)\b",
        r"\b(aggressive|dominant|competitive)\b",
        r"\b(nurturing|supportive|collaborative)\b",
        r"\b(manpower|mankind|chairman|manmade)\b",
        r"\b(he or she|his or her)\b",
        r"\b(guys|gals)\b",
    ],
    "exclusionary": [
        r"\bnative (english|speaker)\b",
        r"\b(young|energetic|recent graduate|fresh)\b",
        r"\b(digital native)\b",
        r"\b(must be able to lift|physical requirements)\b",
    ],
    "unnecessary_requirements": [
        r"\b(degree required|must have degree|bachelor.s required)\b",
        r"\b(\d+\+? years? (of )?experience required)\b",
        r"\b(must have worked at (google|facebook|amazon|apple|microsoft))\b",
        r"\b(ivy league|top university|elite school)\b",
    ],
    "vague_culture": [
        r"\b(culture fit|culture add)\b",
        r"\b(work hard play hard)\b",
        r"\b(fast.paced environment)\b",
        r"\b(startup mentality)\b",
    ],
}

JD_ANALYSIS_PROMPT = """You are an expert in inclusive hiring and job description optimization.

Analyze this job description for:
1. Bias patterns (gendered language, exclusionary requirements, unnecessary qualifications)
2. Effectiveness (clarity, specificity, appeal to diverse candidates)
3. Missing elements (salary range, growth opportunities, DEI statement)

Then rewrite the job description to be more inclusive and effective.

Return a JSON object with this exact schema:
{
  "bias_score": 0-100 (0=highly biased, 100=completely unbiased),
  "effectiveness_score": 0-100 (0=ineffective, 100=highly effective),
  "issues": [
    {
      "type": "gendered_language|exclusionary|unnecessary_requirement|vague_culture|other",
      "text": "the problematic text",
      "suggestion": "how to fix it",
      "severity": "high|medium|low"
    }
  ],
  "optimized_jd": "the rewritten job description",
  "summary": "2-3 sentence analysis summary",
  "improvements": ["list of key improvements made"]
}

Return ONLY valid JSON."""


def scan_bias_patterns(text: str) -> list[dict]:
    """Rule-based regex scan for bias patterns."""
    issues = []
    text_lower = text.lower()

    for category, patterns in BIAS_PATTERNS.items():
        for pattern in patterns:
            matches = re.findall(pattern, text_lower, re.IGNORECASE)
            for match in matches:
                issues.append({
                    "type": category,
                    "text": match if isinstance(match, str) else " ".join(match),
                    "suggestion": get_suggestion(category, match if isinstance(match, str) else " ".join(match)),
                    "severity": get_severity(category),
                    "source": "rule_based",
                })

    return issues


def get_suggestion(category: str, text: str) -> str:
    suggestions = {
        "gendered_language": f"Replace '{text}' with neutral language like 'experienced professional' or 'skilled engineer'",
        "exclusionary": f"Remove or rephrase '{text}' to be more inclusive",
        "unnecessary_requirements": f"Consider if '{text}' is truly necessary or if equivalent experience suffices",
        "vague_culture": f"Replace '{text}' with specific, measurable expectations",
    }
    return suggestions.get(category, f"Review and consider removing or rephrasing '{text}'")


def get_severity(category: str) -> str:
    severity_map = {
        "gendered_language": "medium",
        "exclusionary": "high",
        "unnecessary_requirements": "medium",
        "vague_culture": "low",
    }
    return severity_map.get(category, "low")


async def analyze_job_description(jd_text: str) -> dict:
    """
    Full JD analysis:
    1. Rule-based regex scan
    2. GPT-4o deep analysis
    3. Merge findings
    """
    cache_key = f"jd_analysis:{hashlib.sha256(jd_text.encode()).hexdigest()}"

    cached = await redis_client.get(cache_key)
    if cached:
        return json.loads(cached)

    # Step 1: Rule-based scan
    rule_based_issues = scan_bias_patterns(jd_text)

    # Step 2: GPT-4o analysis
    response = await client.chat.completions.create(
        model=config.CHAT_MODEL,
        messages=[
            {"role": "system", "content": JD_ANALYSIS_PROMPT},
            {"role": "user", "content": f"Job Description:\n\n{jd_text[:8000]}"},
        ],
        response_format={"type": "json_object"},
        temperature=0.3,
    )

    llm_result = json.loads(response.choices[0].message.content)

    # Step 3: Merge findings (deduplicate by text)
    all_issues = llm_result.get("issues", [])
    existing_texts = {i.get("text", "").lower() for i in all_issues}

    for rule_issue in rule_based_issues:
        if rule_issue["text"].lower() not in existing_texts:
            all_issues.append(rule_issue)
            existing_texts.add(rule_issue["text"].lower())

    result = {
        **llm_result,
        "issues": all_issues,
        "rule_based_issues_count": len(rule_based_issues),
    }

    await redis_client.setex(cache_key, 3600, json.dumps(result))
    return result
