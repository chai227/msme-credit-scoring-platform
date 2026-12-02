"""
Generates a clearly labeled synthetic MSME demonstration dataset for credit risk modeling.
Never present synthetic records as real borrower data.
"""

from pathlib import Path
import numpy as np
import pandas as pd


INDUSTRIES = [
    "Manufacturing",
    "Retail",
    "Services",
    "Trading",
    "Agriculture",
    "Engineering",
    "Textiles",
    "IT & Software",
]

REPAYMENT_HISTORIES = ["on-time", "mostly-on-time", "delayed", "default"]
CREDIT_STATUSES = ["excellent", "good", "average", "poor", "none"]


def generate_synthetic_msme_dataset(n_samples: int = 2500, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)

    business_age = rng.integers(1, 22, size=n_samples)
    employee_count = rng.integers(2, 120, size=n_samples)
    industry = rng.choice(INDUSTRIES, size=n_samples)

    # Log-normal revenue in INR (approx ₹5L to ₹15Cr)
    annual_revenue = np.round(rng.lognormal(mean=15.1, sigma=0.85, size=n_samples), 0)
    growth_shock = rng.normal(loc=0.08, scale=0.18, size=n_samples)
    previous_year_revenue = np.round(
        np.maximum(150000.0, annual_revenue / np.maximum(0.45, 1.0 + growth_shock)), 0
    )

    net_margin = rng.normal(loc=0.09, scale=0.085, size=n_samples)
    net_profit = np.round(annual_revenue * net_margin, 0)
    operating_profit = np.round(net_profit + annual_revenue * rng.uniform(0.01, 0.06, size=n_samples), 0)

    asset_turnover = rng.uniform(0.6, 2.2, size=n_samples)
    total_assets = np.round(annual_revenue / asset_turnover, 0)
    current_assets = np.round(total_assets * rng.uniform(0.28, 0.72, size=n_samples), 0)

    leverage_ratio = np.clip(rng.normal(loc=0.52, scale=0.22, size=n_samples), 0.08, 0.98)
    total_liabilities = np.round(total_assets * leverage_ratio, 0)
    current_liabilities = np.round(total_liabilities * rng.uniform(0.25, 0.75, size=n_samples), 0)

    outstanding_debt = np.round(total_liabilities * rng.uniform(0.45, 0.95, size=n_samples), 0)
    annual_debt_repayment = np.round(outstanding_debt * rng.uniform(0.14, 0.36, size=n_samples), 0)

    ocf_noise = rng.normal(loc=0.02, scale=0.05, size=n_samples)
    operating_cash_flow = np.round(net_profit + annual_revenue * ocf_noise, 0)

    # Repayment & credit history correlated with underlying financial stress
    stress_raw = (
        1.8 * (leverage_ratio - 0.5)
        - 3.2 * net_margin
        + 0.7 * (current_liabilities / np.maximum(1.0, current_assets) - 0.8)
        - 0.04 * (business_age - 5)
    )
    stress_prob = 1.0 / (1.0 + np.exp(-(stress_raw - 0.35)))

    repayment_history = []
    credit_history_status = []
    delayed_payments = []

    for p in stress_prob:
        draw = rng.random()
        if p > 0.65:
            rep = rng.choice(["delayed", "default", "mostly-on-time"], p=[0.48, 0.32, 0.20])
            cred = rng.choice(["poor", "average", "none"], p=[0.55, 0.30, 0.15])
            delays = int(rng.integers(2, 7))
        elif p > 0.38:
            rep = rng.choice(["mostly-on-time", "delayed", "on-time"], p=[0.45, 0.30, 0.25])
            cred = rng.choice(["average", "good", "poor"], p=[0.45, 0.35, 0.20])
            delays = int(rng.integers(0, 3))
        else:
            rep = rng.choice(["on-time", "mostly-on-time"], p=[0.75, 0.25])
            cred = rng.choice(["excellent", "good", "average"], p=[0.50, 0.40, 0.10])
            delays = 0 if draw > 0.15 else 1
        repayment_history.append(rep)
        credit_history_status.append(cred)
        delayed_payments.append(delays)

    repayment_history = np.array(repayment_history)
    credit_history_status = np.array(credit_history_status)
    delayed_payments = np.array(delayed_payments)

    # True latent default log-odds (realistic noise so classification is non-trivial)
    current_ratio = current_assets / np.maximum(1.0, current_liabilities)
    dscr = operating_cash_flow / np.maximum(1.0, annual_debt_repayment)
    rep_risk = np.where(
        repayment_history == "default",
        2.1,
        np.where(repayment_history == "delayed", 1.15, np.where(repayment_history == "mostly-on-time", 0.2, -0.7)),
    )

    logit = (
        -1.35
        + 2.3 * (leverage_ratio - 0.55)
        - 1.05 * np.clip(current_ratio - 1.2, -1.0, 2.0)
        - 4.2 * np.clip(net_margin, -0.3, 0.3)
        - 0.75 * np.clip(dscr - 1.1, -1.5, 2.0)
        + 0.32 * delayed_payments
        + rep_risk
        - 0.05 * np.minimum(business_age, 15)
        + rng.normal(0.0, 0.55, size=n_samples)
    )

    default_prob = 1.0 / (1.0 + np.exp(-logit))
    default_flag = (rng.random(size=n_samples) < default_prob).astype(int)

    df = pd.DataFrame(
        {
            "annual_revenue": annual_revenue,
            "previous_year_revenue": previous_year_revenue,
            "net_profit": net_profit,
            "operating_profit": operating_profit,
            "current_assets": current_assets,
            "total_assets": total_assets,
            "current_liabilities": current_liabilities,
            "total_liabilities": total_liabilities,
            "outstanding_debt": outstanding_debt,
            "annual_debt_repayment": annual_debt_repayment,
            "operating_cash_flow": operating_cash_flow,
            "business_age_years": business_age,
            "employee_count": employee_count,
            "delayed_payments_count": delayed_payments,
            "repayment_history": repayment_history,
            "credit_history_status": credit_history_status,
            "industry": industry,
            "default_flag": default_flag,
        }
    )

    # Introduce small realistic missingness (~3%) on optional numeric fields to test imputation
    for col in ["operating_profit", "previous_year_revenue", "operating_cash_flow"]:
        mask = rng.random(size=n_samples) < 0.03
        df.loc[mask, col] = np.nan

    return df


if __name__ == "__main__":
    out_path = Path(__file__).resolve().parent / "msme_credit_synthetic_demo.csv"
    df = generate_synthetic_msme_dataset()
    df.to_csv(out_path, index=False)
    print(f"Generated synthetic demonstration dataset at {out_path} ({len(df)} rows, default rate={df['default_flag'].mean():.2%})")
