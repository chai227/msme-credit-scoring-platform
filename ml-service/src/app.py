"""
FastAPI microservice exposing ML default-risk predictions and model evaluation metadata.
"""

from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from src.predict import load_model_bundle, predict_single


class PredictionRequest(BaseModel):
    annual_revenue: float = Field(..., ge=0)
    previous_year_revenue: Optional[float] = Field(default=None, ge=0)
    net_profit: float
    operating_profit: Optional[float] = None
    current_assets: float = Field(..., ge=0)
    total_assets: float = Field(..., gt=0)
    current_liabilities: float = Field(..., ge=0)
    total_liabilities: float = Field(..., ge=0)
    outstanding_debt: float = Field(..., ge=0)
    annual_debt_repayment: float = Field(..., ge=0)
    operating_cash_flow: Optional[float] = None
    business_age_years: float = Field(..., ge=0)
    employee_count: int = Field(..., ge=1)
    delayed_payments_count: int = Field(default=0, ge=0)
    repayment_history: str = "on-time"
    credit_history_status: str = "good"
    industry: str = "Manufacturing"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        load_model_bundle()
    except FileNotFoundError:
        pass
    yield


app = FastAPI(
    title="MSME Credit Risk ML Service",
    description="Scikit-learn calibrated default-risk prediction microservice (separate from 300-900 rule-based score).",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    try:
        _, metadata = load_model_bundle()
        return {
            "status": "ok",
            "model_loaded": True,
            "model_name": metadata.get("model_name"),
            "model_version": metadata.get("model_version"),
        }
    except FileNotFoundError as exc:
        return {"status": "degraded", "model_loaded": False, "error": str(exc)}


@app.get("/model-info")
def model_info():
    try:
        _, metadata = load_model_bundle()
        return metadata
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.post("/predict")
def predict(req: PredictionRequest):
    if req.current_assets > req.total_assets:
        raise HTTPException(status_code=400, detail="current_assets cannot exceed total_assets")
    if req.current_liabilities > req.total_liabilities:
        raise HTTPException(
            status_code=400, detail="current_liabilities cannot exceed total_liabilities"
        )
    try:
        return predict_single(req.model_dump())
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
