import logging
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.config import CORS_ORIGINS
from app.database.database import engine
from app.database.models import Base
from app.api.dashboard import router as dashboard_router
from app.api.events import router as events_router
from app.api.analytics import router as analytics_router
from app.api.hotspots import router as hotspots_router
from app.api.health import router as health_router
from app.api.videos import router as videos_router

logging.basicConfig(level=logging.INFO,format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger=logging.getLogger("nearmiss")
Base.metadata.create_all(bind=engine)

app=FastAPI(title="NearMiss AI API",version="1.0.0",description="Predictive road safety intelligence backend")
app.add_middleware(CORSMiddleware,allow_origins=CORS_ORIGINS,allow_credentials=True,allow_methods=["*"],allow_headers=["*"])
app.include_router(dashboard_router)
app.include_router(events_router)
app.include_router(analytics_router)
app.include_router(hotspots_router)
app.include_router(health_router)
app.include_router(videos_router)

@app.exception_handler(Exception)
async def unhandled(request:Request,exc:Exception):
    logger.exception("Unhandled API error",exc_info=exc)
    return JSONResponse(status_code=500,content={"error":"Internal server error","detail":str(exc)})
