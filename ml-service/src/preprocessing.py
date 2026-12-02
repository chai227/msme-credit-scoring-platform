"""
Leakage-safe preprocessing and ColumnTransformer builder.
"""

import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, OneHotEncoder, StandardScaler

from src.feature_engineering import (
    CATEGORICAL_FEATURES,
    NUMERIC_ENGINEERED_FEATURES,
    engineer_financial_features,
)


def clean_raw_dataframe(df: pd.DataFrame) -> pd.DataFrame:
    """Normalizes raw MSME records without fitting any dataset-level statistics."""
    cleaned = df.copy()
    numeric_cols = [
        "annual_revenue",
        "previous_year_revenue",
        "net_profit",
        "operating_profit",
        "current_assets",
        "total_assets",
        "current_liabilities",
        "total_liabilities",
        "outstanding_debt",
        "annual_debt_repayment",
        "operating_cash_flow",
        "business_age_years",
        "employee_count",
        "delayed_payments_count",
    ]
    for col in numeric_cols:
        if col in cleaned.columns:
            cleaned[col] = pd.to_numeric(cleaned[col], errors="coerce")

    for cat in CATEGORICAL_FEATURES:
        if cat in cleaned.columns:
            cleaned[cat] = cleaned[cat].astype(str).str.strip().replace({"": "unknown", "nan": "unknown"})

    return cleaned


def build_preprocessor(scale_numeric: bool = True) -> Pipeline:
    """
    Returns an unfitted sklearn Pipeline that engineers features,
    imputes missing values, scales numerics (optional), and one-hot encodes categoricals.
    Fitting happens strictly on training folds.
    """
    num_steps = [("imputer", SimpleImputer(strategy="median"))]
    if scale_numeric:
        num_steps.append(("scaler", StandardScaler()))

    numeric_pipe = Pipeline(steps=num_steps)

    categorical_pipe = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
        ]
    )

    col_transformer = ColumnTransformer(
        transformers=[
            ("num", numeric_pipe, NUMERIC_ENGINEERED_FEATURES),
            ("cat", categorical_pipe, CATEGORICAL_FEATURES),
        ],
        remainder="drop",
    )

    return Pipeline(
        steps=[
            ("features", FunctionTransformer(engineer_financial_features, validate=False)),
            ("columns", col_transformer),
        ]
    )
