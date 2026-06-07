"""Feature engineering for SailGP race intelligence."""
import numpy as np
import pandas as pd
from dirty_air import compute_dirty_air_for_snapshot
from config import ALL_FEATURES, TIER1_FEATURES, TIER2_FEATURES, TIER3_FEATURES, TIER4_FEATURES


def wind_alignment(twa_deg: float, twd_deg: float, heading_deg: float) -> float:
    """Alignment between wind direction and boat heading (VMG proxy)."""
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

    if "HEADING_deg" in df.columns:
        df["wind_alignment"] = df.apply(
            lambda r: wind_alignment(r.get("TWA_SGP_deg", 90), r.get("TWD_SGP_deg", 0), r.get("HEADING_deg", 0)),
            axis=1,
        )
    else:
        df["wind_alignment"] = 0.0

    for col in ALL_FEATURES:
        if col not in df.columns:
            df[col] = 0.0
    return df


def build_race_snapshots(race_dfs: dict[str, pd.DataFrame], winner: str) -> pd.DataFrame:
    """Build per-timestamp feature rows for all boats in a race."""
    all_teams = list(race_dfs.keys())
    all_ts = set()
    for df in race_dfs.values():
        all_ts.update(pd.to_datetime(df.index, utc=True))
    timestamps = sorted(all_ts)
    rows = []

  # Sample every 3s to keep training fast (full resolution at inference)
    for i, ts in enumerate(timestamps):
        if i % 3 != 0:
            continue
        snap_parts = []
        for team, df in race_dfs.items():
            idx = df.index[df.index == ts]
            if len(idx) == 0:
                continue
            row = df.loc[idx[0]].copy()
            row["TEAM"] = team
            row["DATETIME"] = ts
            snap_parts.append(row)

        if len(snap_parts) < 2:
            continue

        snap = pd.DataFrame(snap_parts)
        snap = add_derived_features(snap)

        dirty = compute_dirty_air_for_snapshot(snap)
        snap = snap.merge(dirty, on="TEAM", how="left")

        for _, r in snap.iterrows():
            feat = {f: float(r.get(f, 0) or 0) for f in ALL_FEATURES}
            feat["TEAM"] = r["TEAM"]
            feat["DATETIME"] = ts
            feat["won_race"] = 1 if r["TEAM"] == winner else 0
            feat["LATITUDE_GPS_unk"] = float(r.get("LATITUDE_GPS_unk", 0))
            feat["LONGITUDE_GPS_unk"] = float(r.get("LONGITUDE_GPS_unk", 0))
            feat["HEADING_deg"] = float(r.get("HEADING_deg", 0))
            feat["TWD_SGP_deg"] = float(r.get("TWD_SGP_deg", 0))
            rows.append(feat)

    return pd.DataFrame(rows)
