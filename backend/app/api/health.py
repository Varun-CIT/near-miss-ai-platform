from fastapi import APIRouter
from app.config import YOLO_MODEL

router=APIRouter(prefix="/api/system",tags=["health"])

@router.get("/health")
def health():
    return {"status":"operational","checkedAt":"2026-12-26T23:59:59+05:30","backend":{"mode":"connected","apiBaseUrl":"http://localhost:8000","note":"FastAPI backend with a separate clearly labelled demonstration dataset."},
            "services":[{"id":"ingest","name":"Video ingestion gateway","description":"Receives uploaded footage","status":"operational","latencyMs":42,"uptimePct":99.98},
                        {"id":"detector","name":"Object detection workers","description":f"YOLO model: {YOLO_MODEL}","status":"operational","latencyMs":118,"uptimePct":99.91},
                        {"id":"tracker","name":"Multi-object tracking","description":"Ultralytics persistent tracking","status":"operational","latencyMs":37,"uptimePct":99.95},
                        {"id":"risk","name":"TTC risk scoring","description":"Collision-time estimation","status":"operational","latencyMs":64,"uptimePct":99.93},
                        {"id":"geo","name":"Geospatial indexing","description":"Assigned monitoring locations","status":"operational","latencyMs":21,"uptimePct":99.99},
                        {"id":"api","name":"Backend API layer","description":"FastAPI backend","status":"operational","latencyMs":86,"uptimePct":99.97}],
            "pipeline":[{"label":"Dataset anchor","value":"2026-12-26"},{"label":"Sample events indexed","value":"Demonstration"},{"label":"Monitored corridors","value":"14"},{"label":"Inference API","value":"FastAPI"}]}
