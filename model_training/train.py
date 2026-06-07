"""
SailGP Race Intelligence — ML Training Pipeline
Colab-compatible: run `python train.py` from model_training/
Outputs: output/model.pkl
"""
import json
import joblib
import numpy as np
import pandas as pd
from pathlib import Path
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.calibration import CalibratedClassifierCV
from xgboost import XGBClassifier

from config import ALL_FEATURES, MODEL_PATH, OUTPUT_DIR
from data_loader import list_races, load_race_boats, get_race_winner
from features import build_race_snapshots


def main():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    all_rows = []

    for race in list_races():
        print(f"Processing {race}...")
        boats = load_race_boats(race)
        winner = get_race_winner(boats)
        print(f"  Winner: {winner}")
        snap_df = build_race_snapshots(boats, winner)
        snap_df["race"] = race
        all_rows.append(snap_df)

    df = pd.concat(all_rows, ignore_index=True)
    print(f"Total samples: {len(df)}")

    X = df[ALL_FEATURES].fillna(0).replace([np.inf, -np.inf], 0)
    y = df["won_race"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    scaler = StandardScaler()
    X_train_s = scaler.fit_transform(X_train)
    X_test_s = scaler.transform(X_test)

    base_model = XGBClassifier(
        n_estimators=200,
        max_depth=6,
        learning_rate=0.05,
        subsample=0.8,
        colsample_bytree=0.8,
        random_state=42,
        eval_metric="logloss",
    )
    base_model.fit(X_train_s, y_train, eval_set=[(X_test_s, y_test)], verbose=False)

    model = CalibratedClassifierCV(base_model, cv=3, method="sigmoid")
    model.fit(X_train_s, y_train)

    train_acc = (model.predict(X_train_s) == y_train).mean()
    test_acc = (model.predict(X_test_s) == y_test).mean()
    print(f"Train accuracy: {train_acc:.3f}, Test accuracy: {test_acc:.3f}")

    importance = dict(zip(ALL_FEATURES, base_model.feature_importances_.tolist()))
    top_features = sorted(importance.items(), key=lambda x: -x[1])[:15]

    artifact = {
        "model": model,
        "scaler": scaler,
        "features": ALL_FEATURES,
        "feature_importance": importance,
        "top_features": top_features,
        "metadata": {
            "n_samples": len(df),
            "n_races": len(list_races()),
            "train_accuracy": float(train_acc),
            "test_accuracy": float(test_acc),
        },
    }

    joblib.dump(artifact, MODEL_PATH)
    print(f"Model saved to {MODEL_PATH}")

    with open(OUTPUT_DIR / "training_report.json", "w") as f:
        json.dump({
            "metadata": artifact["metadata"],
            "top_features": top_features,
        }, f, indent=2)


if __name__ == "__main__":
    main()
