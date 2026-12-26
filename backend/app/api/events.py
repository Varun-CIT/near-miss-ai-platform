from fastapi import APIRouter, HTTPException, Query
from app.data.sample_data import SAMPLE_EVENTS, get_region, get_segment, USER_LABELS

router = APIRouter(prefix="/api/events", tags=["events"])

@router.get("")
def list_events(region: str = "chennai-metro", range: str = "30d", risk: str | None = None,
                road_user: str | None = None, date_from: str | None = None, date_to: str | None = None):
    reg = get_region(region)
    events = [e for e in SAMPLE_EVENTS if reg["zone"]=="all" or e["zone"]==reg["zone"]]
    days={"7d":7,"30d":30,"90d":90}.get(range,30)
    events=events[:min(len(events),days*max(1,len(events)//180))]
    if risk: events=[e for e in events if e["riskLevel"]==risk]
    if road_user: events=[e for e in events if road_user in e["users"]]
    if date_from: events=[e for e in events if e["timestamp"]>=date_from]
    if date_to: events=[e for e in events if e["timestamp"]<=date_to]
    return {"generatedAt":"2026-12-26T23:59:59+05:30","total":len(events),"events":events}

@router.get("/{event_id}")
def event_detail(event_id: str):
    event=next((e for e in SAMPLE_EVENTS if e["id"]==event_id),None)
    if not event: raise HTTPException(404,"Event not found")
    segment=get_segment(event["segmentId"])
    objects=[]
    for i,user in enumerate(event["users"][:2]):
        objects.append({"trackId":f"{user.upper()[:3]}-{1000+i}","type":user,"label":f"{USER_LABELS[user]} {1000+i}",
                        "speedKmh":round(24+i*8),"maxRiskScore":event["riskScore"],
                        "trajectory":[{"x":round(.2+i*.55+j*.05,3),"y":round(.3+(j%4)*.1,3)} for j in range(9)]})
    return {**event,
        "explanation":f"A {USER_LABELS[event['users'][0]].lower()} and {USER_LABELS[event['users'][1]].lower()} interaction was flagged at {event['roadName']}. Predicted TTC was {event['ttc']:.2f} s with minimum separation {event['minDistanceM']:.1f} m.",
        "timeline":[{"offsetSec":-event["ttc"]-3,"label":"Objects acquired","detail":"Tracker locks established."},
                    {"offsetSec":-event["ttc"],"label":"Risk window opens","detail":f"TTC {event['ttc']:.2f} s."},
                    {"offsetSec":0,"label":"Near-miss flagged","detail":"Interaction queued for review."}],
        "objects":objects,"factors":["Demonstration trajectory convergence","Cross-flow conflict","Insufficient separation margin"]}
