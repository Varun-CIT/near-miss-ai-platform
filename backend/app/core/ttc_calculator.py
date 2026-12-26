def calculate_ttc(position, velocity, other_position, other_velocity) -> float | None:
    rx = position[0] - other_position[0]
    ry = position[1] - other_position[1]
    rvx = velocity[0] - other_velocity[0]
    rvy = velocity[1] - other_velocity[1]
    closing = rx * rvx + ry * rvy
    if closing >= 0:
        return None
    distance_sq = rx * rx + ry * ry
    return max(0.0, -distance_sq / closing)
