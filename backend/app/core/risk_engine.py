from app.config import MEDIUM_RISK_THRESHOLD, HIGH_RISK_THRESHOLD

def classify_risk(ttc: float | None, min_distance_m: float | None, pixels_per_meter: float | None = None) -> tuple[str, float]:
    if ttc is None or ttc >= 99:
        return "low", 10.0
    ttc_score = max(0.0, 100.0 - ttc * 18.0)
    if pixels_per_meter:
        distance_score = max(0.0, 100.0 - (min_distance_m or 99) * 25.0)
    else:
        distance_score = max(0.0, 100.0 - (min_distance_m or 99) * 5.0)
    score = min(100.0, 0.65 * ttc_score + 0.35 * distance_score)
    level = "high" if score >= HIGH_RISK_THRESHOLD else "medium" if score >= MEDIUM_RISK_THRESHOLD else "low"
    return level, round(score, 1)

def estimate_ttc(previous: tuple[float,float], current: tuple[float,float],
                 other_previous: tuple[float,float], other_current: tuple[float,float],
                 fps: float) -> float | None:
    vx = (current[0]-previous[0])*fps
    vy = (current[1]-previous[1])*fps
    ux = (other_current[0]-other_previous[0])*fps
    uy = (other_current[1]-other_previous[1])*fps
    rx, ry = previous[0]-other_previous[0], previous[1]-other_previous[1]
    rvx, rvy = vx-ux, vy-uy
    closing = rx*rvx + ry*rvy
    if closing >= 0:
        return None
    return max(0.0, -(rx*rx+ry*ry)/closing)
