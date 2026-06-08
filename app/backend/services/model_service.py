"""ML model loading, prediction, and explainability."""
import joblib
import numpy as np
import pandas as pd
from pathlib import Path
from config import MODEL_PATH
from services.features import ALL_FEATURES, FEATURE_LABELS, build_feature_matrix
from services.data_service import load_race_boats, get_race_timestamps

_artifact = None


def load_model():
    global _artifact
    if _artifact is None:
        if not MODEL_PATH.exists():
            raise FileNotFoundError(f"Model not found at {MODEL_PATH}. Run model_training/train.py first.")
        _artifact = joblib.load(MODEL_PATH)
    return _artifact


def predict_race(race_label: str, timestamp_idx: int = -1) -> dict:
    artifact = load_model()
    model = artifact["model"]
    scaler = artifact["scaler"]

    boats = load_race_boats(race_label)
    timestamps = get_race_timestamps(boats)
    idx = timestamp_idx if timestamp_idx >= 0 else len(timestamps) + timestamp_idx
    idx = max(0, min(idx, len(timestamps) - 1))
    ts = timestamps[idx]

    snap, X = build_feature_matrix(boats, ts)
    if X.empty:
        return {"probabilities": [], "timestamp": ts.isoformat()}

    X_scaled = scaler.transform(X)
    probs = model.predict_proba(X_scaled)[:, 1]

    total = probs.sum()
    if total > 0:
        probs = probs / total

    results = []
    for i, (_, row) in enumerate(snap.iterrows()):
        results.append({
            "team": row["TEAM"],
            "win_probability": round(float(probs[i]), 4),
            "rank": int(row.get("TRK_RACE_RANK_unk", 0)),
            "dirty_air_score": round(float(row.get("dirty_air_score", 0)), 4),
            "dirty_air_source": None if pd.isna(row.get("dirty_air_source")) else row.get("dirty_air_source"),
        })

    results.sort(key=lambda x: -x["win_probability"])
    return {
        "race": race_label,
        "timestamp": ts.isoformat(),
        "timestamp_idx": idx,
        "probabilities": results,
    }


def explain_team(race_label: str, team: str, timestamp_idx: int = -1) -> dict:
    artifact = load_model()
    model = artifact["model"]
    scaler = artifact["scaler"]
    importance = artifact.get("feature_importance", {})

    boats = load_race_boats(race_label)
    timestamps = get_race_timestamps(boats)
    idx = timestamp_idx if timestamp_idx >= 0 else len(timestamps) + timestamp_idx
    idx = max(0, min(idx, len(timestamps) - 1))
    ts = timestamps[idx]

    snap, X = build_feature_matrix(boats, ts)
    team_row = snap[snap["TEAM"] == team]
    if team_row.empty:
        return {"error": f"Team {team} not found"}

    row = team_row.iloc[0]
    team_idx = team_row.index[0]
    
    # Get normalized probabilities for all boats (to match predict_race)
    X_scaled = scaler.transform(X)
    all_probs = model.predict_proba(X_scaled)[:, 1]
    
    total = all_probs.sum()
    if total > 0:
        all_probs = all_probs / total
    
    # Get the normalized probability for this team
    prob = float(all_probs[team_idx])

    contributions = []
    for feat in ALL_FEATURES:
        val = float(row.get(feat, 0))
        imp = importance.get(feat, 0)
        contrib = val * imp
        contributions.append({
            "feature": feat,
            "label": FEATURE_LABELS.get(feat, feat),
            "value": round(val, 3),
            "importance": round(imp, 5),
            "contribution": round(contrib, 5),
        })

    contributions.sort(key=lambda x: abs(x["contribution"]), reverse=True)

    bullets = _generate_explanation_bullets(row, contributions, team)
    positives = [b for b in bullets if b["type"] == "positive"]
    negatives = [b for b in bullets if b["type"] == "negative"]

    return {
        "team": team,
        "race": race_label,
        "timestamp": ts.isoformat(),
        "win_probability": round(prob, 4),
        "contributions": contributions[:12],
        "explanation": {
            "summary": f"Why is {team} at {round(prob * 100)}%?",
            "negatives": [b["text"] for b in negatives[:5]],
            "positives": [b["text"] for b in positives[:5]],
        },
        "dirty_air": {
            "score": round(float(row.get("dirty_air_score", 0)), 3),
            "source": None if pd.isna(row.get("dirty_air_source")) else row.get("dirty_air_source"),
            "nearest_distance_m": round(float(row.get("nearest_upwind_boat_distance", 0)), 1),
        },
    }


def _generate_explanation_bullets(row, contributions, team):
    bullets = []

    dtl = float(row.get("PC_DTL_m", 0))
    if dtl > 50:
        bullets.append({"type": "negative", "text": f"{int(dtl)}m behind leader"})
    elif dtl < 20 and dtl >= 0:
        bullets.append({"type": "positive", "text": "close to race leader"})

    vmg = float(row.get("VMG_km_h_1", 0))
    if vmg < 15:
        bullets.append({"type": "negative", "text": "low VMG"})
    elif vmg > 25:
        bullets.append({"type": "positive", "text": "strong VMG"})

    dirty = float(row.get("dirty_air_score", 0))
    source = row.get("dirty_air_source")
    if dirty > 0.3:
        src = f" ({source})" if source else ""
        bullets.append({"type": "negative", "text": f"high dirty air exposure{src}"})
    elif dirty < 0.1:
        bullets.append({"type": "positive", "text": "clean air — no dirty air penalty"})

    dto = float(row.get("PC_DTO_m", 0))
    if dto > 200:
        bullets.append({"type": "negative", "text": "poor approach to next mark"})
    elif dto < 100:
        bullets.append({"type": "positive", "text": "good mark approach"})

    wind_align = float(row.get("wind_alignment", 0))
    if wind_align > 0.5:
        bullets.append({"type": "positive", "text": "strong wind pocket"})
    elif wind_align < -0.3:
        bullets.append({"type": "negative", "text": "unfavorable wind angle"})

    rh_var = float(row.get("ride_height_variance", 0))
    if rh_var < 500:
        bullets.append({"type": "positive", "text": "stable foiling"})
    elif rh_var > 5000:
        bullets.append({"type": "negative", "text": "unstable ride height"})

    rank = int(row.get("TRK_RACE_RANK_unk", 0))
    if rank == 1:
        bullets.append({"type": "positive", "text": "currently leading the race"})

    return bullets
