import re
from openai import AsyncOpenAI
from config import config

client = AsyncOpenAI(api_key=config.OPENAI_API_KEY)

# Protected characteristics to never mention
PROTECTED_CHARACTERISTICS_PATTERNS = [
    r"\b(age|young|old|senior|junior|years old)\b",
    r"\b(gender|male|female|man|woman|he|she|his|her)\b",
    r"\b(race|racial|ethnic|ethnicity|nationality|national origin)\b",
    r"\b(religion|religious|faith|belief|church|mosque|temple)\b",
    r"\b(disability|disabled|handicap|impairment)\b",
    r"\b(pregnancy|pregnant|maternity|paternity)\b",
    r"\b(sexual orientation|gay|lesbian|bisexual|transgender)\b",
    r"\b(marital status|married|single|divorced)\b",
    r"\b(military status|veteran|service member)\b",
]

FEEDBACK_PROMPT = """You are a compassionate HR professional writing a rejection feedback message for a job candidate.

Write a 150-200 word rejection message that:
1. Opens with genuine appreciation for their application
2. Mentions 1-2 specific strengths from their evaluation
3. Names 1-2 specific skill gaps or areas for improvement (be specific, not vague)
4. Provides 1-2 actionable suggestions for improvement
5. Ends with genuine encouragement for their career journey

STRICT RULES:
- NEVER mention: gender, age, nationality, ethnicity, religion, disability, or any protected characteristic
- NEVER compare to other candidates
- NEVER reveal specific scores or rankings
- NEVER use vague phrases like "not the right fit" without explanation
- Be warm, professional, and constructive
- Write in second person (you/your)

Return ONLY the feedback message text, no JSON, no headers."""


def check_for_protected_characteristics(text: str) -> list[str]:
    """Check if feedback contains any protected characteristic mentions."""
    violations = []
    text_lower = text.lower()
    for pattern in PROTECTED_CHARACTERISTICS_PATTERNS:
        matches = re.findall(pattern, text_lower, re.IGNORECASE)
        if matches:
            violations.extend(matches)
    return violations


async def generate_rejection_feedback(
    job_title: str,
    evaluation: dict,
) -> str:
    """
    Generate empathetic rejection feedback.
    Post-generation check ensures no protected characteristics are mentioned.
    """
    # Extract evaluation details
    scores = evaluation.get("scores", {}) if evaluation else {}
    reasoning = evaluation.get("reasoning", {}) if evaluation else {}

    # Find strengths (highest scoring dimensions)
    strengths = []
    if scores:
        sorted_scores = sorted(scores.items(), key=lambda x: x[1], reverse=True)
        for dim, score in sorted_scores[:2]:
            if score > 0.6:
                dim_readable = dim.replace("_", " ").title()
                strengths.append(dim_readable)

    # Find gaps (lowest scoring dimensions)
    gaps = []
    if scores:
        sorted_scores = sorted(scores.items(), key=lambda x: x[1])
        for dim, score in sorted_scores[:2]:
            if score < 0.7:
                dim_readable = dim.replace("_", " ").title()
                gap_reason = reasoning.get(dim, "")
                gaps.append(f"{dim_readable}: {gap_reason}" if gap_reason else dim_readable)

    context = f"""
Job Title: {job_title}
Candidate Strengths: {', '.join(strengths) if strengths else 'General professional background'}
Areas for Improvement: {'; '.join(gaps) if gaps else 'Technical skills alignment with role requirements'}
Overall Recommendation: {evaluation.get('recommendation', 'NO') if evaluation else 'NO'}
"""

    response = await client.chat.completions.create(
        model=config.CHAT_MODEL,
        messages=[
            {"role": "system", "content": FEEDBACK_PROMPT},
            {"role": "user", "content": context},
        ],
        temperature=0.7,
        max_tokens=300,
    )

    feedback = response.choices[0].message.content.strip()

    # Post-generation safety check
    violations = check_for_protected_characteristics(feedback)
    if violations:
        # Regenerate with stricter prompt
        response = await client.chat.completions.create(
            model=config.CHAT_MODEL,
            messages=[
                {
                    "role": "system",
                    "content": FEEDBACK_PROMPT + "\n\nCRITICAL: The previous response contained protected characteristic references. This is strictly forbidden. Focus ONLY on professional skills and experience.",
                },
                {"role": "user", "content": context},
            ],
            temperature=0.5,
            max_tokens=300,
        )
        feedback = response.choices[0].message.content.strip()

        # Final check
        final_violations = check_for_protected_characteristics(feedback)
        if final_violations:
            # Use safe fallback
            feedback = generate_safe_fallback(job_title, strengths, gaps)

    return feedback


def generate_safe_fallback(
    job_title: str,
    strengths: list[str],
    gaps: list[str],
) -> str:
    """Generate a safe, template-based fallback feedback."""
    strength_text = (
        f"We were impressed by your {strengths[0].lower()}" if strengths else "We appreciated your application"
    )
    gap_text = (
        f"we are looking for stronger {gaps[0].split(':')[0].lower()} for this particular role"
        if gaps
        else "the role requires a different skill set than what you currently have"
    )

    return (
        f"Thank you for taking the time to apply for the {job_title} position at our company. "
        f"We carefully reviewed your application and {strength_text}. "
        f"After thorough consideration, we have decided to move forward with other candidates because {gap_text}. "
        f"We encourage you to continue developing your skills in this area — consider taking relevant courses, "
        f"contributing to open-source projects, or seeking mentorship from professionals in the field. "
        f"We genuinely wish you the best in your career journey and hope you find a role that's a great match for your talents."
    )
