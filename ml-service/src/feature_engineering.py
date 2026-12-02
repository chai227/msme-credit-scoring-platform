"""
Feature engineering for MSME financial risk prediction.
Pure transformation functions safe to run inside sklearn FunctionTransformer
with zero target leakage.
"""

import numpy as np
import pandas as pd


NUMERIC_ENGINEERED_FEATURES = [
    "current_ratio",
    "debt_to_asset_ratio",
    "debt_to_equity_ratio",
    "net_profit_margin",
    "operating_profit_margin",
    "revenue_growth",
    "cash_flow_margin",
    "debt_service_coverage",
    "debt_to_revenue_ratio",
    "business_age_years",
    "employee_count",
    "delayed_payments_count",
    "log_annual_revenue",
]

CATEGORICAL_FEATURES = [
    "repayment_history",
    "credit_history_status",
    "industry",
]


def engineer_financial_features(df: pd.DataFrame) -> pd.DataFrame:
    """Computes domain financial ratios cleanly while preserving NaNs for imputation."""
    data = df.copy()

    def safe_div(num, den):
        num_s = pd.to_numeric(num, errors="coerce")
        den_s = pd.to_numeric(den, errors="coerce")
        return np.where((den_s.notna()) & (den_s > 0) & (num_s.notna()), num_s / den_s, np.nan)

    annual_rev = pd.to_numeric(data["annual_revenue"], errors="coerce")
    prev_rev = pd.to_numeric(data["previous_year_revenue"], errors="coerce")
    net_profit = pd.to_numeric(data["net_profit"], errors="coerce")
    op_profit = pd.to_numeric(data["operating_profit"], errors="coerce")
    cur_assets = pd.to_numeric(data["current_assets"], errors="coerce")
    tot_assets = pd.to_numeric(data["total_assets"], errors="coerce")
    cur_liab = pd.to_numeric(data["current_liabilities"], errors="coerce")
    tot_liab = pd.to_numeric(data["total_liabilities"], errors="coerce")
    out_debt = pd.to_numeric(data["outstanding_debt"], errors="coerce")
    ann_repay = pd.to_numeric(data["annual_debt_repayment"], errors="coerce")
    ocf = pd.to_numeric(data["operating_cash_flow"], errors="coerce")

    equity = tot_assets - tot_liab
    out = pd.DataFrame(index=data.index)

    out["current_ratio"] = np.clip(safe_div(cur_assets, np.maximum(cur_liab, 1.0)), 0.0, 10.0)
    out["debt_to_asset_ratio"] = np.clip(safe_div(tot_liab, tot_assets), 0.0, 3.0)
    out["debt_to_equity_ratio"] = np.where(
        (equity.notna()) & (equity > 0),
        np.clip(tot_liab / equity, 0.0, 10.0),
        10.0,
    )
    out["net_profit_margin"] = np.clip(safe_div(net_profit, annual_rev), -1.0, 1.0)
    out["operating_profit_margin"] = np.clip(safe_div(op_profit, annual_rev), -1.0, 1.0)
    out["revenue_growth"] = np.clip(safe_div(annual_rev - prev_rev, prev_rev), -0.9, 3.0)
    out["cash_flow_margin"] = np.clip(safe_div(ocf, annual_rev), -1.0, 1.0)
    out["debt_service_coverage"] = np.clip(
        np.where((ann_repay.notna()) & (ann_repay == 0), np.where(ocf >= 0, 4.0, 0.0), safe_div(ocf, ann_repay)),
        -2.0,
        10.0,
    )
    out["debt_to_revenue_ratio"] = np.clip(safe_div(out_debt, annual_rev), 0.0, 10.0)
    out["business_age_years"] = pd.to_numeric(data["business_age_years"], errors="coerce")
    out["employee_count"] = pd.to_numeric(data["employee_count"], errors="coerce")
    out["delayed_payments_count"] = pd.to_numeric(data["delayed_payments_count"], errors="coerce")
    out["log_annual_revenue"] = np.log1p(np.maximum(annual_rev.fillna(0.0), 0.0))

    for col in CATEGORICAL_FEATURES:
        out[col] = data[col].fillna("unknown").astype(str)

    return out
