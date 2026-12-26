from typing import Literal
from pydantic import BaseModel

RiskLevel = Literal["low", "medium", "high"]
RoadUserType = Literal["pedestrian", "two_wheeler", "car", "heavy_vehicle"]

class AnalysisConfig(BaseModel):
    vehicleDetection: bool = True
    pedestrianDetection: bool = True
    nearMissDetection: bool = True
    vehicleTracking: bool = True
    ttcRiskAssessment: bool = True
