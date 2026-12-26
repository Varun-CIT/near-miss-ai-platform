# NearMiss AI FastAPI Backend

This backend provides the API contract used by the existing Next.js frontend. It includes a clearly labelled demonstration dataset and an optional real OpenCV/Ultralytics video pipeline.

## Requirements

- Windows with Python 3.11 or newer
- Node.js/pnpm for the existing frontend

## Install

```powershell
cd C:\Users\varun\Downloads\near-miss-ai-platform-build
py -m venv .venv
.venv\Scripts\Activate.ps1
py -m pip install -r backend\requirements.txt
copy backend\.env.example backend\.env
```

## Run

```powershell
cd backend
set PYTHONPATH=.
py -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

API documentation: `http://127.0.0.1:8000/docs`

## Connect the frontend

Create or update `.env.local` in the repository root:

```text
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000
```

Then run:

```powershell
pnpm install
pnpm dev
```

The frontend remains unchanged. If `NEXT_PUBLIC_API_BASE_URL` is unset, the frontend uses its built-in demonstration routes.

## API endpoints

- `GET /api/dashboard/overview`
- `GET /api/events`
- `GET /api/events/{eventId}`
- `GET /api/analytics/risk`
- `GET /api/hotspots`
- `GET /api/system/health`
- `POST /api/videos/upload` — JSON metadata or multipart `file`
- `GET /api/videos/{videoId}/status`
- `GET /api/videos/{videoId}/results`

## Video processing

The multipart upload endpoint writes to `backend/uploads/` and processes with OpenCV and Ultralytics. Sampling is configurable with `FRAMES_PER_SECOND`. Set `YOLO_MODEL` to a local or downloadable Ultralytics weights file.

Example multipart upload:

```powershell
curl.exe -F "file=@C:\path\to\video.mp4" http://127.0.0.1:8000/api/videos/upload
```

JSON uploads from the existing frontend are demonstration jobs and explicitly return `dataMode: "sample"`. They do not fabricate actual detections.

## Configuration

Copy `.env.example` to `.env` and configure model weights, frame sampling, upload limit, risk thresholds, calibration, CORS, and SQLite database URL.

If `CAMERA_PIXELS_PER_METER` is unset, TTC and separation remain pixel-relative/relative-risk values rather than fabricated real-world metres.

## Tests

```powershell
cd backend
py -m pytest tests
```
