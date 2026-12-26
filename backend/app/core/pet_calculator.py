def estimate_pet(time_a: float | None, time_b: float | None) -> float | None:
    if time_a is None or time_b is None:
        return None
    return round(max(0.0, abs(time_a-time_b)), 2)
