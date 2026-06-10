"""Race data loading and state management."""
from functools import lru_cache
import xml.etree.ElementTree as ET
from pathlib import Path
import pandas as pd
from config import DATA_DIR


@lru_cache(maxsize=None)
def list_races() -> list[str]:
    boats_dir = DATA_DIR / "boats"
    return sorted([d.name for d in boats_dir.iterdir() if d.is_dir()])


@lru_cache(maxsize=None)
def load_race_boats(race_label: str) -> dict[str, pd.DataFrame]:
    race_dir = DATA_DIR / "boats" / race_label
    boats = {}
    for csv_path in sorted(race_dir.glob("*.csv")):
        team = csv_path.stem
        df = pd.read_csv(csv_path, parse_dates=["DATETIME"], index_col="DATETIME")
        df.index = pd.to_datetime(df.index, utc=True, format="mixed")
        boats[team] = df
    return boats


@lru_cache(maxsize=None)
def load_marks(race_label: str) -> pd.DataFrame:
    path = DATA_DIR / "marks" / race_label / "marks.csv"
    return pd.read_csv(path, parse_dates=["DATETIME"])


@lru_cache(maxsize=None)
def load_race_metadata() -> pd.DataFrame:
    return pd.read_csv(DATA_DIR / "race_metadata.csv")


@lru_cache(maxsize=None)
def load_course(race_label: str) -> dict:
    xml_dir = DATA_DIR / "xmls" / race_label
    xml_files = sorted(xml_dir.glob("*.xml"))
    if not xml_files:
        return {"marks": [], "sequence": [], "boundary": []}

    tree = ET.parse(xml_files[-1])
    root = tree.getroot()

    marks = []
    for cm in root.findall(".//CompoundMark"):
        compound = cm.get("Name", "")
        for m in cm.findall("Mark"):
            marks.append({
                "compound": compound,
                "name": m.get("Name", ""),
                "lat": float(m.get("TargetLat", 0)),
                "lng": float(m.get("TargetLng", 0)),
            })

    seen = set()
    sequence = []
    for corner in root.findall(".//CompoundMarkSequence/Corner"):
        cm_id = corner.get("CompoundMarkID")
        for cm in root.findall(".//CompoundMark"):
            if cm.get("CompoundMarkID") == cm_id:
                name = cm.get("Name", "")
                if name not in seen:
                    sequence.append(name)
                    seen.add(name)
                break

    boundary = []
    for limit in root.findall(".//CourseLimit[@name='Boundary']/Limit"):
        boundary.append({
            "lat": float(limit.get("Lat", 0)),
            "lng": float(limit.get("Lon", 0)),
        })

    return {"marks": marks, "sequence": sequence, "boundary": boundary}


@lru_cache(maxsize=None)
def load_race_timestamps(race_label: str) -> list[pd.Timestamp]:
    boats = load_race_boats(race_label)
    return get_race_timestamps(boats)


def get_race_timestamps(race_dfs: dict) -> list:
    ts = set()
    for df in race_dfs.values():
        ts.update(df.index.tolist())
    return sorted(ts)


def get_race_state(race_label: str, timestamp_idx: int = -1) -> dict:
    boats = load_race_boats(race_label)
    timestamps = load_race_timestamps(race_label)
    if not timestamps:
        return {"error": "No data"}

    idx = timestamp_idx if timestamp_idx >= 0 else len(timestamps) + timestamp_idx
    idx = max(0, min(idx, len(timestamps) - 1))
    ts = timestamps[idx]

    metadata = load_race_metadata()
    race_meta = metadata[metadata["race_label"] == race_label]
    meta_row = race_meta.iloc[0].to_dict() if not race_meta.empty else {}

    course = load_course(race_label)
    boat_states = []

    ts_norm = pd.to_datetime(ts, utc=True)
    for team, df in boats.items():
        if ts_norm not in df.index:
            continue
        row = df.loc[ts_norm]
        trail = df.loc[:ts_norm].tail(60)
        boat_states.append({
            "team": team,
            "lat": float(row["LATITUDE_GPS_unk"]),
            "lng": float(row["LONGITUDE_GPS_unk"]),
            "heading": float(row.get("HEADING_deg", 0)),
            "speed": float(row.get("GPS_SOG_km_h_1", 0)),
            "rank": int(row.get("TRK_RACE_RANK_unk", 0)),
            "vmg": float(row.get("VMG_km_h_1", 0)),
            "twd": float(row.get("TWD_SGP_deg", 0)),
            "tws": float(row.get("TWS_SGP_km_h_1", 0)),
            "trail": [
                {"lat": float(r["LATITUDE_GPS_unk"]), "lng": float(r["LONGITUDE_GPS_unk"])}
                for _, r in trail.iterrows()
            ],
        })

    avg_twd = sum(b["twd"] for b in boat_states) / max(len(boat_states), 1)

    return {
        "race": race_label,
        "timestamp": ts.isoformat(),
        "timestamp_idx": idx,
        "total_timestamps": len(timestamps),
        "metadata": {
            "teams": meta_row.get("teams", ""),
            "avg_tws": meta_row.get("avg_tws_km_h", 0),
            "avg_twd": meta_row.get("avg_twd_deg", avg_twd),
            "race_start": str(meta_row.get("race_start_utc", "")),
        },
        "course": course,
        "boats": boat_states,
        "wind": {"direction": avg_twd, "speed": meta_row.get("avg_tws_km_h", 0)},
        "available_races": list_races(),
    }
