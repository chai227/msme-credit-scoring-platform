"""
Standalone model evaluation script reporting held-out test metrics for all trained candidates.
"""

import json
from pathlib import Path
from src.train import MODELS_DIR, train_and_select_model


def main():
    meta_path = MODELS_DIR / "model_metadata.json"
    if not meta_path.exists():
        metadata = train_and_select_model()
    else:
        with open(meta_path, "r", encoding="utf-8") as f:
            metadata = json.load(f)

    print("=== MSME ML Credit Risk Evaluation Report ===")
    print(f"Selected Model : {metadata['model_name']} ({metadata['model_version']})")
    print(f"Dataset Notice : {metadata['dataset_notice']}")
    print(f"Split          : {metadata['train_rows']} train / {metadata['test_rows']} test")
    print("\nModel Comparison:")
    for model_name, metrics in metadata["all_models_comparison"].items():
        print(
            f"  - {model_name:20s} | Acc={metrics['accuracy']:.4f} | "
            f"Prec={metrics['precision']:.4f} | Rec={metrics['recall']:.4f} | "
            f"F1={metrics['f1_score']:.4f} | AUC={metrics['roc_auc']:.4f} | "
            f"Brier={metrics['brier_score']:.4f}"
        )


if __name__ == "__main__":
    main()
