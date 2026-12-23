from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from services.bias_monitor import monitor_selection_fairness
from services.prediction_service import predict_candidate_success

router = APIRouter(prefix="/analytics", tags=["analytics"])


class BiasMonitorRequest(BaseModel):
    job_id: str
    applications: list[dict]


class PredictSuccessRequest(BaseModel):
    candidate: dict
    job: dict


@router.post("/bias")
async def bias_monitor_endpoint(request: BiasMonitorRequest):
    """Monitor selection fairness using EEOC 4/5ths rule."""
    try:
        result = await monitor_selection_fairness(request.job_id, request.applications)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Bias monitoring failed: {str(e)}")


@router.post("/predict")
async def predict_success_endpoint(request: PredictSuccessRequest):
    """Predict candidate success probability for a role."""
    try:
        result = await predict_candidate_success(request.candidate, request.job)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Prediction failed: {str(e)}")
