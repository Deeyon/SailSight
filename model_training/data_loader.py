"""Load SailGP Bermuda dataset."""
from pathlib import Path
import pandas as pd
from config import DATA_DIR


def list_races() -> list[str]:
    boats_dir = DATA_DIR / "boats"
    return sorted([d.name for d in boats_dir.iterdir() if d.is_dir()])


def load_race_boats(race_label: str) -> dict[str, pd.DataFrame]:
    race_dir = DATA_DIR / "boats" / race_label
    boats = {}
    for csv_path in sorted(race_dir.glob("*.csv")):
        team = csv_path.stem
        df = pd.read_csv(csv_path, parse_dates=["DATETIME"], index_col="DATETIME")
        df.index = pd.to_datetime(df.index, utc=True, format="mixed")
        boats[team] = df
    return boats


def load_marks(race_label: str) -> pd.DataFrame:
    path = DATA_DIR / "marks" / race_label / "marks.csv"
    return pd.read_csv(path, parse_dates=["DATETIME"])


def load_race_metadata() -> pd.DataFrame:
    return pd.read_csv(DATA_DIR / "race_metadata.csv")


def get_race_winner(race_dfs: dict[str, pd.DataFrame]) -> str:
    """Determine winner from final rank at race end."""
    best_team, best_rank = None, 999
    for team, df in race_dfs.items():
        racing = df[df["TRK_BOAT_RACE_STATUS_unk"] == 2]
        if racing.empty:
            racing = df
        last = racing.iloc[-1]
        rank = int(last.get("TRK_RACE_RANK_unk", 99))
        if rank < best_rank:
            best_rank = rank
            best_team = team
    return best_team or list(race_dfs.keys())[0]


def load_course_xml(race_label: str) -> dict:
    """Parse course marks from latest XML in race folder."""
    import xml.etree.ElementTree as ET

    xml_dir = DATA_DIR / "xmls" / race_label
    xml_files = sorted(xml_dir.glob("*.xml"))
    if not xml_files:
        return {"marks": [], "sequence": [], "boundary": []}

    tree = ET.parse(xml_files[-1])
    root = tree.getroot()

    marks = []
    for cm in root.findall(".//CompoundMark"):
        name = cm.get("Name", "")
        for m in cm.findall("Mark"):
            marks.append({
                "compound": name,
                "name": m.get("Name", ""),
                "lat": float(m.get("TargetLat", 0)),
                "lng": float(m.get("TargetLng", 0)),
            })

    sequence = []
    for corner in root.findall(".//CompoundMarkSequence/Corner"):
        cm_id = corner.get("CompoundMarkID")
        for cm in root.findall(".//CompoundMark"):
            if cm.get("CompoundMarkID") == cm_id:
                sequence.append(cm.get("Name", ""))
                break

    boundary = []
    for limit in root.findall(".//CourseLimit[@name='Boundary']/Limit"):
        boundary.append({
            "lat": float(limit.get("Lat", 0)),
            "lng": float(limit.get("Lon", 0)),
        })

    return {"marks": marks, "sequence": sequence, "boundary": boundary}
