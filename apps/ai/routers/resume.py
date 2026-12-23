import base64
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from services.resume_pipeline import process_resume, evaluate_resume_vs_job
from services.feedback_generator import generate_rejection_feedback

router = APIRouter(prefix="/resume", tags=["resume"])


class ProcessResumeRequest(BaseModel):
    file_base64: str
    mime_type: str


class EvaluateResumeRequest(BaseModel):
    parsed_resume: dict
    job: dict


class FeedbackRequest(BaseModel):
    job_title: str
    evaluation: dict | None = None


@router.post("/process")
async def process_resume_endpoint(request: ProcessResumeRequest):
    """Parse resume file and extract structured data + embedding."""
    try:
        file_bytes = base64.b64decode(request.file_base64)
        result = await process_resume(file_bytes, request.mime_type)
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Resume processing failed: {str(e)}")


@router.post("/evaluate")
async def evaluate_resume_endpoint(request: EvaluateResumeRequest):
    """Deep evaluation of resume against job requirements."""
    try:
        result = await evaluate_resume_vs_job(request.parsed_resume, request.job)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Evaluation failed: {str(e)}")


@router.post("/feedback")
async def generate_feedback_endpoint(request: FeedbackRequest):
    """Generate empathetic rejection feedback for a candidate."""
    try:
        feedback = await generate_rejection_feedback(request.job_title, request.evaluation or {})
        return {"feedback": feedback}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Feedback generation failed: {str(e)}")
