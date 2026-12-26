# NearMiss AI

### AI-Powered Predictive Road Safety Intelligence System
**Tagline:** Predict Risk. Prevent Accidents. Protect Lives.

**Road Safety Hackathon 2027 – IIT Madras**

---

## 1. Theme and Problem

**Selected Theme:** Protecting Two-Wheeler Riders and Pedestrians.

Two-wheeler riders and pedestrians represent a significant proportion of road fatalities in India. Conventional road safety monitoring primarily focuses on recorded accidents, leaving potentially dangerous near-miss interactions largely undocumented.

NearMiss AI addresses this gap by analysing traffic footage to identify potentially hazardous interactions between vehicles and vulnerable road users before they result in collisions.

## 2. Solution Overview

NearMiss AI is an AI-powered road safety intelligence platform that transforms traffic surveillance footage into actionable safety insights.

The platform provides:

- AI-based vehicle and pedestrian detection.
- Multi-object tracking.
- Near-miss event identification.
- TTC-based collision-risk assessment.
- PET-based analysis where applicable.
- Risk classification.
- Geospatial hotspot visualization.
- Road safety analytics and reporting.

**Target Users:**

- Traffic police departments.
- Highway authorities.
- Municipal corporations.
- Road safety researchers.

The dashboard and JSON metadata upload workflow include clearly labelled demonstration data. Actual video inference is started by uploading a supported video file as multipart form data to the FastAPI backend.

## 3. How It Works

The system follows this workflow:

```text
Traffic Surveillance Video
          |
          v
   Video Processing
       (OpenCV)
          |
          v
   Object Detection
        (YOLO)
          |
          v
   Object Tracking
 (Ultralytics tracking)
          |
          v
  Trajectory Analysis
          |
          v
    TTC / PET Analysis
          |
          v
  Near-Miss Identification
          |
          v
   Risk Classification
          |
          v
 Geospatial Intelligence
          |
          v
  Interactive Dashboard
```

### Technology Stack

| Component | Technology |
| --- | --- |
| Frontend | Next.js, React |
| Styling | Tailwind CSS |
| Backend | Python, FastAPI |
| Object Detection | Ultralytics YOLO |
| Object Tracking | Ultralytics tracking (ByteTrack integration) |
| Video Processing | OpenCV |
| Risk Assessment | TTC; PET where available |
| Database | SQLite schema for the MVP |
| Geospatial Mapping | Leaflet |

## 4. Setup and Run

### Prerequisites

- Python 3.11+
- Node.js
- Git
- pnpm (the package manager used by this repository)

### Backend Setup

From the project root in PowerShell:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
py -m pip install -r backend\requirements.txt
Set-Location backend
$env:PYTHONPATH = "."
py -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Backend API documentation:

`http://127.0.0.1:8000/docs`

The default model is `yolov8n.pt`. Ultralytics may need to download the model weights on first inference. Set `YOLO_MODEL` to use another model. See [backend/.env.example](./backend/.env.example) for supported backend settings.

### Frontend Setup

Open another PowerShell terminal at the project root:

```powershell
pnpm install
```

Create `.env.local` in the project root with:

```text
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000
```

Start the frontend:

```powershell
pnpm dev
```

Open:

`http://localhost:3000`

The frontend uses its bundled demonstration routes when `NEXT_PUBLIC_API_BASE_URL` is unset.

## 5. Data and Components

### Software Components

- Ultralytics YOLO pretrained model weights for object detection.
- OpenCV for video decoding, sampling, and annotated output.
- Ultralytics tracking integration for object tracking.
- TTC-based risk assessment; PET is not currently calculated by the actual video inference pipeline.
- FastAPI for backend services.
- Next.js for the frontend interface.
- SQLite schema initialization for the MVP.

### Input Data

The actual video endpoint accepts multipart uploads with a `file` field. Current supported filename extensions are `.mp4`, `.avi`, `.mov`, `.mkv`, and `.webm`; the default upload limit is 500 MB. These values can be configured in the backend environment. A browser-generated JSON metadata upload is a demonstration workflow and does not upload or analyse the video bytes.

### Data Sources and Licenses

- No external traffic video dataset or sample footage is bundled. The dashboard demonstration events are generated within the project.
- The default detection weights (`yolov8n.pt`) are not committed to this repository. Review the [Ultralytics licensing information](https://www.ultralytics.com/license) and model documentation before using pretrained weights, particularly for commercial or deployed use.
- Python and JavaScript dependency names and versions are listed in [backend/requirements.txt](./backend/requirements.txt), [package.json](./package.json), and [pnpm-lock.yaml](./pnpm-lock.yaml). Review each dependency's license before redistribution or deployment.
- The project uses open-source software including FastAPI, OpenCV, SQLite, Next.js, React, Tailwind CSS, and Leaflet. No third-party footage is included.

## 6. Results and Limitations

The system aims to identify potentially dangerous interactions between road users using computer vision and surrogate safety measures.

Evaluation should cover:

- Object detection performance.
- Tracking consistency.
- Near-miss identification performance.
- TTC estimation.
- Processing time.
- Performance under different lighting and traffic conditions.

No validated evaluation metrics are claimed in this repository yet. Actual evaluation metrics and test results should be added after testing the implemented system.

### Known Limitations

- Camera calibration is necessary for reliable real-world speed and distance estimation. Without calibration, distances are pixel-based and risk indicators are relative; they should not be interpreted as measured metres or speeds.
- Occlusion can affect object tracking.
- Nighttime and adverse weather conditions may reduce detection performance.
- TTC estimates depend on the accuracy and continuity of object trajectories and are a proof-of-concept estimate, not a certified safety measurement.
- PET is not currently calculated by the actual video inference pipeline.
- Actual uploaded video jobs and results are held in process memory; they are not yet persisted across backend restarts, despite the SQLite schema being initialized.
- Not every detected near-miss necessarily results in an accident.
- Geospatial coordinates in the preloaded demonstration dataset are sample monitoring locations. A video does not independently verify the geographic location of an incident.

## 7. Demo and Pitch Links

**Project Demonstration Video:**
[Add an evaluator-accessible demo video link]

**Project Pitch Deck:**
[Add an evaluator-accessible pitch deck link]

**Project Repository:**
[NearMiss AI on GitHub](https://github.com/Varun-CIT/near-miss-ai-platform)

Ensure demo and pitch links are accessible to evaluators.

## 8. Team

**Project:** NearMiss AI

| Team Member | Responsibility |
| --- | --- |
| Varun B | Sole team member — project development, backend, frontend integration, and demonstration |

### Acknowledgements

We acknowledge the developers and maintainers of the open-source libraries, pretrained models, and tools used in this project. See the [Data Sources and Licenses](#data-sources-and-licenses) section and dependency manifests for details.

---

**NearMiss AI – Predict Risk. Prevent Accidents. Protect Lives.**
