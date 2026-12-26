from fastapi import APIRouter, Query
from app.data.sample_data import SAMPLE_EVENTS, get_region, get_segment

router=APIRouter(prefix="/api/analytics",tags=["analytics"])

@router.get("/risk")
def risk(region:str="chennai-metro",range_key:str=Query("30d",alias="range")):
    reg=get_region(region); days={"7d":7,"30d":30,"90d":90}.get(range_key,30)
    events=[e for e in SAMPLE_EVENTS if reg["zone"]=="all" or e["zone"]==reg["zone"]][:min(len(SAMPLE_EVENTS),days*6)]
    buckets=[("< 0.5 s",0,.5),("0.5–1.0 s",.5,1),("1.0–1.5 s",1,1.5),("1.5–2.0 s",1.5,2),("2.0–3.0 s",2,3),("3.0–4.0 s",3,4),("4.0 s +",4,99)]
    ttc=[]
    for label,a,b in buckets:
        matches=[e for e in events if a<=e["ttc"]<b]
        ttc.append({"bucket":label,"count":len(matches),"high":sum(e["riskLevel"]=="high" for e in matches)})
    severity=[]
    for level,label in (("high","High"),("medium","Medium"),("low","Low")):
        count=sum(e["riskLevel"]==level for e in events)
        severity.append({"level":level,"label":label,"count":count,"share":round(count/max(1,len(events))*1000)/10})
    timeofday=[]
    for i in range(12):
        start=i*2
        matches=[e for e in events if start<=int(e["timestamp"][11:13])<start+2]
        timeofday.append({"hour":f"{start:02d}–{(start+2)%24:02d}","total":len(matches),"high":sum(e["riskLevel"]=="high" for e in matches),"pedestrian":sum("pedestrian" in e["users"] for e in matches)})
    segment_comparison=[]
    for seg_id in sorted({e["segmentId"] for e in events}):
        matches=[e for e in events if e["segmentId"]==seg_id]
        seg=get_segment(seg_id)
        avg=sum(e["ttc"] for e in matches)/len(matches)
        risk_score=round(sum(e["riskScore"] for e in matches)/len(matches))
        segment_comparison.append({"segmentId":seg_id,"code":seg["code"],"name":seg["name"],"nearMisses":len(matches),"avgTtc":round(avg,2),"riskScore":risk_score,"highRisk":sum(e["riskLevel"]=="high" for e in matches)})
    frequency=[]
    conflict_trend=[]
    for i in range(days):
        bucket=(__import__("datetime").datetime(2026,12,26)-__import__("datetime").timedelta(days=days-i-1)).strftime("%Y-%m-%d")
        bucket_events=[e for e in events if e["timestamp"].startswith(bucket)]
        frequency.append({"date":bucket,"label":(__import__("datetime").datetime.strptime(bucket,"%Y-%m-%d").strftime("%b %d").replace(" 0"," ")),"total":len(bucket_events),
                          "high":sum(e["riskLevel"]=="high" for e in bucket_events),"medium":sum(e["riskLevel"]=="medium" for e in bucket_events),
                          "low":sum(e["riskLevel"]=="low" for e in bucket_events),"pedestrian":sum("pedestrian" in e["users"] for e in bucket_events)})
        conflict_trend.append({"label":frequency[-1]["label"],
                               "pedestrian":sum(e["conflictType"] in ("pedestrian_vehicle","pedestrian_two_wheeler") for e in bucket_events),
                               "twoWheeler":sum(e["conflictType"]=="two_wheeler_vehicle" for e in bucket_events),
                               "vehicleVehicle":sum(e["conflictType"]=="vehicle_vehicle" for e in bucket_events)})
    return {"generatedAt":"2026-12-26T23:59:59+05:30","rangeKey":range_key if range_key in ("7d","30d","90d") else "30d","regionId":reg["id"],
            "frequency":frequency,"ttcDistribution":ttc,"severity":severity,"conflictTrend":conflict_trend,"segmentComparison":segment_comparison,
            "timeOfDay":timeofday,"insights":[{"id":"sample","title":"Demonstration dataset","body":"These insights are derived from clearly labelled preloaded sample events, not live inference.","tone":"info"}] if not events else [],
            "sampleSize":len(events)}
