import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  ExternalLink,
  Printer,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AgentNodeName, TravelThread } from '../types/travel';
import { AgentPipelineRail } from './AgentPipelineRail';
import { DestinationImage } from './DestinationImage';
import { formatCurrency, pickDestinationImage } from '../utils/format';

type WorkspaceTab = 'overview' | 'flights' | 'hotels' | 'itinerary' | 'budget' | 'advisory';

interface TripWorkspaceProps {
  thread: TravelThread;
  isRunning: boolean;
  onBackToPlanner: () => void;
  onSelectFlight: (flightId: string) => void;
  onSelectHotel: (hotelId: string) => void;
  onRefine: (instruction: string) => void;
}

const CHART_COLORS = ['#0F4C5C', '#2B6E7D', '#528E9C', '#7DAEB9', '#A8C8D0', '#CFDDE0'];

const QUICK_REFINEMENTS = [
  'Make Day 2 more relaxed with extra café time',
  'Suggest boutique hotels under a lower nightly budget',
  'Add vegetarian-friendly dining options across the itinerary',
];

export function TripWorkspace({
  thread,
  isRunning,
  onBackToPlanner,
  onSelectFlight,
  onSelectHotel,
  onRefine,
}: TripWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [selectedNode, setSelectedNode] = useState<AgentNodeName>('intake_parser');
  const [refineInput, setRefineInput] = useState('');

  const { state } = thread;
  const req = state.request;
  const currency = req?.currency || 'USD';
  const selectedFlight = state.flights.find((f) => f.id === state.selectedFlightId) ?? state.flights[0] ?? null;
  const selectedHotel = state.hotels.find((h) => h.id === state.selectedHotelId) ?? state.hotels[0] ?? null;
  const budget = state.budget;

  const handleRefineSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = refineInput.trim();
    if (cleaned.length < 5 || isRunning) return;
    onRefine(cleaned);
    setRefineInput('');
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(thread, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${thread.threadId}_tripmate_plan.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: Array<{ id: WorkspaceTab; label: string; count?: number }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'flights', label: 'Flights', count: state.flights.length || undefined },
    { id: 'hotels', label: 'Hotels', count: state.hotels.length || undefined },
    { id: 'itinerary', label: 'Itinerary', count: state.itinerary.length || undefined },
    { id: 'budget', label: 'Budget' },
    { id: 'advisory', label: 'Advisory' },
  ];

  const activeTrace = thread.traces.find((t) => t.node === selectedNode);

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-8 lg:px-10">
      {/* Compact Destination Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackToPlanner}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4A525A] transition-colors hover:text-[#14181C]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Planner
        </button>

        <div className="flex items-center gap-3 print:hidden">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E2DC] bg-white px-3 py-1.5 text-xs font-medium text-[#14181C] transition-colors hover:bg-[#F3F2EE]"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E2DC] bg-white px-3 py-1.5 text-xs font-medium text-[#14181C] transition-colors hover:bg-[#F3F2EE]"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
        </div>
      </div>

      {/* Editorial Banner */}
      <div className="relative mb-8 overflow-hidden rounded-xl border border-[#E4E2DC] bg-[#14181C]">
        <DestinationImage
          src={pickDestinationImage(req?.destination)}
          alt={req?.destination || thread.title}
          caption={thread.title}
          className="h-44 w-full object-cover opacity-85 sm:h-52"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-6 text-white sm:p-7">
          <p className="text-xs text-white/80 tabular-nums">
            {req
              ? `${req.origin} → ${req.destination} · ${req.departureDate} to ${req.returnDate} · ${req.durationDays} days · ${req.travelers} traveler(s)`
              : 'Coordinating specialized travel agents…'}
          </p>
          <h1 className="mt-1.5 font-display text-2xl font-medium tracking-tight sm:text-3xl">
            {thread.title}
          </h1>
        </div>
      </div>

      {thread.status === 'error' && thread.errorMessage ? (
        <div
          className="mb-6 rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] px-5 py-4 text-sm text-[#991B1B]"
          role="alert"
        >
          <p className="font-semibold">Workflow stopped before completion</p>
          <p className="mt-1 text-xs leading-relaxed">{thread.errorMessage}</p>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Pipeline Rail */}
        <div className="lg:col-span-3 space-y-5 print:hidden">
          <AgentPipelineRail
            traces={thread.traces}
            selectedNode={selectedNode}
            onSelectNode={(node) => {
              setSelectedNode(node);
              if (node === 'flight_agent') setActiveTab('flights');
              else if (node === 'hotel_agent') setActiveTab('hotels');
              else if (node === 'itinerary_agent') setActiveTab('itinerary');
              else if (node === 'budget_agent') setActiveTab('budget');
              else if (node === 'advisor_agent') setActiveTab('advisory');
              else setActiveTab('overview');
            }}
            threadId={thread.threadId}
            checkpointCount={thread.checkpoints.length}
          />

          {activeTrace ? (
            <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
              <p className="text-[11px] font-medium text-[#6C737A]">Node checkpoint note</p>
              <h3 className="mt-1 text-sm font-semibold text-[#14181C]">{activeTrace.label}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#4A525A]">
                {activeTrace.summary || activeTrace.error || 'Awaiting node execution in the state graph.'}
              </p>
              {activeTrace.dataSourceUsed ? (
                <p className="mt-3 border-t border-[#E4E2DC] pt-3 text-[11px] text-[#6C737A]">
                  Source: {activeTrace.dataSourceUsed}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Main Viewport */}
        <div className="lg:col-span-9 min-w-0">
          {/* Segmented Underline Tabs */}
          <div className="mb-6 flex items-center gap-6 overflow-x-auto border-b border-[#E4E2DC] print:hidden">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative pb-3 text-sm whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'font-semibold text-[#0F4C5C]'
                      : 'font-medium text-[#4A525A] hover:text-[#14181C]'
                  }`}
                >
                  {tab.label}
                  {tab.count ? (
                    <span className="ml-1.5 font-mono text-[11px] text-[#6C737A] tabular-nums">
                      {tab.count}
                    </span>
                  ) : null}
                  {isActive ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-[#0F4C5C]"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Tab: Overview */}
          {activeTab === 'overview' ? (
            <div className="space-y-6">
              {/* Top Metric Strip */}
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div className="rounded-xl border border-[#E4E2DC] bg-white p-4">
                  <p className="text-xs text-[#6C737A]">Target budget</p>
                  <p className="mt-1 font-mono text-xl font-medium text-[#14181C] tabular-nums">
                    {req ? formatCurrency(req.budgetTotal, currency) : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E4E2DC] bg-white p-4">
                  <p className="text-xs text-[#6C737A]">Estimated total</p>
                  <p className="mt-1 font-mono text-xl font-medium text-[#0F4C5C] tabular-nums">
                    {budget ? formatCurrency(budget.estimatedGrandTotal, currency) : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E4E2DC] bg-white p-4">
                  <p className="text-xs text-[#6C737A]">Per traveler</p>
                  <p className="mt-1 font-mono text-xl font-medium text-[#14181C] tabular-nums">
                    {budget ? formatCurrency(budget.perPersonTotal, currency) : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E4E2DC] bg-white p-4">
                  <p className="text-xs text-[#6C737A]">Budget posture</p>
                  <p
                    className={`mt-1 text-sm font-semibold ${
                      budget?.status === 'within_budget'
                        ? 'text-[#15803D]'
                        : budget?.status === 'near_limit'
                        ? 'text-[#B45309]'
                        : budget?.status === 'over_budget'
                        ? 'text-[#B91C1C]'
                        : 'text-[#6C737A]'
                    }`}
                  >
                    {budget?.status === 'within_budget'
                      ? 'Within budget'
                      : budget?.status === 'near_limit'
                      ? 'Near budget limit'
                      : budget?.status === 'over_budget'
                      ? 'Over target budget'
                      : isRunning
                      ? 'Calculating…'
                      : 'Pending'}
                  </p>
                </div>
              </div>

              {/* Executive Summary */}
              <section className="rounded-xl border border-[#E4E2DC] bg-white p-6">
                <h2 className="font-display text-xl font-medium text-[#14181C]">Executive Summary</h2>
                {state.advisory?.executiveSummary ? (
                  <p className="mt-3 text-sm leading-relaxed text-[#4A525A]">
                    {state.advisory.executiveSummary}
                  </p>
                ) : (
                  <p className="mt-3 text-sm text-[#6C737A]">
                    {isRunning
                      ? 'Agents are compiling your flights, hotel selection, itinerary, and itemized budget…'
                      : 'Complete the workflow to review the synthesized travel summary.'}
                  </p>
                )}

                {req ? (
                  <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[#E4E2DC] pt-5 sm:grid-cols-2">
                    <div>
                      <p className="text-xs font-medium text-[#6C737A]">Travel style & stay</p>
                      <p className="mt-1 text-sm text-[#14181C]">
                        {req.travelStyle} · {req.accommodationPreference}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[#6C737A]">Key interests</p>
                      <p className="mt-1 text-sm text-[#14181C]">
                        {req.interests.length ? req.interests.join(' · ') : 'General sightseeing'}
                      </p>
                    </div>
                  </div>
                ) : null}

                {req?.assumptionsMade?.length ? (
                  <div className="mt-5 border-t border-[#E4E2DC] pt-4">
                    <p className="text-xs font-medium text-[#6C737A]">Inferred defaults recorded by Intake Agent</p>
                    <ul className="mt-2 space-y-1 text-xs text-[#4A525A]">
                      {req.assumptionsMade.map((a, i) => (
                        <li key={i}>— {a}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </section>

              {/* Selected Flight & Hotel Snapshot */}
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-xs font-medium text-[#6C737A]">Selected flight</p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('flights')}
                      className="text-xs font-semibold text-[#0F4C5C] hover:underline"
                    >
                      Change
                    </button>
                  </div>
                  {selectedFlight ? (
                    <div className="mt-2">
                      <h3 className="text-base font-semibold text-[#14181C]">
                        {selectedFlight.airline} · {selectedFlight.flightNumber}
                      </h3>
                      <p className="mt-1 font-mono text-xs text-[#4A525A] tabular-nums">
                        {selectedFlight.originAirport} → {selectedFlight.destinationAirport} · {selectedFlight.duration} · {selectedFlight.stops}
                      </p>
                      <p className="mt-3 font-mono text-lg font-medium text-[#0F4C5C] tabular-nums">
                        {formatCurrency(selectedFlight.estimatedTotalPrice, currency)}{' '}
                        <span className="font-sans text-xs font-normal text-[#6C737A]">total round-trip</span>
                      </p>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-[#6C737A]">
                      {isRunning ? 'Researching routes and fares…' : 'No flight selected yet.'}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-xs font-medium text-[#6C737A]">Selected stay</p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('hotels')}
                      className="text-xs font-semibold text-[#0F4C5C] hover:underline"
                    >
                      Change
                    </button>
                  </div>
                  {selectedHotel ? (
                    <div className="mt-2">
                      <h3 className="text-base font-semibold text-[#14181C]">{selectedHotel.name}</h3>
                      <p className="mt-1 text-xs text-[#4A525A]">
                        {selectedHotel.neighborhood} · {selectedHotel.category} · {selectedHotel.nights} nights
                      </p>
                      <p className="mt-3 font-mono text-lg font-medium text-[#0F4C5C] tabular-nums">
                        {formatCurrency(selectedHotel.totalEstimatedPrice, currency)}{' '}
                        <span className="font-sans text-xs font-normal text-[#6C737A]">
                          ({formatCurrency(selectedHotel.pricePerNight, currency)} / night)
                        </span>
                      </p>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-[#6C737A]">
                      {isRunning ? 'Researching neighborhood hotels…' : 'No accommodation selected yet.'}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {/* Tab: Flights */}
          {activeTab === 'flights' ? (
            <section className="space-y-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-2xl font-medium text-[#14181C]">Flight Options</h2>
                <p className="text-xs text-[#6C737A]">{state.flightProviderUsed}</p>
              </div>

              {state.flights.length === 0 ? (
                <div className="rounded-xl border border-[#E4E2DC] bg-white p-8 text-center text-sm text-[#6C737A]">
                  {isRunning ? 'Flight Research Agent is checking routes and estimated fares…' : 'No flight options recorded.'}
                </div>
              ) : (
                <div className="space-y-4">
                  {state.flights.map((flight) => {
                    const isSelected = flight.id === selectedFlight?.id;
                    return (
                      <div
                        key={flight.id}
                        className={`rounded-xl border bg-white p-5 transition-colors ${
                          isSelected ? 'border-[#0F4C5C] bg-[#EEF5F7]/30' : 'border-[#E4E2DC]'
                        }`}
                      >
                        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                          <div>
                            <p className="text-xs text-[#6C737A]">
                              {flight.recommended ? 'Recommended match · ' : ''}
                              {flight.cabinClass} · {flight.stops}
                            </p>
                            <h3 className="mt-1 text-base font-semibold text-[#14181C]">
                              {flight.airline} <span className="font-mono text-sm font-normal text-[#4A525A]">{flight.flightNumber}</span>
                            </h3>
                            <p className="mt-1 font-mono text-xs text-[#4A525A] tabular-nums">
                              {flight.originAirport} {flight.departureTime} → {flight.destinationAirport} {flight.arrivalTime} · {flight.duration}
                            </p>
                            <p className="mt-2 text-xs text-[#4A525A]">{flight.bookingTip}</p>
                          </div>

                          <div className="flex flex-row items-center justify-between gap-4 sm:flex-col sm:items-end shrink-0">
                            <div className="text-left sm:text-right">
                              <p className="font-mono text-lg font-medium text-[#14181C] tabular-nums">
                                {formatCurrency(flight.estimatedTotalPrice, currency)}
                              </p>
                              <p className="text-[11px] text-[#6C737A] tabular-nums">
                                {formatCurrency(flight.estimatedPricePerPerson, currency)} / traveler
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onSelectFlight(flight.id)}
                              disabled={isSelected}
                              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                                isSelected
                                  ? 'bg-[#15803D]/10 text-[#15803D]'
                                  : 'bg-[#0F4C5C] text-white hover:bg-[#0B3A47]'
                              }`}
                            >
                              {isSelected ? (
                                <>
                                  <Check className="h-3.5 w-3.5" /> Selected
                                </>
                              ) : (
                                'Select flight'
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {state.flightSources.length > 0 ? (
                <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
                  <p className="text-xs font-semibold text-[#14181C]">Grounded research sources</p>
                  <ul className="mt-2.5 space-y-1.5">
                    {state.flightSources.map((src, i) => (
                      <li key={i}>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-[#0F4C5C] hover:underline"
                        >
                          {src.title}
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Tab: Hotels */}
          {activeTab === 'hotels' ? (
            <section className="space-y-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-2xl font-medium text-[#14181C]">Accommodation Options</h2>
                <p className="text-xs text-[#6C737A]">{state.hotelProviderUsed}</p>
              </div>

              {state.hotels.length === 0 ? (
                <div className="rounded-xl border border-[#E4E2DC] bg-white p-8 text-center text-sm text-[#6C737A]">
                  {isRunning ? 'Hotel Research Agent is evaluating neighborhoods and rates…' : 'No accommodation options recorded.'}
                </div>
              ) : (
                <div className="space-y-4">
                  {state.hotels.map((hotel) => {
                    const isSelected = hotel.id === selectedHotel?.id;
                    return (
                      <div
                        key={hotel.id}
                        className={`rounded-xl border bg-white p-5 transition-colors ${
                          isSelected ? 'border-[#0F4C5C] bg-[#EEF5F7]/30' : 'border-[#E4E2DC]'
                        }`}
                      >
                        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                          <div className="min-w-0 flex-1">
                            <p className="text-xs text-[#6C737A]">
                              {hotel.recommended ? 'Top match · ' : ''}
                              {hotel.neighborhood} · {hotel.category} · {hotel.ratingNote}
                            </p>
                            <h3 className="mt-1 font-display text-xl font-medium text-[#14181C]">
                              {hotel.name}
                            </h3>
                            <p className="mt-2 text-sm leading-relaxed text-[#4A525A]">{hotel.whyItFits}</p>
                            {hotel.highlights.length > 0 ? (
                              <p className="mt-2.5 text-xs text-[#14181C]">
                                {hotel.highlights.join(' · ')}
                              </p>
                            ) : null}
                            <p className="mt-2 text-xs text-[#6C737A]">Note: {hotel.caveat}</p>
                          </div>

                          <div className="flex flex-row items-center justify-between gap-4 sm:flex-col sm:items-end shrink-0">
                            <div className="text-left sm:text-right">
                              <p className="font-mono text-lg font-medium text-[#14181C] tabular-nums">
                                {formatCurrency(hotel.totalEstimatedPrice, currency)}
                              </p>
                              <p className="text-[11px] text-[#6C737A] tabular-nums">
                                {formatCurrency(hotel.pricePerNight, currency)} / night · {hotel.nights} nights
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onSelectHotel(hotel.id)}
                              disabled={isSelected}
                              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                                isSelected
                                  ? 'bg-[#15803D]/10 text-[#15803D]'
                                  : 'bg-[#0F4C5C] text-white hover:bg-[#0B3A47]'
                              }`}
                            >
                              {isSelected ? (
                                <>
                                  <Check className="h-3.5 w-3.5" /> Selected
                                </>
                              ) : (
                                'Select stay'
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {state.hotelSources.length > 0 ? (
                <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
                  <p className="text-xs font-semibold text-[#14181C]">Grounded research sources</p>
                  <ul className="mt-2.5 space-y-1.5">
                    {state.hotelSources.map((src, i) => (
                      <li key={i}>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-[#0F4C5C] hover:underline"
                        >
                          {src.title}
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Tab: Itinerary */}
          {activeTab === 'itinerary' ? (
            <section className="space-y-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-2xl font-medium text-[#14181C]">Day-by-Day Itinerary</h2>
                <p className="text-xs text-[#6C737A]">
                  {selectedHotel ? `Anchored near ${selectedHotel.neighborhood}` : 'Geographically clustered'}
                </p>
              </div>

              {state.itinerary.length === 0 ? (
                <div className="rounded-xl border border-[#E4E2DC] bg-white p-8 text-center text-sm text-[#6C737A]">
                  {isRunning ? 'Itinerary Planner Agent is sequencing each day…' : 'No itinerary generated yet.'}
                </div>
              ) : (
                <div className="space-y-5">
                  {state.itinerary.map((day) => (
                    <article key={day.dayNumber} className="rounded-xl border border-[#E4E2DC] bg-white p-6">
                      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#E4E2DC] pb-4">
                        <div>
                          <p className="text-xs text-[#6C737A] tabular-nums">
                            {day.dateLabel} · {day.neighborhoodFocus}
                          </p>
                          <h3 className="mt-1 font-display text-xl font-medium text-[#14181C]">
                            Day {day.dayNumber}: {day.theme}
                          </h3>
                        </div>
                        <p className="font-mono text-sm font-medium text-[#0F4C5C] tabular-nums">
                          Est. {formatCurrency(day.dailyEstimatedTotal, currency)} / day
                        </p>
                      </div>

                      <div className="mt-5 divide-y divide-[#E4E2DC]/80">
                        {day.blocks.map((block, bi) => (
                          <div key={bi} className="grid grid-cols-1 gap-2 py-4 first:pt-0 last:pb-0 sm:grid-cols-12 sm:gap-4">
                            <div className="sm:col-span-3">
                              <p className="text-xs font-semibold text-[#0F4C5C]">{block.timeOfDay}</p>
                              <p className="mt-0.5 text-xs text-[#6C737A]">
                                {block.area} · {block.durationHours}h
                              </p>
                              <p className="mt-0.5 font-mono text-[11px] text-[#6C737A] tabular-nums">
                                {block.estimatedCostPerPerson > 0
                                  ? `${formatCurrency(block.estimatedCostPerPerson, currency)} / person`
                                  : 'Free entry'}
                              </p>
                            </div>
                            <div className="sm:col-span-9">
                              <h4 className="text-sm font-semibold text-[#14181C]">{block.title}</h4>
                              <p className="mt-1 text-sm leading-relaxed text-[#4A525A]">
                                {block.description}
                              </p>
                              <p className="mt-1.5 text-xs text-[#6C737A]">Transit: {block.transitTip}</p>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[#E4E2DC] pt-4 sm:grid-cols-2">
                        <div>
                          <p className="text-xs font-semibold text-[#14181C]">Dining suggestions</p>
                          <p className="mt-1 text-xs leading-relaxed text-[#4A525A]">
                            {day.diningSuggestions.join(' · ')}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-[#14181C]">Local pacing note</p>
                          <p className="mt-1 text-xs leading-relaxed text-[#4A525A]">{day.localTip}</p>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {/* Tab: Budget */}
          {activeTab === 'budget' ? (
            <section className="space-y-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-2xl font-medium text-[#14181C]">Expense Estimate</h2>
                <p className="text-xs text-[#6C737A]">
                  Deterministic totals synced with selected flight & stay
                </p>
              </div>

              {!budget ? (
                <div className="rounded-xl border border-[#E4E2DC] bg-white p-8 text-center text-sm text-[#6C737A]">
                  {isRunning ? 'Budget Estimator Agent is calculating line items…' : 'No budget breakdown yet.'}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
                      <p className="text-xs text-[#6C737A]">Estimated grand total</p>
                      <p className="mt-1 font-mono text-2xl font-medium text-[#14181C] tabular-nums">
                        {formatCurrency(budget.estimatedGrandTotal, currency)}
                      </p>
                      <p className="mt-1 text-xs text-[#6C737A] tabular-nums">
                        Target {formatCurrency(budget.targetBudget, currency)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
                      <p className="text-xs text-[#6C737A]">Variance vs. target</p>
                      <p
                        className={`mt-1 font-mono text-2xl font-medium tabular-nums ${
                          budget.variance >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {budget.variance >= 0 ? '+' : ''}
                        {formatCurrency(budget.variance, currency)}
                      </p>
                      <p className="mt-1 text-xs text-[#6C737A]">
                        {budget.variance >= 0 ? 'Remaining headroom' : 'Above target ceiling'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
                      <p className="text-xs text-[#6C737A]">Average per day</p>
                      <p className="mt-1 font-mono text-2xl font-medium text-[#14181C] tabular-nums">
                        {formatCurrency(budget.perDayTotal, currency)}
                      </p>
                      <p className="mt-1 text-xs text-[#6C737A] tabular-nums">
                        {formatCurrency(budget.perPersonTotal, currency)} / traveler total
                      </p>
                    </div>
                  </div>

                  {/* Chart */}
                  <div className="rounded-xl border border-[#E4E2DC] bg-white p-6">
                    <h3 className="text-sm font-semibold text-[#14181C]">Allocation by Category ({currency})</h3>
                    <div className="mt-4 h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={budget.lineItems}
                          layout="vertical"
                          margin={{ top: 4, right: 24, left: 20, bottom: 4 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#E4E2DC" horizontal={false} />
                          <XAxis
                            type="number"
                            tick={{ fill: '#6C737A', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                            axisLine={{ stroke: '#E4E2DC' }}
                          />
                          <YAxis
                            dataKey="category"
                            type="category"
                            width={145}
                            tick={{ fill: '#14181C', fontSize: 12 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            formatter={(value: unknown) => [formatCurrency(Number(value), currency), 'Estimated']}
                            contentStyle={{
                              backgroundColor: '#FFFFFF',
                              borderColor: '#E4E2DC',
                              borderRadius: '8px',
                              fontSize: '12px',
                            }}
                          />
                          <Bar dataKey="estimatedTotal" radius={[0, 6, 6, 0]}>
                            {budget.lineItems.map((_entry, index) => (
                              <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Itemized Table */}
                  <div className="overflow-hidden rounded-xl border border-[#E4E2DC] bg-white">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-[#E4E2DC] bg-[#F3F2EE]/60 text-xs font-medium text-[#4A525A]">
                          <tr>
                            <th className="px-5 py-3">Category</th>
                            <th className="px-5 py-3">Notes</th>
                            <th className="px-5 py-3 text-right">Share</th>
                            <th className="px-5 py-3 text-right">Per person</th>
                            <th className="px-5 py-3 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E4E2DC]">
                          {budget.lineItems.map((item) => (
                            <tr key={item.category} className="hover:bg-[#FAF9F7]">
                              <td className="px-5 py-3.5 font-medium text-[#14181C] whitespace-nowrap">
                                {item.category}
                              </td>
                              <td className="px-5 py-3.5 text-xs text-[#4A525A]">{item.notes}</td>
                              <td className="px-5 py-3.5 text-right font-mono text-xs text-[#6C737A] tabular-nums">
                                {item.percentOfTotal}%
                              </td>
                              <td className="px-5 py-3.5 text-right font-mono text-xs text-[#4A525A] tabular-nums">
                                {formatCurrency(item.perPerson, currency)}
                              </td>
                              <td className="px-5 py-3.5 text-right font-mono text-sm font-medium text-[#14181C] tabular-nums">
                                {formatCurrency(item.estimatedTotal, currency)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {budget.savingsSuggestions.length > 0 ? (
                    <div className="rounded-xl border border-[#E4E2DC] bg-white p-6">
                      <h3 className="font-display text-lg font-medium text-[#14181C]">
                        Optimization Suggestions
                      </h3>
                      <ul className="mt-3 space-y-2 text-sm text-[#4A525A]">
                        {budget.savingsSuggestions.map((tip, idx) => (
                          <li key={idx}>— {tip}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </>
              )}
            </section>
          ) : null}

          {/* Tab: Advisory */}
          {activeTab === 'advisory' ? (
            <section className="space-y-5">
              <h2 className="font-display text-2xl font-medium text-[#14181C]">
                Travel Recommendations & Governance
              </h2>
              {!state.advisory ? (
                <div className="rounded-xl border border-[#E4E2DC] bg-white p-8 text-center text-sm text-[#6C737A]">
                  {isRunning ? 'Advisory & Ethics Agent is finalizing guidance…' : 'No advisory notes generated yet.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
                    <h3 className="font-display text-lg font-medium text-[#14181C]">Top recommendations</h3>
                    <ul className="mt-3 space-y-2 text-sm text-[#4A525A]">
                      {state.advisory.topRecommendations.map((item, i) => (
                        <li key={i}>— {item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
                    <h3 className="font-display text-lg font-medium text-[#14181C]">Entry & logistics</h3>
                    <ul className="mt-3 space-y-2 text-sm text-[#4A525A]">
                      {state.advisory.entryAndLogistics.map((item, i) => (
                        <li key={i}>— {item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
                    <h3 className="font-display text-lg font-medium text-[#14181C]">Packing essentials</h3>
                    <ul className="mt-3 space-y-2 text-sm text-[#4A525A]">
                      {state.advisory.packingChecklist.map((item, i) => (
                        <li key={i}>— {item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-[#E4E2DC] bg-white p-5">
                    <h3 className="font-display text-lg font-medium text-[#14181C]">Cultural etiquette</h3>
                    <ul className="mt-3 space-y-2 text-sm text-[#4A525A]">
                      {state.advisory.culturalEtiquette.map((item, i) => (
                        <li key={i}>— {item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-[#E4E2DC] bg-white p-5 md:col-span-2">
                    <h3 className="font-display text-lg font-medium text-[#14181C]">Sustainability & traveler safety</h3>
                    <ul className="mt-3 space-y-2 text-sm text-[#4A525A]">
                      {state.advisory.sustainabilityAndSafety.map((item, i) => (
                        <li key={i}>— {item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-[#0F4C5C]/25 bg-[#EEF5F7]/50 p-5 md:col-span-2">
                    <div className="flex items-center gap-2 text-[#0F4C5C]">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <h3 className="text-sm font-semibold">AI Transparency & Verification Notes</h3>
                    </div>
                    <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#4A525A]">
                      {state.advisory.aiTransparencyNotes.map((item, i) => (
                        <li key={i}>— {item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </section>
          ) : null}

          {/* Session Continuation / Refinement Composer */}
          <section className="mt-8 rounded-xl border border-[#E4E2DC] bg-white p-5 print:hidden">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-medium text-[#14181C]">
                Continue this planning session
              </h2>
              <span className="font-mono text-[11px] text-[#6C737A]">
                Checkpoint v{thread.checkpoints.length} · Thread {thread.threadId}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#4A525A]">
              Ask for adjustments and the router re-runs only the affected agents while preserving unaffected checkpoints.
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              {QUICK_REFINEMENTS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setRefineInput(suggestion)}
                  className="rounded-md border border-[#E4E2DC] bg-[#FAF9F7] px-2.5 py-1 text-xs text-[#4A525A] transition-colors hover:border-[#0F4C5C]/40 hover:text-[#14181C]"
                >
                  {suggestion}
                </button>
              ))}
            </div>

            <form onSubmit={handleRefineSubmit} className="mt-3 flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={refineInput}
                onChange={(e) => setRefineInput(e.target.value)}
                disabled={isRunning}
                placeholder="e.g., Swap to a quieter neighborhood hotel and recalculate the budget…"
                className="flex-1 rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] px-3.5 py-2.5 text-sm text-[#14181C] placeholder:text-[#6C737A] focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={isRunning || refineInput.trim().length < 5}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F4C5C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0B3A47] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
                {isRunning ? 'Updating…' : 'Refine Plan'}
              </button>
            </form>

            {thread.messages.length > 0 ? (
              <div className="mt-4 space-y-2 border-t border-[#E4E2DC] pt-4">
                <p className="text-[11px] font-medium text-[#6C737A]">Session history</p>
                {thread.messages.slice(-4).map((msg) => (
                  <div key={msg.id} className="text-xs leading-relaxed">
                    <span className="font-semibold text-[#14181C]">
                      {msg.role === 'user' ? 'Traveler: ' : 'TripMate: '}
                    </span>
                    <span className="text-[#4A525A]">{msg.content}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}
