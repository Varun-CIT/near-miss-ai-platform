from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_dashboard():
    response = client.get("/api/dashboard/overview", params={"region":"chennai-metro","range":"30d"})
    assert response.status_code == 200
    body = response.json()
    assert body["dataMode"] == "sample"
    assert len(body["kpis"]) == 5

def test_events_filters():
    response = client.get("/api/events", params={"region":"chennai-metro","range":"30d","risk":"high"})
    assert response.status_code == 200
    assert all(event["riskLevel"] == "high" for event in response.json()["events"][:20])

def test_event_detail():
    first = client.get("/api/events", params={"region":"chennai-metro","range":"30d"}).json()["events"][0]
    response = client.get(f"/api/events/{first['id']}")
    assert response.status_code == 200
    assert "objects" in response.json()

def test_json_upload_and_results():
    response = client.post("/api/videos/upload", json={
        "filename":"demo.mp4","sizeBytes":1024,"durationSec":95,
        "config":{"vehicleDetection":True,"pedestrianDetection":True,"nearMissDetection":True,"vehicleTracking":True,"ttcRiskAssessment":True},
    })
    assert response.status_code == 201
    video_id = response.json()["videoId"]
    status = client.get(f"/api/videos/{video_id}/status")
    assert status.status_code == 200
    results = client.get(f"/api/videos/{video_id}/results")
    assert results.status_code == 200
    assert results.json()["dataMode"] == "sample"

def test_health_analytics_hotspots():
    assert client.get("/api/system/health").status_code == 200
    assert client.get("/api/analytics/risk").status_code == 200
    assert client.get("/api/hotspots").status_code == 200
