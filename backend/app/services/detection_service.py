import os

class DetectionService:
    def __init__(self, model_name: str):
        self.model_name = model_name
        self.model = None
        self.available = False
        self.message = "YOLO model has not been loaded"

    def load(self):
        if self.available:
            return
        try:
            from ultralytics import YOLO
            self.model = YOLO(self.model_name)
            self.available = True
            self.message = f"YOLO model loaded: {self.model_name}"
        except Exception as exc:
            self.available = False
            self.message = f"YOLO unavailable: {exc}"

    def detect(self, frame, conf=0.25):
        self.load()
        if not self.available:
            return []
        results = self.model.track(frame, persist=True, conf=conf, verbose=False)
        detections = []
        names = self.model.names
        allowed = {0:"person",1:"bicycle",2:"car",3:"motorcycle",5:"bus",7:"truck"}
        for result in results:
            boxes = result.boxes
            if boxes is None:
                continue
            for box in boxes:
                cls_id = int(box.cls[0].item())
                if cls_id not in allowed:
                    continue
                x1,y1,x2,y2 = [float(v) for v in box.xyxy[0].tolist()]
                track_id = int(box.id[0].item()) if box.id is not None else -1
                detections.append({
                    "track_id":track_id,"label":allowed[cls_id],
                    "confidence":float(box.conf[0].item()),
                    "box":[x1,y1,x2,y2],
                })
        return detections
