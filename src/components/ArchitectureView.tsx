import { useState } from 'react';

interface GraphNodeSpec {
  id: string;
  label: string;
  role: string;
  reads: string;
  writes: string;
  provider: string;
  x: number;
  y: number;
}

const NODES: GraphNodeSpec[] = [
  {
    id: 'intake_parser',
    label: 'Request Intake',
    role: 'Converts natural-language travel requests into a schema-validated TripRequest and explicitly logs any inferred defaults (dates, origin, budget).',
    reads: 'rawPrompt, form overrides',
    writes: 'state.request, thread.title',
    provider: 'Gemini Structured Output + Zod',
    x: 40,
    y: 120,
  },
  {
    id: 'flight_agent',
    label: 'Flight Research',
    role: 'Researches realistic airlines, routes, schedules, stops, and round-trip fares per traveler with cited grounding links.',
    reads: 'state.request',
    writes: 'state.flights, state.flightSources, state.selectedFlightId',
    provider: 'Gemini + Google Search (optional AviationStack server key)',
    x: 240,
    y: 55,
  },
  {
    id: 'hotel_agent',
    label: 'Hotel Research',
    role: 'Evaluates neighborhood fit, real accommodations, nightly estimates, highlights, and seasonal caveats matching traveler style and budget.',
    reads: 'state.request',
    writes: 'state.hotels, state.hotelSources, state.selectedHotelId',
    provider: 'Gemini + Google Search (optional Tavily server key)',
    x: 240,
    y: 185,
  },
  {
    id: 'itinerary_agent',
    label: 'Itinerary Planner',
    role: 'Clusters attractions geographically across Morning, Afternoon, and Evening blocks anchored to arrival timing and selected hotel neighborhood.',
    reads: 'state.request, selectedFlight, selectedHotel',
    writes: 'state.itinerary[]',
    provider: 'Gemini Structured Output',
    x: 455,
    y: 120,
  },
  {
    id: 'budget_agent',
    label: 'Budget Estimator',
    role: 'Deterministically aggregates flight total, hotel nights, activities, dining, transit, and an 8% buffer, then generates tailored savings tips.',
    reads: 'state.request, selectedFlight, selectedHotel, state.itinerary',
    writes: 'state.budget',
    provider: 'Deterministic Calculator + Gemini Advisor',
    x: 665,
    y: 120,
  },
  {
    id: 'advisor_agent',
    label: 'Advisory & Ethics',
    role: 'Synthesizes executive summary, packing checklist, entry logistics, cultural etiquette, sustainability tips, and transparent AI verification notes.',
    reads: 'Complete TravelState',
    writes: 'state.advisory',
    provider: 'Gemini Structured Output',
    x: 875,
    y: 120,
  },
];

export function ArchitectureView() {
  const [selectedId, setSelectedId] = useState<string>('intake_parser');
  const active = NODES.find((n) => n.id === selectedId) ?? NODES[0];

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-10 lg:px-10">
      <div>
        <h1 className="font-display text-3xl font-medium tracking-tight text-[#14181C]">
          Multi-Agent System Architecture
        </h1>
        <p className="mt-2 max-w-[66ch] text-sm leading-relaxed text-[#4A525A]">
          Explore how TripMate AI coordinates specialized agents over a shared TravelState object with node-level checkpointing, conditional refinement routing, and grounded research citations.
        </p>
      </div>

      {/* Interactive SVG State Graph */}
      <section className="mt-8 rounded-xl border border-[#E4E2DC] bg-white p-6">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-xl font-medium text-[#14181C]">Shared State Graph</h2>
          <p className="text-xs text-[#6C737A]">Click any node to inspect state reads, writes, and grounding source</p>
        </div>

        <div className="overflow-x-auto pb-2">
          <svg
            viewBox="0 0 1070 300"
            className="w-full min-w-[760px]"
            role="img"
            aria-label="TripMate AI multi-agent workflow diagram"
          >
            {/* Connectors */}
            <g fill="none" stroke="#B7C2C7" strokeWidth="1.75">
              <path d="M 190 152 C 215 152, 215 87, 240 87" />
              <path d="M 190 152 C 215 152, 215 217, 240 217" />
              <path d="M 395 87 C 425 87, 425 152, 455 152" />
              <path d="M 395 217 C 425 217, 425 152, 455 152" />
              <line x1="610" y1="152" x2="665" y2="152" />
              <line x1="820" y1="152" x2="875" y2="152" />
            </g>

            {/* Checkpoint persistence bar */}
            <rect
              x="40"
              y="264"
              width="985"
              height="26"
              rx="6"
              fill="#F3F2EE"
              stroke="#E4E2DC"
            />
            <text
              x="532"
              y="281"
              textAnchor="middle"
              fill="#4A525A"
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
            >
              Checkpoint Store · Thread-keyed immutable snapshots saved after every node (v1 → vN)
            </text>

            {/* Nodes */}
            {NODES.map((node) => {
              const isSelected = node.id === selectedId;
              return (
                <g
                  key={node.id}
                  className="cursor-pointer"
                  onClick={() => setSelectedId(node.id)}
                  tabIndex={0}
                  role="button"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId(node.id);
                    }
                  }}
                >
                  <line
                    x1={node.x + 75}
                    y1={node.y + 64}
                    x2={node.x + 75}
                    y2={264}
                    stroke="#D6D3CB"
                    strokeDasharray="3 4"
                    strokeWidth="1.2"
                  />
                  <rect
                    x={node.x}
                    y={node.y}
                    width="155"
                    height="64"
                    rx="10"
                    fill={isSelected ? '#0F4C5C' : '#FFFFFF'}
                    stroke={isSelected ? '#0F4C5C' : '#D4D1C9'}
                    strokeWidth="1.5"
                  />
                  <text
                    x={node.x + 77.5}
                    y={node.y + 28}
                    textAnchor="middle"
                    fill={isSelected ? '#FFFFFF' : '#14181C'}
                    fontSize="12.5"
                    fontWeight="600"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    {node.label}
                  </text>
                  <text
                    x={node.x + 77.5}
                    y={node.y + 46}
                    textAnchor="middle"
                    fill={isSelected ? '#DCEBEE' : '#6C737A'}
                    fontSize="10"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {node.id}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Node Details */}
        <div className="mt-6 grid grid-cols-1 gap-6 border-t border-[#E4E2DC] pt-6 md:grid-cols-12">
          <div className="md:col-span-6">
            <p className="font-mono text-xs text-[#0F4C5C]">{active.id}</p>
            <h3 className="mt-1 font-display text-xl font-medium text-[#14181C]">{active.label}</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#4A525A]">{active.role}</p>
          </div>
          <div className="space-y-3 md:col-span-6">
            <div>
              <p className="text-[11px] font-medium text-[#6C737A]">Reads from TravelState</p>
              <p className="mt-0.5 font-mono text-xs text-[#14181C]">{active.reads}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#6C737A]">Writes to TravelState</p>
              <p className="mt-0.5 font-mono text-xs text-[#14181C]">{active.writes}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#6C737A]">Execution & grounding</p>
              <p className="mt-0.5 text-xs text-[#4A525A]">{active.provider}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Architecture Layers Comparison */}
      <section className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="rounded-xl border border-[#E4E2DC] bg-white p-6">
          <h2 className="font-display text-lg font-medium text-[#14181C]">Conditional Routing</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#4A525A]">
            When a traveler submits a follow-up refinement on an existing thread, a lightweight router inspects the request and re-runs only the affected agents—skipping unchanged flights or hotels to preserve state and cut latency.
          </p>
        </div>

        <div className="rounded-xl border border-[#E4E2DC] bg-white p-6">
          <h2 className="font-display text-lg font-medium text-[#14181C]">Grounded Citations</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#4A525A]">
            Flight and hotel research nodes combine live Google Search grounding with structured extraction, attaching real source URLs so travelers can verify fares, ratings, and booking policies directly.
          </p>
        </div>

        <div className="rounded-xl border border-[#E4E2DC] bg-white p-6">
          <h2 className="font-display text-lg font-medium text-[#14181C]">Session Persistence</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#4A525A]">
            This live app persists threads and node checkpoints to a server-side JSON checkpoint store synced with browser localStorage. The Curriculum view includes the full PostgreSQL AsyncPostgresSaver blueprint for container deployments.
          </p>
        </div>
      </section>
    </div>
  );
}
