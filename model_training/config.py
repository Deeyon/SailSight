from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data" / "Bermuda"
OUTPUT_DIR = Path(__file__).resolve().parent / "output"
MODEL_PATH = OUTPUT_DIR / "model.pkl"

TIER1_FEATURES = [
    "TRK_RACE_RANK_unk", "PC_DTL_m", "PC_DTB_m", "DISTANCE_RACE_m",
    "TIME_RACE_s", "TRK_LEG_NUM_unk", "PC_DTO_m",
    "BOAT_SPEED_km_h_1", "GPS_SOG_km_h_1", "VMG_km_h_1",
]
TIER2_FEATURES = [
    "TWS_SGP_km_h_1", "TWA_SGP_deg", "TWD_SGP_deg",
    "AWS_SGP_km_h_1", "AWA_SGP_deg", "wind_alignment",
]
TIER3_FEATURES = [
    "LENGTH_RH_P_mm", "LENGTH_RH_S_mm", "LENGTH_RH_BOW_mm",
    "average_ride_height", "ride_height_variance",
]
TIER4_FEATURES = [
    "HEEL_deg", "PITCH_deg", "RATE_YAW_deg_s_1",
    "RATE_ROLL_deg_s_1", "RATE_PITCH_deg_s_1",
]
DIRTY_AIR_FEATURES = [
    "nearest_upwind_boat_distance", "nearest_upwind_boat_relative_angle",
    "dirty_air_score",
]
ALL_FEATURES = TIER1_FEATURES + TIER2_FEATURES + TIER3_FEATURES + TIER4_FEATURES + DIRTY_AIR_FEATURES
