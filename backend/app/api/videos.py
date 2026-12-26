import hashlib
import os
import shutil
import time
import uuid
from datetime import datetime
from fastapi import APIRouter, UploadFile, File, Form, BackgroundTasks, HTTPException, Request
from fastapi.responses import JSONResponse
from app.config import MAX_UPLOAD_MB, UPLOAD_DIR, YOLO_MODEL
from app.services.video_processor import VideoProcessor

router=APIRouter(prefix="/api/videos",tags=["videos"])
JOBS={}
RESULTS={}
VALID_EXT={".mp4",".avi",".mov",".mkv",".webm"}

def default_config(payload=None):
    base={"vehicleDetection":True,"pedestrianDetection":True,"nearMissDetection":True,"vehicleTracking":True,"ttcRiskAssessment":True}
    if isinstance(payload,dict) and isinstance(payload.get("config"),dict):
        base.update(payload["config"])
    return base

def sample_status(video_id,filename,created,duration,config,size=0,stage="complete"):
    total=max(2400,round(duration*8))
    return {"videoId":video_id,"filename":filename,"stage":stage,"progress":100.0 if stage=="complete" else 0.0,"stageProgress":100.0 if stage=="complete" else 0.0,
            "message":"Demonstration metadata accepted — no binary video was supplied; results are labelled sample data" if stage=="complete" else "Queued",
            "framesProcessed":total if stage=="complete" else 0,"framesTotal":total,"createdAt":created,"etaSeconds":0,"config":config}

@router.post("/upload")
async def upload(request:Request, background_tasks:BackgroundTasks):
    content_type=request.headers.get("content-type","")
    if "application/json" in content_type:
        payload=await request.json()
        filename=str(payload.get("filename") or "untitled-footage.mp4")
        size=int(payload.get("sizeBytes") or 0)
        duration=max(1,min(7200,float(payload.get("durationSec") or 95)))
        config=default_config(payload)
        seed=hashlib.sha1((filename+str(time.time())).encode()).hexdigest()[:12]
        video_id=f"vid_{uuid.uuid4().hex[:8]}_{seed}"
        created=datetime.utcnow().isoformat()+"Z"
        status=sample_status(video_id,filename,created,duration,config,size)
        JOBS[video_id]=status
        rng=__import__("random").Random(video_id)
        incident_count=max(1,min(8,1+int(duration/60*.9+rng.random()*2.4)))
        incidents=[]
        for i in range(incident_count):
            roll=rng.random()
            level="high" if roll<.34 else "medium" if roll<.74 else "low"
            score=68+int(rng.random()*26) if level=="high" else 42+int(rng.random()*22) if level=="medium" else 16+int(rng.random()*22)
            ttc=round(max(.35,4.6-(score/97)*3.9+(rng.random()-.5)*.4),2)
            pair=rng.random()
            users=("pedestrian","car" if rng.random()<.7 else "two_wheeler") if pair<.3 else ("two_wheeler","car" if rng.random()<.8 else "heavy_vehicle") if pair<.68 else ("car","car" if rng.random()<.6 else "heavy_vehicle")
            incidents.append({"id":f"{video_id[4:12].upper()}-E{i+1:02d}","timestampSec":round(4+rng.random()*max(1,duration-8),1),"label":f"{users[0].replace('_',' ').title()} × {users[1].replace('_',' ').title()}","users":users,"riskLevel":level,"riskScore":score,"ttc":ttc})
        incidents.sort(key=lambda x:x["timestampSec"])
        total=round(duration*(.72+rng.random()*.5))
        weights={"car":.46,"two_wheeler":.30,"pedestrian":.16,"heavy_vehicle":.08}
        RESULTS[video_id]={"videoId":video_id,"filename":filename,"processedAt":created,"durationSec":duration,"framesAnalysed":status["framesTotal"],
                           "totalObjects":total,"nearMissIncidents":len(incidents),"highRiskInteractions":sum(i["riskLevel"]=="high" for i in incidents),
                           "avgTtc":round(sum(i["ttc"] for i in incidents)/len(incidents),2),"incidents":incidents,
                           "objectBreakdown":[{"type":k,"label":{"car":"Cars","two_wheeler":"Two-wheelers","pedestrian":"Pedestrians","heavy_vehicle":"Heavy vehicles"}[k],"count":round(total*v)} for k,v in weights.items()],
                           "dataMode":"sample"}
        return JSONResponse({"videoId":video_id,"status":status},status_code=201)

    if "multipart/form-data" not in content_type:
        raise HTTPException(400,"Expected JSON metadata or multipart/form-data video upload")
    return await multipart_upload(request,background_tasks)

async def multipart_upload(request:Request,background_tasks:BackgroundTasks):
    form=await request.form()
    upload=form.get("file")
    if not hasattr(upload,"filename"): raise HTTPException(400,"Missing multipart file field 'file'")
    filename=upload.filename or "untitled.mp4"
    ext=os.path.splitext(filename)[1].lower()
    if ext not in VALID_EXT: raise HTTPException(400,f"Unsupported video format. Allowed: {', '.join(sorted(VALID_EXT))}")
    video_id=f"vid_{uuid.uuid4().hex}"
    path=UPLOAD_DIR/f"{video_id}{ext}"
    size=0
    with open(path,"wb") as out:
        shutil.copyfileobj(upload.file,out)
        out.flush(); os.fsync(out.fileno())
        size=path.stat().st_size
    if size>MAX_UPLOAD_MB*1024*1024: path.unlink(missing_ok=True); raise HTTPException(413,f"Video exceeds {MAX_UPLOAD_MB} MB")
    config=default_config({"config":{"vehicleDetection":str(form.get("vehicleDetection","true")).lower()=="true","pedestrianDetection":str(form.get("pedestrianDetection","true")).lower()=="true","nearMissDetection":str(form.get("nearMissDetection","true")).lower()=="true","vehicleTracking":str(form.get("vehicleTracking","true")).lower()=="true","ttcRiskAssessment":str(form.get("ttcRiskAssessment","true")).lower()=="true"}})
    created=datetime.utcnow().isoformat()+"Z"
    status={"videoId":video_id,"filename":filename,"stage":"queued","progress":0.0,"stageProgress":0.0,"message":"Job accepted — waiting for an inference worker","framesProcessed":0,"framesTotal":1,"createdAt":created,"etaSeconds":None,"config":config}
    JOBS[video_id]=status
    background_tasks.add_task(process_background,video_id,str(path),status,float(form.get("durationSec") or 0))
    return JSONResponse({"videoId":video_id,"status":status},status_code=201)

def process_background(video_id,path,status,duration_hint):
    status.update(stage="uploading",progress=5,message="Reading uploaded footage",etaSeconds=None)
    try:
        processor=VideoProcessor(YOLO_MODEL)
        result=processor.process(video_id,path,status,duration_hint or None)
        RESULTS[video_id]=result
    except Exception as exc:
        status.update(stage="complete",progress=100,message=f"Processing failed: {exc}",etaSeconds=0,dataMode="failed",error=str(exc))
        RESULTS[video_id]=None

@router.get("/{video_id}/status")
def video_status(video_id:str):
    status=JOBS.get(video_id)
    if not status: raise HTTPException(404,"Video job not found")
    return status

@router.get("/{video_id}/results")
def video_results(video_id:str,filename:str|None=None,durationSec:float|None=None):
    status=JOBS.get(video_id)
    if not status: raise HTTPException(404,"Video job not found")
    if status["stage"]!="complete": raise HTTPException(409,detail={"message":"Analysis is still running","stage":status["stage"],"progress":status["progress"]})
    result=RESULTS.get(video_id)
    if result is None: raise HTTPException(422,"Actual analysis failed; no fabricated results are returned")
    if filename: result={**result,"filename":filename}
    if durationSec and durationSec>0: result={**result,"durationSec":durationSec}
    return result
