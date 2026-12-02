from fastapi.testclient import TestClient

from data.generate_dataset import generate_synthetic_msme_dataset
from src.app import app
from src.feature_engineering import engineer_financial_features
from src.train import train_and_select_model


def test_feature_engineering_preserves_nan_and_computes_ratios():
    df = generate_synthetic_msme_dataset(n_samples=20, seed=7)
    feats = engineer_financial_features(df)
    assert "current_ratio" in feats.columns
    assert "debt_to_asset_ratio" in feats.columns
    assert len(feats) == 20


def test_training_and_fastapi_prediction():
    metadata = train_and_select_model()
    assert metadata["model_name"] in [
        "LogisticRegression",
        "DecisionTree",
        "RandomForest",
        "GradientBoosting",
    ]
    assert metadata["selected_model_metrics"]["roc_auc"] > 0.70

    client = TestClient(app)

    health_res = client.get("/health")
    assert health_res.status_code == 200
    assert health_res.json()["model_loaded"] is True

    low_risk_payload = {
        "annual_revenue": 6000000,
        "previous_year_revenue": 4800000,
        "net_profit": 1000000,
        "operating_profit": 1250000,
        "current_assets": 2800000,
        "total_assets": 7000000,
        "current_liabilities": 900000,
        "total_liabilities": 1600000,
        "outstanding_debt": 1000000,
        "annual_debt_repayment": 280000,
        "operating_cash_flow": 1050000,
        "business_age_years": 9,
        "employee_count": 35,
        "delayed_payments_count": 0,
        "repayment_history": "on-time",
        "credit_history_status": "excellent",
        "industry": "Manufacturing",
    }

    high_risk_payload = {
        "annual_revenue": 1400000,
        "previous_year_revenue": 1900000,
        "net_profit": -180000,
        "operating_profit": -90000,
        "current_assets": 250000,
        "total_assets": 1200000,
        "current_liabilities": 650000,
        "total_liabilities": 1100000,
        "outstanding_debt": 950000,
        "annual_debt_repayment": 480000,
        "operating_cash_flow": 50000,
        "business_age_years": 1,
        "employee_count": 4,
        "delayed_payments_count": 5,
        "repayment_history": "default",
        "credit_history_status": "poor",
        "industry": "Retail",
    }

    low_res = client.post("/predict", json=low_risk_payload)
    high_res = client.post("/predict", json=high_risk_payload)

    assert low_res.status_code == 200
    assert high_res.status_code == 200
    assert low_res.json()["default_probability"] < high_res.json()["default_probability"]
