# TripMate AI

Intelligent multi-agent travel planning and recommendation workspace that transforms natural-language travel requests into structured, personalized trip plans with live web research, day-by-day itineraries, itemized budgets, and resumable session checkpoints.

## Live Application

- **Working Frontend URL:** [https://ais-pre-ygp74bxw4wxxv3ib5d52ac-1044603819693.asia-southeast1.run.app](https://ais-pre-ygp74bxw4wxxv3ib5d52ac-1044603819693.asia-southeast1.run.app)

## Features

- **Natural-Language Trip Composer:** Enter a free-form travel brief with optional structured overrides for origin, days, travelers, budget cap, currency, and travel style.
- **Six-Agent Orchestration Pipeline:** Streams step-by-step execution over Server-Sent Events (SSE):
  1. **Request Intake (`intake_parser`)** — Parses and validates trip requirements with Zod schemas and records inferred assumptions.
  2. **Flight Research (`flight_agent`)** — Researches round-trip routes, schedules, stops, and estimated fares with cited web sources (optionally enriched via `AVIATIONSTACK_API_KEY`).
  3. **Hotel Research (`hotel_agent`)** — Recommends accommodations matched to neighborhood fit, budget, and traveler style with cited web sources (optionally enriched via `TAVILY_API_KEY`).
  4. **Itinerary Planner (`itinerary_agent`)** — Builds geographically clustered Morning, Afternoon, and Evening plans anchored to arrival times and selected accommodation.
  5. **Budget Estimator (`budget_agent`)** — Deterministically computes itemized totals across flights, stays, dining, activities, transit, and an 8% contingency buffer, with savings suggestions.
  6. **Advisory & Ethics (`advisor_agent`)** — Provides executive summary, packing essentials, entry/logistics guidance, cultural etiquette, sustainability notes, and AI transparency reminders.
- **Interactive Re-calculation & Checkpointing:** Switching a selected flight or hotel recalculates the full budget immediately and appends a new versioned checkpoint snapshot under the thread's `thread_id`.
- **Conversational Session Continuation:** Follow-up refinement prompts run through a lightweight router that re-executes only affected downstream agents while preserving unchanged checkpoints.
- **Saved Threads & Time-Travel Inspector:** Browse, filter, inspect historical state snapshots (`v1`–`vN`), export plans as JSON, print itineraries, resume sessions, or delete threads.
- **Course Curriculum & Lab Views:** Interactive architecture graph, prompt engineering sandbox, live validation and reliability check runner, and downloadable Python, FastAPI, Pydantic, LangGraph, PostgreSQL, and Docker reference blueprints.

## Curriculum Alignment

1. **Analyse Travel Planning Requirements & Design Multi-Agent Architecture** — Shared `TravelState` graph and interactive Architecture view.
2. **Natural-Language Request Processing & LLM Integration** — Zod validation schemas, structured JSON extraction, and interactive Prompt Lab.
3. **Multi-Agent Workflow Orchestration & Checkpointing** — Conditional refinement routing and versioned session snapshots per `thread_id`.
4. **Web-Based Application & AI Governance** — Responsive frontend, cited sources, and explicit verification/transparency notes.
5. **Evaluation, Testing & Containerized Deployment** — Live validation test runner plus downloadable `Dockerfile`, `docker-compose.yml`, and `pytest` blueprints.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide Icons
- **Backend:** Express, TypeScript, Server-Sent Events (SSE), Zod
- **AI & Research:** `@google/genai` (server-side proxy routes) with live Google Search grounding; optional AviationStack and Tavily server integrations
- **Persistence:** Server-side JSON checkpoint store (`.tripmate_data/checkpoints.json`) paired with browser `localStorage` backup; PostgreSQL (`AsyncPostgresSaver`) reference blueprint included in the Curriculum tab

## Project Structure

```text
├── server.ts                  # Express server, API & SSE endpoints, Vite middleware
├── server/
│   ├── agents/travelGraph.ts  # 6-node multi-agent orchestrator & refinement router
│   ├── lib/gemini.ts          # Server-side AI client, grounding, retries, JSON parser
│   ├── lib/checkpointStore.ts # Persistent thread & versioned checkpoint storage
│   ├── lib/validators.ts      # Zod validation schemas
│   └── blueprints.ts          # FastAPI, LangGraph, PostgreSQL, Docker & pytest blueprints
├── src/
│   ├── App.tsx                # App shell, SSE stream consumer, thread sync
│   ├── types/travel.ts        # Shared TypeScript interfaces
│   ├── utils/format.ts        # Currency/date helpers & sample briefs
│   └── components/            # PlannerHero, TripWorkspace, AgentPipelineRail, ThreadsView, CurriculumView, ArchitectureView
├── .env.example               # Environment variable template
└── package.json
```

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health and checkpoint store summary |
| `POST` | `/api/validate` | Validates a travel planning request payload |
| `POST` | `/api/plan/stream` | Runs the 6-agent pipeline and streams SSE events |
| `POST` | `/api/threads/:threadId/refine/stream` | Continues an existing thread with conditional re-routing |
| `GET` | `/api/threads` | Lists saved thread summaries |
| `GET` | `/api/threads/:threadId` | Retrieves a full thread with state, messages, and checkpoints |
| `PATCH` | `/api/threads/:threadId` | Updates selected flight/hotel or title and recalculates budget |
| `DELETE` | `/api/threads/:threadId` | Deletes a saved thread |
| `POST` | `/api/prompt-lab` | Runs freeform or structured JSON prompt experiments |
| `GET` | `/api/blueprints` | Returns downloadable FastAPI/LangGraph/Docker reference files |

## Environment Variables

Copy `.env.example` to `.env` and configure values locally (never commit secrets):

- `GEMINI_API_KEY` *(required)* — API key for server-side generation and search grounding
- `APP_URL` *(optional)* — Public deployment URL
- `AVIATIONSTACK_API_KEY` *(optional)* — Enables live AviationStack schedule enrichment in `flight_agent`
- `TAVILY_API_KEY` *(optional)* — Enables additional Tavily web search enrichment in `hotel_agent`

## Local Development

```bash
npm install
npm run dev
```

The application runs on `http://localhost:3000`.

### Build & Lint

```bash
npm run lint
npm run build
```

## Notes

Flight schedules, nightly hotel rates, and daily spend estimates are research-grounded planning figures and should be verified directly with airlines, accommodations, and official visa authorities before booking.
