"""
Trains and compares Logistic Regression, Decision Tree, Random Forest, and
Gradient Boosting classifiers on the synthetic MSME demonstration dataset
with strict train/test separation, probability calibration check, and Matplotlib plots.
"""

import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.tree import DecisionTreeClassifier

from data.generate_dataset import generate_synthetic_msme_dataset
from src.preprocessing import build_preprocessor, clean_raw_dataframe

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_PATH = BASE_DIR / "data" / "msme_credit_synthetic_demo.csv"
MODELS_DIR = BASE_DIR / "models"
PLOTS_DIR = MODELS_DIR / "plots"


def ensure_dataset() -> pd.DataFrame:
    if not DATA_PATH.exists():
        DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
        df = generate_synthetic_msme_dataset()
        df.to_csv(DATA_PATH, index=False)
        return df
    return pd.read_csv(DATA_PATH)


def evaluate_predictions(y_true, y_pred, y_prob):
    return {
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
        "f1_score": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
        "roc_auc": round(float(roc_auc_score(y_true, y_prob)), 4),
        "brier_score": round(float(brier_score_loss(y_true, y_prob)), 4),
        "confusion_matrix": confusion_matrix(y_true, y_pred).tolist(),
    }


def save_plots(comparison_results, roc_curves_data, best_model_name, best_cm):
    PLOTS_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Model Comparison Bar Chart
    names = list(comparison_results.keys())
    f1s = [comparison_results[n]["f1_score"] for n in names]
    aucs = [comparison_results[n]["roc_auc"] for n in names]

    x = np.arange(len(names))
    width = 0.35
    fig, ax = plt.subplots(figsize=(8, 4.5))
    ax.bar(x - width / 2, f1s, width, label="F1-Score", color="#123b70")
    ax.bar(x + width / 2, aucs, width, label="ROC-AUC", color="#2563a6")
    ax.set_ylabel("Score")
    ax.set_title("Model Comparison (Held-Out Test Set - Synthetic Demo Data)")
    ax.set_xticks(x)
    ax.set_xticklabels(names, rotation=12)
    ax.set_ylim(0, 1.05)
    ax.legend()
    plt.tight_layout()
    fig.savefig(PLOTS_DIR / "model_comparison.png", dpi=150)
    plt.close(fig)

    # 2. ROC Curve Plot
    fig, ax = plt.subplots(figsize=(6.5, 5))
    for name, (fpr, tpr, auc_val) in roc_curves_data.items():
        ax.plot(fpr, tpr, label=f"{name} (AUC = {auc_val:.3f})")
    ax.plot([0, 1], [0, 1], "k--", alpha=0.5)
    ax.set_xlabel("False Positive Rate")
    ax.set_ylabel("True Positive Rate")
    ax.set_title("ROC Curves on Held-Out Test Split")
    ax.legend(loc="lower right")
    plt.tight_layout()
    fig.savefig(PLOTS_DIR / "roc_curves.png", dpi=150)
    plt.close(fig)

    # 3. Confusion Matrix for Best Model
    fig, ax = plt.subplots(figsize=(5, 4.2))
    cm = np.array(best_cm)
    im = ax.imshow(cm, cmap="Blues")
    ax.set_title(f"Confusion Matrix: {best_model_name}")
    ax.set_xlabel("Predicted Label (0=Performing, 1=Default)")
    ax.set_ylabel("True Label")
    ax.set_xticks([0, 1])
    ax.set_yticks([0, 1])
    for i in range(2):
        for j in range(2):
            ax.text(j, i, str(cm[i, j]), ha="center", va="center", color="black", fontsize=12)
    fig.colorbar(im, ax=ax)
    plt.tight_layout()
    fig.savefig(PLOTS_DIR / "best_confusion_matrix.png", dpi=150)
    plt.close(fig)


def train_and_select_model():
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    raw_df = ensure_dataset()
    df = clean_raw_dataframe(raw_df)

    target_col = "default_flag"
    X = df.drop(columns=[target_col])
    y = df[target_col].astype(int)

    # Strict stratified split BEFORE any fitting to prevent data leakage
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, stratify=y, random_state=42
    )

    candidates = {
        "LogisticRegression": Pipeline(
            steps=[
                ("preprocessor", build_preprocessor(scale_numeric=True)),
                ("classifier", LogisticRegression(max_iter=1000, random_state=42)),
            ]
        ),
        "DecisionTree": Pipeline(
            steps=[
                ("preprocessor", build_preprocessor(scale_numeric=False)),
                ("classifier", DecisionTreeClassifier(max_depth=6, min_samples_leaf=20, random_state=42)),
            ]
        ),
        "RandomForest": Pipeline(
            steps=[
                ("preprocessor", build_preprocessor(scale_numeric=False)),
                (
                    "classifier",
                    RandomForestClassifier(
                        n_estimators=200, max_depth=8, min_samples_leaf=10, random_state=42
                    ),
                ),
            ]
        ),
        "GradientBoosting": Pipeline(
            steps=[
                ("preprocessor", build_preprocessor(scale_numeric=False)),
                (
                    "classifier",
                    GradientBoostingClassifier(
                        n_estimators=150, learning_rate=0.06, max_depth=3, random_state=42
                    ),
                ),
            ]
        ),
    }

    comparison_results = {}
    roc_curves_data = {}
    best_name = None
    best_auc = -1.0
    best_pipeline = None

    for name, pipe in candidates.items():
        # Wrap with isotonic/sigmoid probability calibration via 3-fold CV inside X_train only
        calibrated = CalibratedClassifierCV(estimator=pipe, method="sigmoid", cv=3)
        calibrated.fit(X_train, y_train)

        y_prob = calibrated.predict_proba(X_test)[:, 1]
        y_pred = (y_prob >= 0.5).astype(int)

        metrics = evaluate_predictions(y_test, y_pred, y_prob)
        comparison_results[name] = metrics

        fpr, tpr, _ = roc_curve(y_test, y_prob)
        roc_curves_data[name] = (fpr, tpr, metrics["roc_auc"])

        if metrics["roc_auc"] > best_auc:
            best_auc = metrics["roc_auc"]
            best_name = name
            best_pipeline = calibrated

    save_plots(
        comparison_results,
        roc_curves_data,
        best_name,
        comparison_results[best_name]["confusion_matrix"],
    )

    model_path = MODELS_DIR / "credit_risk_model.joblib"
    joblib.dump(best_pipeline, model_path)

    metadata = {
        "model_name": best_name,
        "model_version": "ml-demo-v1.0.0",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "dataset_path": str(DATA_PATH.name),
        "dataset_rows": int(len(df)),
        "train_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "positive_default_rate": round(float(y.mean()), 4),
        "calibration_method": "sigmoid (Platt scaling via 3-fold CV on training split)",
        "dataset_notice": (
            "Trained and evaluated on synthetic MSME demonstration data (seed=42), "
            "not real borrower credit bureau records."
        ),
        "selected_model_metrics": comparison_results[best_name],
        "all_models_comparison": comparison_results,
    }

    with open(MODELS_DIR / "model_metadata.json", "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    print(f"Best model selected: {best_name} (ROC-AUC={best_auc:.4f})")
    print(json.dumps(comparison_results, indent=2))
    return metadata


if __name__ == "__main__":
    train_and_select_model()
