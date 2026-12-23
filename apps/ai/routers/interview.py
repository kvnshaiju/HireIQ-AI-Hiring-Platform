from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from services.interview_bot import (
    generate_question_bank,
    interview_turn_stream,
    evaluate_interview,
)

router = APIRouter(prefix="/interview", tags=["interview"])


class GenerateQuestionsRequest(BaseModel):
    job_title: str
    dimensions: list[str]
    candidate_summary: str


class InterviewTurnRequest(BaseModel):
    transcript: list[dict]
    context: dict


class EvaluateInterviewRequest(BaseModel):
    transcript: list[dict]
    job_title: str


@router.post("/questions")
async def generate_questions_endpoint(request: GenerateQuestionsRequest):
    """Generate interview question bank for a job."""
    try:
        questions = await generate_question_bank(
            request.job_title,
            request.dimensions,
            request.candidate_summary,
        )
        return {"questions": questions, "count": len(questions)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Question generation failed: {str(e)}")


@router.post("/turn")
async def interview_turn_endpoint(request: InterviewTurnRequest):
    """Stream the next interviewer message (SSE)."""
    async def generate():
        try:
            async for chunk in interview_turn_stream(request.transcript, request.context):
                yield f"data: {chunk}\n\n"
            yield "data: [DONE]\n\n"
        except Exception as e:
            yield f"data: [ERROR] {str(e)}\n\n"

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/evaluate")
async def evaluate_interview_endpoint(request: EvaluateInterviewRequest):
    """Evaluate a completed interview transcript."""
    try:
        result = await evaluate_interview(request.transcript, request.job_title)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Interview evaluation failed: {str(e)}")
