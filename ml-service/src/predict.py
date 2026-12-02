"""
Inference helper loading the persisted calibrated Scikit-learn model pipeline.
Outputs default-risk probability and risk label completely separate from the 300-900 credit score.
"""

import json
from pathlib import Path
from typing import Any, Dict, List, Optional

import joblib
import pandas as pd

from src.preprocessing import clean_raw_dataframe

BASE_DIR = Path(__file__).resolve().parent.parent
MODEL_PATH = BASE_DIR / "models" / "credit_risk_model.joblib"
METADATA_PATH = BASE_DIR / "models" / "model_metadata.json"

_CACHED_MODEL = None
_CACHED_METADATA = None


def load_model_bundle():
    global _CACHED_MODEL, _CACHED_METADATA
    if _CACHED_MODEL is None:
        if not MODEL_PATH.exists():
            raise FileNotFoundError(
                f"Trained model artifact not found at {MODEL_PATH}. Run 'python -m src.train' first."
            )
        _CACHED_MODEL = joblib.load(MODEL_PATH)
    if _CACHED_METADATA is None and METADATA_PATH.exists():
        with open(METADATA_PATH, "r", encoding="utf-8") as f:
            _CACHED_METADATA = json.load(f)
    return _CACHED_MODEL, (_CACHED_METADATA or {})


def extract_risk_drivers(payload: Dict[str, Any]) -> List[str]:
    drivers = []
    tot_assets = payload.get("total_assets") or 0
    tot_liab = payload.get("total_liabilities") or 0
    cur_assets = payload.get("current_assets") or 0
    cur_liab = payload.get("current_liabilities") or 0
    rev = payload.get("annual_revenue") or 0
    profit = payload.get("net_profit") or 0
    ocf = payload.get("operating_cash_flow") or 0
    repay = payload.get("annual_debt_repayment") or 0

    if tot_assets > 0:
        dta = tot_liab / tot_assets
        if dta > 0.65:
            drivers.append(f"High Debt-to-Asset ratio ({dta:.1%}) elevates default risk")
        elif dta < 0.40:
            drivers.append(f"Conservative Debt-to-Asset ratio ({dta:.1%}) reduces default risk")

    if cur_liab > 0:
        cr = cur_assets / cur_liab
        if cr < 1.1:
            drivers.append(f"Tight liquidity (Current Ratio {cr:.2f}x)")
        elif cr >= 1.8:
            drivers.append(f"Strong short-term liquidity (Current Ratio {cr:.2f}x)")

    if rev > 0:
        margin = profit / rev
        if margin < 0.03:
            drivers.append(f"Thin/negative net margin ({margin:.1%})")
        elif margin >= 0.12:
            drivers.append(f"Healthy net profitability ({margin:.1%})")

    if repay > 0:
        dscr = ocf / repay
        if dscr < 1.1:
            drivers.append(f"Low debt service cash coverage ({dscr:.2f}x)")

    rep_hist = payload.get("repayment_history", "")
    if rep_hist in ("delayed", "default"):
        drivers.append(f"Prior repayment behavior flagged as '{rep_hist}'")
    elif rep_hist == "on-time":
        drivers.append("Consistent on-time repayment history")

    return drivers[:4]


def predict_single(payload: Dict[str, Any]) -> Dict[str, Any]:
    model, metadata = load_model_bundle()

    row = {
        "annual_revenue": payload.get("annual_revenue"),
        "previous_year_revenue": payload.get("previous_year_revenue"),
        "net_profit": payload.get("net_profit"),
        "operating_profit": payload.get("operating_profit"),
        "current_assets": payload.get("current_assets"),
        "total_assets": payload.get("total_assets"),
        "current_liabilities": payload.get("current_liabilities"),
        "total_liabilities": payload.get("total_liabilities"),
        "outstanding_debt": payload.get("outstanding_debt"),
        "annual_debt_repayment": payload.get("annual_debt_repayment"),
        "operating_cash_flow": payload.get("operating_cash_flow"),
        "business_age_years": payload.get("business_age_years"),
        "employee_count": payload.get("employee_count"),
        "delayed_payments_count": payload.get("delayed_payments_count", 0),
        "repayment_history": payload.get("repayment_history", "unknown"),
        "credit_history_status": payload.get("credit_history_status", "unknown"),
        "industry": payload.get("industry", "unknown"),
    }

    df = clean_raw_dataframe(pd.DataFrame([row]))
    prob = float(model.predict_proba(df)[0, 1])
    prob_pct = round(prob * 100.0, 2)

    if prob < 0.25:
        risk_label = "Low Default Risk"
    elif prob < 0.55:
        risk_label = "Moderate Default Risk"
    else:
        risk_label = "High Default Risk"

    metrics = metadata.get("selected_model_metrics", {})

    return {
        "default_probability": round(prob, 4),
        "default_probability_percent": prob_pct,
        "predicted_default_flag": int(prob >= 0.5),
        "risk_label": risk_label,
        "model_name": metadata.get("model_name", "CalibratedClassifier"),
        "model_version": metadata.get("model_version", "ml-demo-v1.0.0"),
        "test_roc_auc": metrics.get("roc_auc"),
        "calibration_note": (
            f"Calibrated probability via {metadata.get('calibration_method', 'Platt scaling')}. "
            "Distinct from the 300-900 rule-based credit score."
        ),
        "dataset_notice": metadata.get(
            "dataset_notice",
            "Trained on synthetic demonstration data.",
        ),
        "top_risk_drivers": extract_risk_drivers(payload),
    }
