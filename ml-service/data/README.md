# Dataset Provenance & Documentation

## Dataset File
- `msme_credit_synthetic_demo.csv` (generated deterministically by `generate_dataset.py` with `seed=42`, 2,500 records).

## Provenance & Notice
- **Type**: Synthetic Demonstration Dataset (NOT real borrower records).
- **Purpose**: Academic demonstration and evaluation of MSME default-risk classification models (Logistic Regression, Decision Tree, Random Forest, Gradient Boosting) inside the MSME Credit Scoring Platform.
- **Why Synthetic**: Real proprietary MSME borrower default datasets with matching Indian MSME financial statement fields (annual revenue, operating cash flow, current/total assets & liabilities, repayment delays) are restricted under banking privacy regulations. This synthetic generator models realistic distributions, controlled missingness (~3% on optional columns to exercise imputation), and a noisy logistic risk surface so models can be trained, compared, and evaluated without data leakage.

## Target Variable
- `default_flag`: Binary (`0` = Non-default / Performing, `1` = Default / High Credit Distress).
