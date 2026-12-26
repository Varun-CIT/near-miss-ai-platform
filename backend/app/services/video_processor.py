import os
import uuid
import cv2
import numpy as np
from datetime import datetime
from app.config import FRAMES_PER_SECOND, CAMERA_PIXELS_PER_METER, PROCESSED_DIR
from app.services.detection_service import DetectionService
from app.core.ttc_calculator import calculate_ttc
from app.core.risk_engine import classify_risk

def road_user_type(label):
    if label == "person":
        return "pedestrian"
    if label in ("bicycle","motorcycle"):
        return "two_wheeler"
    if label in ("car",):
        return "car"
    return "heavy_vehicle"

class VideoProcessor:
    def __init__(self, model_name):
        self.detector = DetectionService(model_name)

    def process(self, video_id, path, job, duration_hint=None):
        cap = cv2.VideoCapture(path)
        if not cap.isOpened():
            raise RuntimeError("The uploaded file could not be opened as a video")
        fps = cap.get(cv2.CAP_PROP_FPS) or 30
        frames_total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
        sample_every = max(1, round(fps / FRAMES_PER_SECOND))
        frame_index = 0
        sampled = 0
        trajectories = {}
        incidents = []
        object_counts = {}
        output_path = PROCESSED_DIR / f"{video_id}_annotated.mp4"
        writer = None
        try:
            while True:
                ok, frame = cap.read()
                if not ok:
                    break
                if frame_index % sample_every == 0:
                    job["stage"] = "detecting"
                    detections = self.detector.detect(frame)
                    job["stage"] = "tracking"
                    if writer is None and detections:
                        fourcc = cv2.VideoWriter_fourcc(*"mp4v")
                        writer = cv2.VideoWriter(str(output_path), fourcc, min(FRAMES_PER_SECOND, fps), (width,height))
                    for det in detections:
                        label = det["label"]
                        user_type = road_user_type(label)
                        object_counts[user_type] = object_counts.get(user_type,0)+1
                        tid = det["track_id"]
                        x1,y1,x2,y2 = det["box"]
                        cx,cy = (x1+x2)/2,(y1+y2)/2
                        track = trajectories.setdefault(tid, {"type":user_type,"points":[],"confidence":det["confidence"]})
                        track["points"].append((cx,cy,frame_index/fps))
                        cv2.rectangle(frame,(int(x1),int(y1)),(int(x2),int(y2)),(0,200,255),2)
                        cv2.putText(frame,f"{label} #{tid}",(int(x1),max(20,int(y1)-5)),cv2.FONT_HERSHEY_SIMPLEX,.5,(255,255,255),2)
                    if writer:
                        writer.write(frame)
                    sampled += 1
                    job["framesProcessed"] = sampled
                    job["framesTotal"] = max(1, frames_total//sample_every)
                    job["progress"] = min(99.0, round(sampled/max(1,frames_total//sample_every)*100,1))
                frame_index += 1
            job["stage"] = "scoring"
            ppm = float(CAMERA_PIXELS_PER_METER) if CAMERA_PIXELS_PER_METER else None
            for i,(tid_a,track_a) in enumerate(trajectories.items()):
                if len(track_a["points"])<2: continue
                for tid_b,track_b in list(trajectories.items())[i+1:]:
                    if len(track_b["points"])<2: continue
                    if tid_a == tid_b: continue
                    pa,pa_t = track_a["points"][-2][:2],track_a["points"][-2][2]
                    ca,ca_t = track_a["points"][-1][:2],track_a["points"][-1][2]
                    pb,pb_t = track_b["points"][-2][:2],track_b["points"][-2][2]
                    cb,cb_t = track_b["points"][-1][:2],track_b["points"][-1][2]
                    va=((ca[0]-pa[0])/(ca_t-pa_t or 1),(ca[1]-pa[1])/(ca_t-pa_t or 1))
                    vb=((cb[0]-pb[0])/(cb_t-pb_t or 1),(cb[1]-pb[1])/(cb_t-pb_t or 1))
                    ttc=calculate_ttc(ca,va,cb,vb)
                    if ttc is None: continue
                    pixel_distance=((ca[0]-cb[0])**2+(ca[1]-cb[1])**2)**0.5
                    min_distance=pixel_distance/ppm if ppm else pixel_distance
                    level,score=classify_risk(ttc,min_distance,ppm)
                    if level == "low": continue
                    users=(track_a["type"],track_b["type"])
                    incidents.append({
                        "id":f"{video_id[:12].upper()}-E{len(incidents)+1:02d}",
                        "timestampSec":round(ca_t,1),"label":f"{users[0].replace('_',' ').title()} × {users[1].replace('_',' ').title()}",
                        "users":users,"riskLevel":level,"riskScore":score,"ttc":round(ttc,2),
                    })
            duration = duration_hint or (frame_index/fps)
            breakdown=[
                {"type":t,"label":{"pedestrian":"Pedestrians","two_wheeler":"Two-wheelers","car":"Cars","heavy_vehicle":"Heavy vehicles"}[t],
                 "count":object_counts.get(t,0)}
                for t in ["car","two_wheeler","pedestrian","heavy_vehicle"] if object_counts.get(t,0)>0
            ]
            incident_ttc=[x["ttc"] for x in incidents if x["ttc"]<99]
            job["stage"]="complete"; job["progress"]=100.0; job["framesProcessed"]=sampled
            job["framesTotal"]=max(1,frames_total//sample_every); job["message"]="Actual analysis complete — results are ready"
            job["etaSeconds"]=0
            job["dataMode"]="actual"
            return {
                "videoId":video_id,"filename":job["filename"],"processedAt":datetime.utcnow().isoformat()+"Z",
                "durationSec":round(duration,1),"framesAnalysed":sampled,
                "totalObjects":sum(object_counts.values()),
                "nearMissIncidents":len(incidents),
                "highRiskInteractions":sum(x["riskLevel"]=="high" for x in incidents),
                "avgTtc":round(sum(incident_ttc)/len(incident_ttc),2) if incident_ttc else 0,
                "incidents":incidents,"objectBreakdown":breakdown,"dataMode":"actual",
            }
        finally:
            cap.release()
            if writer: writer.release()
