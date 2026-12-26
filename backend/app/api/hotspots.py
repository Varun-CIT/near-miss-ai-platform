from fastapi import APIRouter
from app.data.sample_data import SAMPLE_EVENTS,get_region,get_segment,SEGMENTS

router=APIRouter(prefix="/api/hotspots",tags=["hotspots"])

@router.get("")
def hotspots(region:str="chennai-metro",range:str="30d"):
    reg=get_region(region)
    events=[e for e in SAMPLE_EVENTS if reg["zone"]=="all" or e["zone"]==reg["zone"]]
    summaries=[]
    zones=[]
    for segrow in SEGMENTS:
        if reg["zone"]!="all" and segrow[4]!=reg["zone"]: continue
        seg=get_segment(segrow[0]); matches=[e for e in events if e["segmentId"]==segrow[0]]
        if not matches: continue
        dist={k:sum(e["riskLevel"]==k for e in matches) for k in ("low","medium","high")}
        score=round(sum(e["riskScore"] for e in matches)/len(matches))
        level="high" if score>=68 else "medium" if score>=40 else "low"
        summaries.append({"segment":seg,"nearMisses":len(matches),"riskScore":score,"riskLevel":level,"riskDistribution":dist,
                          "topConflict":None,"avgTtc":round(sum(e["ttc"] for e in matches)/len(matches),2),"trendPct":0})
        ped=sum("pedestrian" in e["users"] for e in matches)
        tw=sum("two_wheeler" in e["users"] for e in matches)
        if ped/len(matches)>=.24: zones.append({"id":f"{segrow[0]}-ped","segmentId":segrow[0],"type":"pedestrian","lat":segrow[5]+.0032,"lng":segrow[6]+.0034,"radiusM":round(140+ped/len(matches)*280),"events":ped})
        if tw/len(matches)>=.3: zones.append({"id":f"{segrow[0]}-2w","segmentId":segrow[0],"type":"two_wheeler","lat":segrow[5]-.0022,"lng":segrow[6]-.0024,"radiusM":round(140+tw/len(matches)*280),"events":tw})
    summaries.sort(key=lambda x:x["riskScore"],reverse=True)
    lats=[x["segment"]["lat"] for x in summaries]; lngs=[x["segment"]["lng"] for x in summaries]
    bounds=[[min(lats)-.02,min(lngs)-.02],[max(lats)+.02,max(lngs)+.02]] if lats else None
    return {"generatedAt":"2026-12-26T23:59:59+05:30","rangeKey":range if range in ("7d","30d","90d") else "30d","region":reg,"segments":summaries,"zones":zones,"events":events,"bounds":bounds}
