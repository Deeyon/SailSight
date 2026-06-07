"""Dirty air (disturbed airflow) feature computation."""
import math
import numpy as np
import pandas as pd

MIN_DIRTY_AIR_M = 50.0
MAX_DIRTY_AIR_M = 200.0


def _haversine_m(lat1, lon1, lat2, lon2):
    R = 6371000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


def _bearing_deg(lat1, lon1, lat2, lon2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lon2 - lon1)
    x = math.sin(dl) * math.cos(p2)
    y = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return (math.degrees(math.atan2(x, y)) + 360) % 360


def _angle_diff(a, b):
    d = abs(a - b) % 360
    return d if d <= 180 else 360 - d


def _is_upwind_of(leader_lat, leader_lon, trailer_lat, trailer_lon, twd_deg):
    """Leader is upwind if wind blows FROM twd toward trailer through leader."""
    wind_to = (twd_deg + 180) % 360
    bearing_l_to_t = _bearing_deg(leader_lat, leader_lon, trailer_lat, trailer_lon)
    return _angle_diff(bearing_l_to_t, wind_to) < 45


def compute_dirty_air_for_snapshot(boats: pd.DataFrame) -> pd.DataFrame:
    """
    Compute dirty air features for all boats at one timestamp.
    boats must have: TEAM, LATITUDE_GPS_unk, LONGITUDE_GPS_unk, TWD_SGP_deg
    """
    results = []
    teams = boats["TEAM"].tolist()
    lats = boats["LATITUDE_GPS_unk"].values
    lons = boats["LONGITUDE_GPS_unk"].values
    twds = boats["TWD_SGP_deg"].values

    for i, team in enumerate(teams):
        nearest_dist = 9999.0
        nearest_angle = 0.0
        dirty_score = 0.0
        twd = twds[i]

        for j, other in enumerate(teams):
            if i == j:
                continue
            dist = _haversine_m(lats[i], lons[i], lats[j], lons[j])
            if not (MIN_DIRTY_AIR_M <= dist <= MAX_DIRTY_AIR_M):
                continue
            if not _is_upwind_of(lats[j], lons[j], lats[i], lons[i], twd):
                continue

            rel_bearing = _bearing_deg(lats[j], lons[j], lats[i], lons[i])
            wind_to = (twd + 180) % 360
            rel_angle = _angle_diff(rel_bearing, wind_to)

            dist_weight = 1.0 - (dist - MIN_DIRTY_AIR_M) / (MAX_DIRTY_AIR_M - MIN_DIRTY_AIR_M)
            align_weight = max(0.0, math.cos(math.radians(rel_angle)))
            contribution = dist_weight * align_weight
            dirty_score += contribution

            if dist < nearest_dist:
                nearest_dist = dist
                nearest_angle = rel_angle

        results.append({
            "TEAM": team,
            "nearest_upwind_boat_distance": nearest_dist if nearest_dist < 9999 else 500.0,
            "nearest_upwind_boat_relative_angle": nearest_angle,
            "dirty_air_score": dirty_score,
        })

    return pd.DataFrame(results)
