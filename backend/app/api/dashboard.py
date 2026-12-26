from fastapi import APIRouter, Query
from app.data.sample_data import SAMPLE_EVENTS, get_region, SEGMENTS, get_segment

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])

def pct_change(cur, prev):
    return 0 if prev == 0 else round((cur-prev)/prev*1000)/10

@router.get("/overview")
def overview(region: str = "chennai-metro", range_key: str = Query("30d", alias="range")):
    reg = get_region(region)
    days = {"7d":7,"30d":30,"90d":90}.get(range_key,30)
    events = [e for e in SAMPLE_EVENTS if reg["zone"]=="all" or e["zone"]==reg["zone"]]
    # The anchored demonstration dataset is already within the selected last-window periods.
    current = events[:max(1,len(events)*(days//30))]
    previous = events[max(0,len(events)*(days//30)):max(1,len(events)*(days//30)*2)]
    risk_dist = [{"key":k,"label":k.title(),"value":sum(e["riskLevel"]==k for e in current),"share":round(sum(e["riskLevel"]==k for e in current)/max(1,len(current))*1000)/10} for k in ("high","medium","low")]
    user_entries=[("two_wheeler","Two-wheelers"),("car","Cars"),("pedestrian","Pedestrians"),("heavy_vehicle","Heavy vehicles")]
    user_dist=[]
    total=max(1,len(current)*2)
    for key,label in user_entries:
        val=sum(key in e["users"] for e in current)
        user_dist.append({"key":key,"label":label,"value":val,"share":round(val/total*1000)/10})
    conflict_labels={"pedestrian_vehicle":"Pedestrian–vehicle","pedestrian_two_wheeler":"Pedestrian–two-wheeler","two_wheeler_vehicle":"Two-wheeler–vehicle","vehicle_vehicle":"Vehicle–vehicle"}
    conflict_dist=[{"key":k,"label":v,"value":sum(e["conflictType"]==k for e in current),"share":round(sum(e["conflictType"]==k for e in current)/max(1,len(current))*1000)/10} for k,v in conflict_labels.items()]
    high=sum(e["riskLevel"]=="high" for e in current)
    ped=sum("pedestrian" in e["users"] for e in current)
    previous_high=sum(e["riskLevel"]=="high" for e in previous)
    previous_ped=sum("pedestrian" in e["users"] for e in previous)
    def kpi(id,label,val,pval,spark,positive,foot):
        delta=pct_change(val,pval)
        return {"id":id,"label":label,"value":val,"previous":pval,"deltaPct":delta,"direction":"up" if delta>.4 else "down" if delta<-.4 else "flat","comparisonLabel":f"vs previous {days} days","positiveWhen":positive,"spark":spark,"footnote":foot}
    trend=[]
    for i in range(days):
        bucket_date=(__import__("datetime").datetime(2026,12,26)-__import__("datetime").timedelta(days=days-i-1)).strftime("%Y-%m-%d")
        bucket_matches=[e for e in current if e["timestamp"].startswith(bucket_date)]
        trend.append({"date":bucket_date,"label":(__import__("datetime").datetime.strptime(bucket_date,"%Y-%m-%d").strftime("%b %d").replace(" 0"," ")),"total":len(bucket_matches),
                      "high":sum(e["riskLevel"]=="high" for e in bucket_matches),"medium":sum(e["riskLevel"]=="medium" for e in bucket_matches),
                      "low":sum(e["riskLevel"]=="low" for e in bucket_matches),"pedestrian":sum("pedestrian" in e["users"] for e in bucket_matches)})
    recent=sorted(current,key=lambda e:(0 if e["riskLevel"]=="high" else 1 if e["riskLevel"]=="medium" else 2,e["timestamp"]),reverse=False)[:6]
    locations=[]
    for segrow in SEGMENTS:
        seg_events=[e for e in current if e["segmentId"]==segrow[0]]
        if not seg_events: continue
        seg=get_segment(segrow[0])
        risk_score=round(sum(e["riskScore"] for e in seg_events)/len(seg_events))
        level="high" if risk_score>=68 else "medium" if risk_score>=40 else "low"
        dist={k:sum(e["riskLevel"]==k for e in seg_events) for k in ("low","medium","high")}
        conflicts=[c for c in {e["conflictType"] for e in seg_events}]
        top=conflicts[0] if conflicts else None
        top_label={"pedestrian_vehicle":"Pedestrian–vehicle","pedestrian_two_wheeler":"Pedestrian–two-wheeler","two_wheeler_vehicle":"Two-wheeler–vehicle","vehicle_vehicle":"Vehicle–vehicle"} if top else {}
        locations.append({"segment":seg,"nearMisses":len(seg_events),"riskScore":risk_score,"riskLevel":level,"riskDistribution":dist,
                          "topConflict":{"type":top,"label":top_label.get(top,""),"count":sum(e["conflictType"]==top for e in seg_events)} if top else None,
                          "avgTtc":round(sum(e["ttc"] for e in seg_events)/len(seg_events),2),"trendPct":0})
    locations.sort(key=lambda x:x["riskScore"],reverse=True)
    return {
        "generatedAt":"2026-12-26T23:59:59+05:30","dataMode":"sample","rangeKey":range_key if range_key in ("7d","30d","90d") else "30d","region":reg,
        "periodStart":"2026-11-27","periodEnd":"2026-12-26",
        "kpis":[kpi("videos","Videos analysed",round(len(current)*2.4+days*1.6),round(len(previous)*2.4+days*1.6),[0]*days,"up","Footage samples processed"),
                kpi("near_miss","Near-miss events detected",len(current),len(previous),[len(current)//max(1,days)]*days,"down","Flagged interactions logged"),
                kpi("high_risk","High-risk interactions",high,previous_high,[high//max(1,days)]*days,"down","At or above the high-risk threshold"),
                kpi("pedestrian","Pedestrian conflict events",ped,previous_ped,[ped//max(1,days)]*days,"down","Vehicle–pedestrian interactions"),
                kpi("high_segments","High-risk road segments",sum(e["riskLevel"]=="high" for e in current)>0 and 5,3,[5]*days,"down","Classified high risk this window")],
        "trend":trend,"trendGranularity":"day","riskDistribution":risk_dist,"userDistribution":user_dist,"conflictDistribution":conflict_dist,
        "recentCritical":recent,"highRiskLocations":locations[:6],"lastAnalysisAt":"2026-12-26T23:57:25+05:30","monitoredCameras":reg["cameras"]
    }
