from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from services.jd_analyzer import analyze_job_description

router = APIRouter(prefix="/jd", tags=["job-description"])


class AnalyzeJDRequest(BaseModel):
    jd_text: str


@router.post("/analyze")
async def analyze_jd_endpoint(request: AnalyzeJDRequest):
    """Analyze job description for bias and effectiveness, return optimized version."""
    if len(request.jd_text.strip()) < 50:
        raise HTTPException(status_code=400, detail="Job description is too short to analyze")

    try:
        result = await analyze_job_description(request.jd_text)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"JD analysis failed: {str(e)}")
