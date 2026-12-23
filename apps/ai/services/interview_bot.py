import json
import hashlib
from typing import AsyncGenerator
from openai import AsyncOpenAI
from config import config
import redis.asyncio as aioredis

client = AsyncOpenAI(api_key=config.OPENAI_API_KEY)
redis_client = aioredis.from_url(config.REDIS_URL, decode_responses=True)

QUESTION_GENERATION_PROMPT = """You are an expert technical interviewer. Generate a comprehensive question bank for interviewing a candidate.

Generate exactly 15 questions covering these dimensions:
- technical_knowledge (3 questions): Deep technical questions specific to the role
- problem_solving (3 questions): Situational and behavioral problem-solving
- communication (2 questions): How they communicate and collaborate
- cultural_fit (3 questions): Values, work style, team dynamics
- leadership_potential (2 questions): Initiative, mentoring, ownership
- motivation (2 questions): Why this role, career goals

Return a JSON object with this schema:
{
  "questions": [
    {
      "id": "q1",
      "question": "string",
      "dimension": "technical_knowledge|problem_solving|communication|cultural_fit|leadership_potential|motivation",
      "type": "behavioral|technical|situational",
      "follow_ups": ["string"],
      "evaluation_criteria": ["string"]
    }
  ]
}

Return ONLY valid JSON."""

INTERVIEWER_SYSTEM_PROMPT = """You are a professional, warm, and insightful AI interviewer conducting a structured job interview.

Your role:
- Ask thoughtful, relevant questions based on the job and candidate context
- Listen carefully and ask natural follow-up questions
- Keep the conversation flowing naturally
- Be encouraging but professional
- Cover the key dimensions: technical skills, problem-solving, communication, cultural fit

Guidelines:
- Ask ONE question at a time
- Keep responses concise (2-4 sentences max before the question)
- After {questions_asked} questions, start wrapping up gracefully
- If {questions_asked} >= 10, thank the candidate and end the interview
- Never reveal evaluation criteria or scoring
- Never ask about protected characteristics (age, gender, race, religion, disability, etc.)

Job: {job_title}
Candidate: {candidate_name}
Questions asked so far: {questions_asked}
Uncovered dimensions: {uncovered_dimensions}"""

EVALUATION_PROMPT = """You are an expert hiring manager evaluating a completed job interview transcript.

Evaluate the candidate across these 5 dimensions (0-100 scale):
1. technical_knowledge: Depth and accuracy of technical knowledge
2. problem_solving: Approach to problems, structured thinking
3. communication: Clarity, conciseness, listening skills
4. cultural_fit: Values alignment, collaboration style
5. leadership_potential: Initiative, ownership, growth mindset

For each dimension, cite specific quotes from the transcript as evidence.

Return a JSON object with this exact schema:
{
  "dimension_scores": {
    "technical_knowledge": {"score": 0-100, "evidence": "quote from transcript", "reasoning": "explanation"},
    "problem_solving": {"score": 0-100, "evidence": "quote", "reasoning": "explanation"},
    "communication": {"score": 0-100, "evidence": "quote", "reasoning": "explanation"},
    "cultural_fit": {"score": 0-100, "evidence": "quote", "reasoning": "explanation"},
    "leadership_potential": {"score": 0-100, "evidence": "quote", "reasoning": "explanation"}
  },
  "overall_score": 0-100,
  "hire_recommendation": "STRONG_HIRE|HIRE|MAYBE|NO_HIRE",
  "summary": "3-4 sentence overall assessment",
  "notable_moments": ["positive highlights"],
  "concerns": ["areas of concern"]
}

Return ONLY valid JSON."""


async def generate_question_bank(
    job_title: str,
    dimensions: list[str],
    candidate_summary: str,
) -> list[dict]:
    """Generate 15 interview questions covering key dimensions."""
    cache_key = f"questions:{hashlib.sha256(f'{job_title}{candidate_summary}'.encode()).hexdigest()}"

    cached = await redis_client.get(cache_key)
    if cached:
        return json.loads(cached)

    response = await client.chat.completions.create(
        model=config.CHAT_MODEL,
        messages=[
            {"role": "system", "content": QUESTION_GENERATION_PROMPT},
            {
                "role": "user",
                "content": f"Job Title: {job_title}\nCandidate: {candidate_summary}\nDimensions to cover: {', '.join(dimensions)}",
            },
        ],
        response_format={"type": "json_object"},
        temperature=0.7,
    )

    result = json.loads(response.choices[0].message.content)
    questions = result.get("questions", [])

    await redis_client.setex(cache_key, 3600, json.dumps(questions))
    return questions


async def interview_turn_stream(
    transcript: list[dict],
    context: dict,
) -> AsyncGenerator[str, None]:
    """
    Stream the interviewer's next message using GPT-4o.
    Yields SSE-formatted chunks.
    """
    questions_asked = context.get("questions_asked", 0)
    job_title = context.get("job_title", "the position")
    candidate_name = context.get("candidate_name", "the candidate")

    # Determine uncovered dimensions
    covered = set()
    for msg in transcript:
        if msg.get("role") == "assistant":
            content = msg.get("content", "").lower()
            if any(kw in content for kw in ["technical", "experience", "skill", "code", "system"]):
                covered.add("technical_knowledge")
            if any(kw in content for kw in ["problem", "challenge", "situation", "how did you"]):
                covered.add("problem_solving")
            if any(kw in content for kw in ["team", "collaborate", "communicate", "stakeholder"]):
                covered.add("communication")
            if any(kw in content for kw in ["culture", "value", "environment", "work style"]):
                covered.add("cultural_fit")

    all_dimensions = {"technical_knowledge", "problem_solving", "communication", "cultural_fit", "leadership_potential"}
    uncovered = list(all_dimensions - covered)

    system_prompt = INTERVIEWER_SYSTEM_PROMPT.format(
        job_title=job_title,
        candidate_name=candidate_name,
        questions_asked=questions_asked,
        uncovered_dimensions=", ".join(uncovered) if uncovered else "all covered",
    )

    messages = [{"role": "system", "content": system_prompt}]

    # Add transcript to messages
    for turn in transcript[-20:]:  # Last 20 turns for context
        role = turn.get("role", "user")
        content = turn.get("content", "")
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": content})

    stream = await client.chat.completions.create(
        model=config.CHAT_MODEL,
        messages=messages,
        stream=True,
        temperature=0.8,
        max_tokens=300,
    )

    async for chunk in stream:
        delta = chunk.choices[0].delta
        if delta.content:
            yield delta.content


async def evaluate_interview(
    transcript: list[dict],
    job_title: str,
) -> dict:
    """Evaluate a completed interview transcript."""
    transcript_text = "\n".join(
        [f"{t.get('role', 'unknown').upper()}: {t.get('content', '')}" for t in transcript]
    )

    response = await client.chat.completions.create(
        model=config.CHAT_MODEL,
        messages=[
            {"role": "system", "content": EVALUATION_PROMPT},
            {
                "role": "user",
                "content": f"Job Title: {job_title}\n\nInterview Transcript:\n{transcript_text[:12000]}",
            },
        ],
        response_format={"type": "json_object"},
        temperature=0.2,
    )

    return json.loads(response.choices[0].message.content)
