"""SailGP Race Intelligence Platform — API Server."""
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from config import CORS_ORIGINS
from services.data_service import get_race_state, list_races
from services.model_service import predict_race, explain_team, load_model
from services.chat_service import chat


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        load_model()
    except FileNotFoundError:
        pass
    yield


app = FastAPI(
    title="SailGP Race Intelligence API",
    description="ML-powered race analytics, dirty air modeling, and explainability",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class PredictRequest(BaseModel):
    race: str = "Race_1"
    timestamp_idx: int = -1


class ExplainRequest(BaseModel):
    race: str = "Race_1"
    team: str
    timestamp_idx: int = -1


class RaceStateRequest(BaseModel):
    race: str = "Race_1"
    timestamp_idx: int = -1


class ChatRequest(BaseModel):
    message: str
    race: str = "Race_1"
    team: Optional[str] = None
    timestamp_idx: int = -1


@app.get("/health")
def health():
    from config import MODEL_PATH
    return {
        "status": "ok",
        "model_loaded": MODEL_PATH.exists(),
        "races": list_races(),
    }


@app.get("/races")
def races():
    return {"races": list_races()}


@app.post("/predict")
def predict(req: PredictRequest):
    try:
        return predict_race(req.race, req.timestamp_idx)
    except FileNotFoundError as e:
        raise HTTPException(503, str(e))
    except Exception as e:
        raise HTTPException(500, str(e))


@app.post("/explain")
def explain(req: ExplainRequest):
    try:
        result = explain_team(req.race, req.team, req.timestamp_idx)
        if "error" in result:
            raise HTTPException(404, result["error"])
        return result
    except FileNotFoundError as e:
        raise HTTPException(503, str(e))


@app.post("/race_state")
def race_state(req: RaceStateRequest):
    return get_race_state(req.race, req.timestamp_idx)


@app.post("/chat")
async def chat_endpoint(req: ChatRequest):
    return await chat(req.message, req.race, req.team, req.timestamp_idx)
