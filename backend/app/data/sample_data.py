import math
import random
from datetime import datetime, timedelta, timezone

ANCHOR = datetime(2026, 12, 26, 23, 59, 59, tzinfo=timezone(timedelta(hours=5, minutes=30)))

REGIONS = [
    {"id":"chennai-metro","name":"Chennai Metropolitan Region","shortName":"Chennai Metro","zone":"all","center":[13.03,80.22],"zoom":11,"cameras":148},
    {"id":"chennai-central","name":"Chennai — Central Zone","shortName":"Central Zone","zone":"central","center":[13.044,80.256],"zoom":13,"cameras":46},
    {"id":"chennai-south","name":"Chennai — South Zone","shortName":"South Zone","zone":"south","center":[12.952,80.222],"zoom":11,"cameras":52},
    {"id":"chennai-west","name":"Chennai — West Zone","shortName":"West Zone","zone":"west","center":[13.047,80.185],"zoom":12,"cameras":28},
    {"id":"chennai-north","name":"Chennai — North Zone","shortName":"North Zone","zone":"north","center":[13.112,80.228],"zoom":12,"cameras":22},
]

SEGMENTS = [
    ("seg-anna-teynampet","AS-01","Anna Salai · Teynampet","Teynampet Signal to Cenotaph Road","central",13.0389,80.2495,84,"pedestrian_vehicle"),
    ("seg-kathipara","KP-02","Kathipara Junction · Guindy","Cloverleaf flyover service roads","central",13.0075,80.2205,91,"two_wheeler_vehicle"),
    ("seg-nandanam","AS-03","Anna Salai · Nandanam","Nandanam Junction to CIT Nagar","central",13.0297,80.239,72,"pedestrian_vehicle"),
    ("seg-marina","KM-04","Kamarajar Salai · Marina","Marina Beach promenade crossings","central",13.0569,80.2795,78,"pedestrian_vehicle"),
    ("seg-omr-perungudi","OMR-05","OMR · Perungudi Toll to Thoraipakkam","Perungudi industrial belt","south",12.9698,80.2455,88,"two_wheeler_vehicle"),
    ("seg-ecr-thiruvanmiyur","ECR-06","ECR · Thiruvanmiyur to Akkarai","ECR beachside curve","south",12.983,80.2595,69,"vehicle_vehicle"),
    ("seg-velachery","VB-07","Velachery Bypass · Taramani Link","Velachery flyover to Taramani","south",12.9756,80.221,76,"two_wheeler_vehicle"),
    ("seg-omr-sholinganallur","OMR-08","OMR · Sholinganallur Signal","Sholinganallur IT cluster junction","south",12.901,80.2279,82,"pedestrian_vehicle"),
    ("seg-gst-chromepet","GST-09","GST Road · Chromepet","Chromepet railway station approach","south",12.9516,80.1417,63,"pedestrian_vehicle"),
    ("seg-100ft-vadapalani","100FT-10","100 Feet Road · Vadapalani","Vadapalani temple junction to Saligramam","west",13.0503,80.2121,74,"pedestrian_vehicle"),
    ("seg-porur","MPR-11","Mount–Poonamallee Road · Porur","Porur Junction to Karambakkam","west",13.0359,80.1575,58,"vehicle_vehicle"),
    ("seg-koyambedu","IRR-12","Inner Ring Road · Koyambedu","Koyambedu bus terminus approach","west",13.0755,80.198,54,"vehicle_vehicle"),
    ("seg-kolathur","CTH-13","Chennai–Tiruvottiyur High Road · Kolathur","Kolathur retteri junction","north",13.12,80.22,67,"two_wheeler_vehicle"),
    ("seg-perambur","JNS-14","Jawaharlal Nehru Salai · Perambur","Perambur flyover to Vyasarpadi","north",13.111,80.234,49,"vehicle_vehicle"),
]

CONFLICT_LABELS = {
    "pedestrian_vehicle":"Pedestrian–vehicle",
    "pedestrian_two_wheeler":"Pedestrian–two-wheeler",
    "two_wheeler_vehicle":"Two-wheeler–vehicle",
    "vehicle_vehicle":"Vehicle–vehicle",
}
USER_LABELS = {"pedestrian":"Pedestrian","two_wheeler":"Two-wheeler","car":"Car","heavy_vehicle":"Heavy vehicle"}

def _segment(id):
    row = next(r for r in SEGMENTS if r[0] == id)
    return {
        "id":row[0],"code":row[1],"name":row[2],"landmark":row[3],"zone":row[4],"lat":row[5],"lng":row[6],
        "approachBearing": ((row[7]*3) % 360),"roadClass":"Urban arterial","lanes":4,"lengthKm":2.0,
        "trafficVolume":70000,"control":"Signalised junction","riskIndex":row[7],
        "conflictMix":[{"type":row[8],"weight":1.0}],
        "interventions":[{"title":"Immediate intervention","detail":"Increase monitoring and improve traffic separation.","horizon":"Immediate"}],
    }

def get_region(region_id):
    return next((r for r in REGIONS if r["id"] == region_id), REGIONS[0])

def get_segment(segment_id):
    return _segment(segment_id)

def _risk(score):
    return "high" if score >= 68 else "medium" if score >= 40 else "low"

def build_events():
    rng = random.Random(20261226)
    events = []
    for age in range(179, -1, -1):
        day = ANCHOR - timedelta(days=age)
        for seg in SEGMENTS:
            base = 0.14 + ((seg[7] - 40) / 100) * 0.62
            count = int(base) + (1 if rng.random() < (base - int(base)) else 0)
            if rng.random() < 0.18: count += 1
            for i in range(count):
                hour_weights = [0.1,0.08,0.08,0.08,0.1,0.18,0.42,0.78,1.5,1.7,1.12,0.92,0.86,0.8,0.82,0.94,1.12,1.78,2.2,2,1.42,1.02,0.62,0.34]
                hour = rng.choices(list(range(24)), weights=hour_weights, k=1)[0]
                conflict = seg[8]
                if conflict == "pedestrian_vehicle":
                    users = ["pedestrian", rng.choice(["car","heavy_vehicle","two_wheeler"])]
                elif conflict == "pedestrian_two_wheeler":
                    users = ["pedestrian","two_wheeler"]
                elif conflict == "two_wheeler_vehicle":
                    users = ["two_wheeler",rng.choice(["car","heavy_vehicle"])]
                else:
                    users = rng.choice([["car","car"],["car","heavy_vehicle"],["heavy_vehicle","car"]])
                score = max(8, min(97, round(10 + 0.66*seg[7] + (5 if 17 <= hour <= 20 else 0) + (rng.random()+rng.random()+rng.random()-1.5)*20)))
                level = _risk(score)
                ttc = round(max(.35,min(6.2,4.5-(score/97)*3.7+(rng.random()-0.5)*.5)),2)
                pet = round(min(ttc*(.55+rng.random()*.75)+rng.random()*.35,6.5),2) if rng.random()<.62 else None
                datekey = day.strftime("%y%m%d")
                seq = len(events)+1
                event_id = f"NM-{datekey}-{seq:03d}"
                timestamp = day.replace(hour=hour, minute=rng.randrange(60), second=rng.randrange(60)).isoformat()
                events.append({
                    "id":event_id,"timestamp":timestamp,"regionId":f"chennai-{seg[4]}","segmentId":seg[0],
                    "segmentName":seg[3],"roadName":seg[2],"zone":seg[4],"lat":seg[5],"lng":seg[6],
                    "users":users,"interactionLabel":f"{USER_LABELS[users[0]]} × {USER_LABELS[users[1]]}",
                    "conflictType":conflict,"riskLevel":level,"riskScore":score,"ttc":ttc,"pet":pet,
                    "confidence":round(min(.995,.78+rng.random*.19+.03),2) if False else round(min(.995,.78+rng.random()*0.19+(0.03 if level=="high" else 0)),2),
                    "minDistanceM":round(max(.3,min(4,.3+(4.2-ttc)*.55+rng.random()*.5)),1),
                    "videoId":f"VID-{datekey}-{seg[1].replace('-','')}-01","cameraId":f"CAM-{seg[1]}-{rng.randrange(1,5)}",
                    "videoOffsetSec":round(3.5+rng.random()*4.5,1),"clipDurationSec":12,"reviewed":rng.random()<.18,
                })
    return sorted(events,key=lambda e:e["timestamp"],reverse=True)

SAMPLE_EVENTS = build_events()
