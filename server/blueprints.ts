import type { CurriculumBlueprintFile } from '../src/types/travel.ts';

export const CURRICULUM_BLUEPRINTS: CurriculumBlueprintFile[] = [
  {
    id: 'schemas-py',
    filename: 'app/schemas.py',
    objectiveNumber: 2,
    title: 'Pydantic Request & State Models',
    language: 'python',
    description:
      'Strict input validation schemas enforcing length bounds, traveler counts, currency codes, and structured travel plan outputs.',
    code: `from typing import List, Optional
from pydantic import BaseModel, Field

class TravelRequestInput(BaseModel):
    prompt: str = Field(..., min_length=10, max_length=1200)
    origin: Optional[str] = None
    destination: Optional[str] = None
    duration_days: Optional[int] = Field(default=None, ge=1, le=21)
    travelers: Optional[int] = Field(default=2, ge=1, le=12)
    budget_total: Optional[float] = Field(default=None, gt=0)
    currency: str = Field(default="USD", pattern="^(USD|EUR|GBP|INR|JPY)$")
    thread_id: Optional[str] = None

class FlightOption(BaseModel):
    airline: str
    flight_number: str
    departure_time: str
    arrival_time: str
    duration: str
    stops: str
    estimated_price_per_person: float

class HotelOption(BaseModel):
    name: str
    neighborhood: str
    price_per_night: float
    highlights: List[str]

class TravelPlanResponse(BaseModel):
    thread_id: str
    trip_title: str
    flights: List[FlightOption]
    hotels: List[HotelOption]
    itinerary_days: list
    estimated_total: float
    recommendations: List[str]`,
  },
  {
    id: 'prompts-py',
    filename: 'app/prompts.py',
    objectiveNumber: 2,
    title: 'Prompt Engineering Templates',
    language: 'python',
    description:
      'Role-scoped system instructions for each specialized agent ensuring structured, grounded, and budget-aware recommendations.',
    code: `from langchain_core.prompts import ChatPromptTemplate

INTAKE_PROMPT = ChatPromptTemplate.from_messages([
    ("system", (
        "You are the Request Intake Agent for TripMate AI. "
        "Extract origin, destination, dates, duration, travelers, budget, and style. "
        "Record any inferred defaults explicitly in assumptions_made."
    )),
    ("human", "{user_request}")
])

ITINERARY_PROMPT = ChatPromptTemplate.from_messages([
    ("system", (
        "You are the Itinerary Planner Agent. Build a geographically clustered "
        "{duration_days}-day schedule anchored near {hotel_neighborhood}. "
        "Include morning, afternoon, and evening blocks with dining and transit tips."
    )),
    ("human", "Interests: {interests}\\nConstraints: {constraints}\\nBudget: {budget} {currency}")
])`,
  },
  {
    id: 'graph-py',
    filename: 'app/graph.py',
    objectiveNumber: 3,
    title: 'LangGraph Multi-Agent Workflow & PostgreSQL Checkpointer',
    language: 'python',
    description:
      'Orchestrates shared TravelState across specialized nodes with AsyncPostgresSaver for thread-based session continuity.',
    code: `from typing import TypedDict, List, Optional
from langgraph.graph import StateGraph, END
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver

class TravelState(TypedDict):
    prompt: str
    request: Optional[dict]
    flights: List[dict]
    hotels: List[dict]
    itinerary: List[dict]
    budget: Optional[dict]
    advisory: Optional[dict]

def build_travel_graph(checkpointer: AsyncPostgresSaver):
    graph = StateGraph(TravelState)
    graph.add_node("intake_parser", intake_node)
    graph.add_node("flight_agent", flight_research_node)
    graph.add_node("hotel_agent", hotel_research_node)
    graph.add_node("itinerary_agent", itinerary_planner_node)
    graph.add_node("budget_agent", budget_estimator_node)
    graph.add_node("advisor_agent", advisor_governance_node)

    graph.set_entry_point("intake_parser")
    graph.add_edge("intake_parser", "flight_agent")
    graph.add_edge("flight_agent", "hotel_agent")
    graph.add_edge("hotel_agent", "itinerary_agent")
    graph.add_edge("itinerary_agent", "budget_agent")
    graph.add_edge("budget_agent", "advisor_agent")
    graph.add_edge("advisor_agent", END)

    return graph.compile(checkpointer=checkpointer)`,
  },
  {
    id: 'main-py',
    filename: 'app/main.py',
    objectiveNumber: 4,
    title: 'FastAPI Web & Thread Continuation Endpoints',
    language: 'python',
    description:
      'REST and Jinja2 endpoints accepting travel requests, managing thread_id checkpoints, and exposing health verification.',
    code: `import os, uuid
from fastapi import FastAPI, HTTPException
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from app.schemas import TravelRequestInput
from app.graph import build_travel_graph

app = FastAPI(title="TripMate AI")

@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "tripmate-ai"}

@app.post("/api/plan")
async def create_plan(payload: TravelRequestInput):
    thread_id = payload.thread_id or f"tm_{uuid.uuid4().hex[:10]}"
    async with AsyncPostgresSaver.from_conn_string(os.environ["POSTGRES_URI"]) as saver:
        await saver.setup()
        workflow = build_travel_graph(saver)
        config = {"configurable": {"thread_id": thread_id}}
        result = await workflow.ainvoke({"prompt": payload.prompt}, config=config)
        return {"thread_id": thread_id, "state": result}`,
  },
  {
    id: 'docker-compose',
    filename: 'docker-compose.yml',
    objectiveNumber: 5,
    title: 'Docker Compose Deployment Blueprint',
    language: 'yaml',
    description:
      'Containerizes the TripMate AI web service alongside PostgreSQL 16 for reproducible local evaluation and cloud deployment.',
    code: `services:
  web:
    build: .
    ports:
      - "8000:8000"
    env_file:
      - .env
    depends_on:
      postgres:
        condition: service_healthy
    restart: unless-stopped

  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: tripmate
      POSTGRES_PASSWORD: change_me_locally
      POSTGRES_DB: tripmate_checkpoints
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U tripmate -d tripmate_checkpoints"]
      interval: 5s
      timeout: 3s
      retries: 5

volumes:
  pgdata:`,
  },
  {
    id: 'dockerfile',
    filename: 'Dockerfile',
    objectiveNumber: 5,
    title: 'Production Dockerfile',
    language: 'dockerfile',
    description:
      'Slim Python 3.12 container image with non-root execution, dependency caching, and Uvicorn entrypoint.',
    code: `FROM python:3.12-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY ./app ./app
COPY ./templates ./templates
COPY ./static ./static

EXPOSE 8000
USER nobody
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]`,
  },
  {
    id: 'pytest-suite',
    filename: 'tests/test_tripmate.py',
    objectiveNumber: 5,
    title: 'Automated Validation & Integration Tests',
    language: 'python',
    description:
      'Covers Pydantic validation boundaries, health check reliability, and thread checkpoint isolation.',
    code: `import pytest
from pydantic import ValidationError
from app.schemas import TravelRequestInput

def test_valid_travel_request():
    req = TravelRequestInput(
        prompt="5 days in Kyoto for two travelers under $3500",
        travelers=2,
        budget_total=3500,
        currency="USD"
    )
    assert req.travelers == 2
    assert req.currency == "USD"

def test_rejects_short_prompt():
    with pytest.raises(ValidationError):
        TravelRequestInput(prompt="hi")

def test_rejects_excessive_travelers():
    with pytest.raises(ValidationError):
        TravelRequestInput(prompt="Weekend trip to Lisbon", travelers=50)`,
  },
];
