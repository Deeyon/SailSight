"""Feature engineering for inference."""
import numpy as np
import pandas as pd
from services.dirty_air import compute_dirty_air_for_snapshot

ALL_FEATURES = [
    "TRK_RACE_RANK_unk", "PC_DTL_m", "PC_DTB_m", "DISTANCE_RACE_m",
    "TIME_RACE_s", "TRK_LEG_NUM_unk", "PC_DTO_m",
    "BOAT_SPEED_km_h_1", "GPS_SOG_km_h_1", "VMG_km_h_1",
    "TWS_SGP_km_h_1", "TWA_SGP_deg", "TWD_SGP_deg",
    "AWS_SGP_km_h_1", "AWA_SGP_deg", "wind_alignment",
    "LENGTH_RH_P_mm", "LENGTH_RH_S_mm", "LENGTH_RH_BOW_mm",
    "average_ride_height", "ride_height_variance",
    "HEEL_deg", "PITCH_deg", "RATE_YAW_deg_s_1",
    "RATE_ROLL_deg_s_1", "RATE_PITCH_deg_s_1",
    "nearest_upwind_boat_distance", "nearest_upwind_boat_relative_angle",
    "dirty_air_score",
]

FEATURE_LABELS = {
    "TRK_RACE_RANK_unk": "Race position",
    "PC_DTL_m": "Distance to leader",
    "PC_DTB_m": "Distance to boat ahead",
    "DISTANCE_RACE_m": "Race distance sailed",
    "TIME_RACE_s": "Race elapsed time",
    "TRK_LEG_NUM_unk": "Current leg",
    "PC_DTO_m": "Distance to next mark",
    "BOAT_SPEED_km_h_1": "Boat speed",
    "GPS_SOG_km_h_1": "Speed over ground",
    "VMG_km_h_1": "Velocity made good",
    "TWS_SGP_km_h_1": "True wind speed",
    "TWA_SGP_deg": "True wind angle",
    "TWD_SGP_deg": "True wind direction",
    "AWS_SGP_km_h_1": "Apparent wind speed",
    "AWA_SGP_deg": "Apparent wind angle",
    "wind_alignment": "Wind alignment",
    "average_ride_height": "Average ride height",
    "ride_height_variance": "Ride height stability",
    "HEEL_deg": "Heel angle",
    "PITCH_deg": "Pitch angle",
    "RATE_YAW_deg_s_1": "Yaw rate",
    "RATE_ROLL_deg_s_1": "Roll rate",
    "RATE_PITCH_deg_s_1": "Pitch rate",
    "nearest_upwind_boat_distance": "Nearest upwind boat distance",
    "nearest_upwind_boat_relative_angle": "Upwind boat relative angle",
    "dirty_air_score": "Dirty air exposure",
}


def wind_alignment(twa_deg, twd_deg, heading_deg):
    wind_to = (twd_deg + 180) % 360
    h_diff = abs(heading_deg - wind_to) % 360
    h_diff = h_diff if h_diff <= 180 else 360 - h_diff
    twa_factor = 1.0 - abs(twa_deg - 90) / 90.0
    return float(np.clip(twa_factor * (1.0 - h_diff / 180.0), -1, 1))


def add_derived_features(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    rh_cols = ["LENGTH_RH_P_mm", "LENGTH_RH_S_mm", "LENGTH_RH_BOW_mm"]
    for c in rh_cols:
        if c not in df.columns:
            df[c] = 0.0
    df["average_ride_height"] = df[rh_cols].mean(axis=1)
    df["ride_height_variance"] = df[rh_cols].var(axis=1).fillna(0)
    df["wind_alignment"] = df.apply(
        lambda r: wind_alignment(r.get("TWA_SGP_deg", 90), r.get("TWD_SGP_deg", 0), r.get("HEADING_deg", 0)),
        axis=1,
    )
    base_features = [f for f in ALL_FEATURES if f not in (
        "nearest_upwind_boat_distance", "nearest_upwind_boat_relative_angle", "dirty_air_score"
    )]
    for col in base_features:
        if col not in df.columns:
            df[col] = 0.0
    return df


def build_feature_matrix(race_dfs: dict, timestamp) -> tuple[pd.DataFrame, pd.DataFrame]:
    snap_parts = []
    ts = pd.to_datetime(timestamp, utc=True)
    for team, df in race_dfs.items():
        idx = df.index[df.index == ts]
        if len(idx) == 0:
            continue
        row = df.loc[idx[0]].copy()
        row["TEAM"] = team
        snap_parts.append(row)

    if not snap_parts:
        return pd.DataFrame(), pd.DataFrame()

    snap = pd.DataFrame(snap_parts)
    snap = add_derived_features(snap)
    dirty = compute_dirty_air_for_snapshot(snap)
    snap = snap.drop(columns=[c for c in dirty.columns if c != "TEAM" and c in snap.columns], errors="ignore")
    snap = snap.merge(dirty, on="TEAM", how="left")
    for col in ALL_FEATURES:
        if col not in snap.columns:
            snap[col] = 0.0

    X = snap[ALL_FEATURES].fillna(0).replace([np.inf, -np.inf], 0)
    return snap, X
