import type {
  AgentNodeName,
  AgentNodeTrace,
  BudgetEstimate,
  FlightOption,
  GroundingSource,
  HotelOption,
  ItineraryDay,
  ParsedTripRequest,
  StreamEvent,
  TravelAdvisory,
  TravelState,
  TravelThread,
} from '../../src/types/travel.ts';
import type { ValidatedPlanRequest } from '../lib/validators.ts';
import {
  formatGeminiError,
  runGroundedJsonInteraction,
  runStructuredInteraction,
} from '../lib/gemini.ts';
import { appendCheckpoint, saveThread } from '../lib/checkpointStore.ts';

export const GRAPH_NODE_DEFS: Array<{ node: AgentNodeName; label: string }> = [
  { node: 'intake_parser', label: 'Request Intake' },
  { node: 'flight_agent', label: 'Flight Research' },
  { node: 'hotel_agent', label: 'Hotel Research' },
  { node: 'itinerary_agent', label: 'Itinerary Planner' },
  { node: 'budget_agent', label: 'Budget Estimator' },
  { node: 'advisor_agent', label: 'Advisory & Ethics' },
];

export function createInitialTraces(): AgentNodeTrace[] {
  return GRAPH_NODE_DEFS.map((d) => ({
    node: d.node,
    label: d.label,
    status: 'pending',
  }));
}

export function createEmptyState(): TravelState {
  return {
    request: null,
    flights: [],
    selectedFlightId: null,
    flightSources: [],
    flightProviderUsed: 'Gemini + Google Search Grounding',
    hotels: [],
    selectedHotelId: null,
    hotelSources: [],
    hotelProviderUsed: 'Gemini + Google Search Grounding',
    itinerary: [],
    budget: null,
    advisory: null,
  };
}

function getNodeLabel(node: AgentNodeName): string {
  return GRAPH_NODE_DEFS.find((d) => d.node === node)?.label ?? node;
}

function setTrace(
  thread: TravelThread,
  node: AgentNodeName,
  patch: Partial<AgentNodeTrace>
): void {
  const idx = thread.traces.findIndex((t) => t.node === node);
  if (idx !== -1) {
    thread.traces[idx] = { ...thread.traces[idx], ...patch };
  }
}

async function runIntakeNode(
  input: ValidatedPlanRequest,
  priorRequest?: ParsedTripRequest | null
): Promise<ParsedTripRequest> {
  const today = new Date().toISOString().slice(0, 10);
  const overrideHints: string[] = [];
  if (input.origin) overrideHints.push(`Origin override: ${input.origin}`);
  if (input.destination) overrideHints.push(`Destination override: ${input.destination}`);
  if (input.durationDays) overrideHints.push(`Duration override: ${input.durationDays} days`);
  if (input.travelers) overrideHints.push(`Travelers override: ${input.travelers}`);
  if (input.budgetTotal) overrideHints.push(`Budget override: ${input.budgetTotal} ${input.currency || 'USD'}`);
  if (input.currency) overrideHints.push(`Currency override: ${input.currency}`);
  if (input.travelStyle) overrideHints.push(`Style override: ${input.travelStyle}`);

  const schema = {
    type: 'object',
    properties: {
      tripTitle: { type: 'string', description: 'Concise editorial title, e.g., 5 Days in Kyoto & Uji' },
      origin: { type: 'string', description: 'Origin city and country or airport code' },
      destination: { type: 'string', description: 'Primary destination city and country' },
      departureDate: { type: 'string', description: 'YYYY-MM-DD realistic upcoming departure date' },
      returnDate: { type: 'string', description: 'YYYY-MM-DD return date matching durationDays' },
      durationDays: { type: 'integer', description: 'Total trip length in days (1 to 14)' },
      travelers: { type: 'integer', description: 'Number of travelers' },
      budgetTotal: { type: 'number', description: 'Total group budget for the entire trip' },
      currency: { type: 'string', description: 'ISO 4217 code such as USD, EUR, GBP, INR, JPY' },
      travelStyle: { type: 'string', description: 'e.g., Balanced Cultural, Boutique Luxury, Budget Explorer, Family' },
      accommodationPreference: { type: 'string', description: 'e.g., Mid-range boutique hotel in walkable center' },
      interests: { type: 'array', items: { type: 'string' } },
      constraints: { type: 'array', items: { type: 'string' } },
      assumptionsMade: { type: 'array', items: { type: 'string' } },
    },
    required: [
      'tripTitle',
      'origin',
      'destination',
      'departureDate',
      'returnDate',
      'durationDays',
      'travelers',
      'budgetTotal',
      'currency',
      'travelStyle',
      'accommodationPreference',
      'interests',
      'constraints',
      'assumptionsMade',
    ],
  };

  const parsed = await runStructuredInteraction<Omit<ParsedTripRequest, 'rawPrompt'>>({
    systemInstruction: `You are the Request Intake & Validation Agent for TripMate AI.
Parse natural-language travel requests into a clean, validated, realistic travel specification.
Today's date is ${today}. If the user omits dates, pick a sensible upcoming season roughly 6 to 10 weeks from today.
If the user omits origin, assume a major reasonable international hub matching the currency or say "New York (JFK)" and explicitly record that assumption in assumptionsMade.
If the user omits budget, propose a realistic mid-range budget for the destination and group size and record it in assumptionsMade.
Never leave destination vague—pick the clearest primary city.`,
    input: [
      `User Travel Request: "${input.prompt}"`,
      overrideHints.length ? `Explicit Form Parameters:\n${overrideHints.join('\n')}` : '',
      priorRequest ? `Previous Request Context:\n${JSON.stringify(priorRequest)}` : '',
    ]
      .filter(Boolean)
      .join('\n\n'),
    schema,
    thinkingLevel: 'low',
  });

  const durationDays = Math.min(Math.max(Number(parsed.durationDays) || 5, 1), 14);
  const travelers = Math.min(Math.max(Number(parsed.travelers) || 2, 1), 12);
  const currency = input.currency || parsed.currency?.toUpperCase() || 'USD';
  const budgetTotal =
    input.budgetTotal ||
    (Number(parsed.budgetTotal) > 0 ? Math.round(Number(parsed.budgetTotal)) : 3000);

  return {
    rawPrompt: input.prompt,
    tripTitle: parsed.tripTitle || `${durationDays} Days in ${parsed.destination}`,
    origin: input.origin || parsed.origin,
    destination: input.destination || parsed.destination,
    departureDate: parsed.departureDate,
    returnDate: parsed.returnDate,
    durationDays,
    travelers,
    budgetTotal,
    currency,
    travelStyle: input.travelStyle || parsed.travelStyle || 'Balanced Cultural',
    accommodationPreference: parsed.accommodationPreference || 'Well-rated boutique or 4-star central stay',
    interests: Array.isArray(parsed.interests) ? parsed.interests.slice(0, 8) : [],
    constraints: Array.isArray(parsed.constraints) ? parsed.constraints.slice(0, 6) : [],
    assumptionsMade: Array.isArray(parsed.assumptionsMade) ? parsed.assumptionsMade.slice(0, 6) : [],
  };
}

async function fetchOptionalAviationStackNote(origin: string, destination: string): Promise<string | null> {
  const apiKey = process.env.AVIATIONSTACK_API_KEY;
  if (!apiKey) return null;
  try {
    const depCode = origin.match(/\(([A-Z]{3})\)/)?.[1];
    const arrCode = destination.match(/\(([A-Z]{3})\)/)?.[1];
    if (!depCode || !arrCode) return null;
    const url = `http://api.aviationstack.com/v1/flights?access_key=${encodeURIComponent(
      apiKey
    )}&dep_iata=${encodeURIComponent(depCode)}&arr_iata=${encodeURIComponent(arrCode)}&limit=5`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { data?: Array<Record<string, unknown>> };
    if (!Array.isArray(data.data) || data.data.length === 0) return null;
    return JSON.stringify(data.data.slice(0, 5));
  } catch {
    return null;
  }
}

async function fetchOptionalTavilyNote(query: string): Promise<{ text: string; sources: GroundingSource[] } | null> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) return null;
  try {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        max_results: 5,
        search_depth: 'basic',
      }),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      results?: Array<{ title?: string; url?: string; content?: string }>;
    };
    if (!Array.isArray(data.results) || data.results.length === 0) return null;
    const text = data.results
      .map((r) => `- ${r.title}: ${r.content} (${r.url})`)
      .join('\n');
    const sources: GroundingSource[] = data.results
      .filter((r) => r.url)
      .map((r) => ({
        title: r.title || 'Tavily result',
        url: r.url as string,
      }));
    return { text, sources };
  } catch {
    return null;
  }
}

async function runFlightNode(
  req: ParsedTripRequest,
  refinementNote?: string
): Promise<{ flights: FlightOption[]; sources: GroundingSource[]; providerUsed: string }> {
  const liveAviation = await fetchOptionalAviationStackNote(req.origin, req.destination);
  const providerUsed = liveAviation
    ? 'AviationStack Live Feed + Gemini Grounding'
    : 'Gemini + Google Search Grounding';

  const schema = {
    type: 'object',
    properties: {
      flights: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            airline: { type: 'string' },
            flightNumber: { type: 'string' },
            originAirport: { type: 'string' },
            destinationAirport: { type: 'string' },
            departureTime: { type: 'string', description: 'Local departure time e.g. 09:40' },
            arrivalTime: { type: 'string', description: 'Local arrival time e.g. 13:15 (+1)' },
            duration: { type: 'string', description: 'e.g. 8h 35m' },
            stops: { type: 'string', description: 'Nonstop or 1 stop via Hub' },
            cabinClass: { type: 'string' },
            estimatedPricePerPerson: { type: 'number', description: 'Round-trip fare per person in requested currency' },
            bookingTip: { type: 'string' },
            recommended: { type: 'boolean' },
          },
          required: [
            'id',
            'airline',
            'flightNumber',
            'originAirport',
            'destinationAirport',
            'departureTime',
            'arrivalTime',
            'duration',
            'stops',
            'cabinClass',
            'estimatedPricePerPerson',
            'bookingTip',
            'recommended',
          ],
        },
      },
    },
    required: ['flights'],
  };

  const { data, sources } = await runGroundedJsonInteraction<{ flights: Array<Record<string, unknown>> }>({
    systemInstruction: `You are the Flight Research Agent for TripMate AI.
Research real airlines, real routes, typical flight numbers/schedules, and realistic round-trip economy/premium economy fares (in ${req.currency}) for the given origin and destination.
Clearly offer 3 distinct options: one best-value/nonstop option (recommended: true), one budget-friendly option, and one comfort/schedule-flexible option.
If prices vary seasonally, use realistic grounded round-trip estimates in ${req.currency} and note the assumption in bookingTip.`,
    researchPrompt: [
      `Research round-trip flights from ${req.origin} to ${req.destination} for ${req.travelers} traveler(s), departing around ${req.departureDate} and returning around ${req.returnDate}.`,
      `Target total trip budget: ${req.budgetTotal} ${req.currency}. Travel style: ${req.travelStyle}.`,
      refinementNote ? `User refinement instruction: ${refinementNote}` : '',
      liveAviation ? `Live AviationStack schedule data:\n${liveAviation}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    extractionInstruction: `Extract exactly 3 well-structured round-trip flight options into JSON matching the schema. All prices must be per-person round-trip numbers in ${req.currency}. Mark exactly 1 option as recommended: true.`,
    schema,
  });

  const rawFlights = Array.isArray(data.flights) ? data.flights.slice(0, 4) : [];
  const flights: FlightOption[] = rawFlights.map((f, idx) => {
    const pp = Math.max(0, Math.round(Number(f.estimatedPricePerPerson) || 0));
    return {
      id: String(f.id || `flt_${idx + 1}`),
      airline: String(f.airline || 'Major Carrier'),
      flightNumber: String(f.flightNumber || 'TBD'),
      originAirport: String(f.originAirport || req.origin),
      destinationAirport: String(f.destinationAirport || req.destination),
      departureTime: String(f.departureTime || 'Morning'),
      arrivalTime: String(f.arrivalTime || 'Afternoon'),
      duration: String(f.duration || 'Varies'),
      stops: String(f.stops || '1 stop'),
      cabinClass: String(f.cabinClass || 'Economy'),
      estimatedPricePerPerson: pp,
      estimatedTotalPrice: pp * req.travelers,
      currency: req.currency,
      sourceLabel: sources[0]?.domain ? `Grounded via ${sources[0].domain}` : 'Grounded estimate',
      bookingTip: String(f.bookingTip || 'Verify live fare and baggage allowance before booking.'),
      recommended: Boolean(f.recommended),
    };
  });

  if (flights.length > 0 && !flights.some((f) => f.recommended)) {
    flights[0].recommended = true;
  }

  return { flights, sources, providerUsed };
}

async function runHotelNode(
  req: ParsedTripRequest,
  refinementNote?: string
): Promise<{ hotels: HotelOption[]; sources: GroundingSource[]; providerUsed: string }> {
  const nights = Math.max(1, req.durationDays - 1);
  const tavilyResult = await fetchOptionalTavilyNote(
    `best ${req.accommodationPreference} hotels in ${req.destination} nightly rate ${req.currency}`
  );
  const providerUsed = tavilyResult
    ? 'Tavily Search + Gemini Grounding'
    : 'Gemini + Google Search Grounding';

  const schema = {
    type: 'object',
    properties: {
      hotels: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            neighborhood: { type: 'string' },
            category: { type: 'string', description: 'e.g., Boutique Hotel, Heritage Ryokan, Value Design Stay' },
            ratingNote: { type: 'string', description: 'e.g., Widely praised (~4.6/5 across major booking guides)' },
            pricePerNight: { type: 'number', description: 'Estimated total nightly rate for the group/room(s) in requested currency' },
            highlights: { type: 'array', items: { type: 'string' } },
            whyItFits: { type: 'string' },
            caveat: { type: 'string' },
            recommended: { type: 'boolean' },
          },
          required: [
            'id',
            'name',
            'neighborhood',
            'category',
            'ratingNote',
            'pricePerNight',
            'highlights',
            'whyItFits',
            'caveat',
            'recommended',
          ],
        },
      },
    },
    required: ['hotels'],
  };

  const { data, sources } = await runGroundedJsonInteraction<{ hotels: Array<Record<string, unknown>> }>({
    systemInstruction: `You are the Hotel & Accommodation Research Agent for TripMate AI.
Identify 3 real, well-regarded hotels or stays in ${req.destination} that suit the traveler profile, neighborhood vibe, and overall budget.
Include 1 top overall match (recommended: true), 1 smart value stay, and 1 elevated/splurge boutique option.
Estimate nightly rates in ${req.currency} realistically for ${req.travelers} traveler(s) (noting if 2 rooms might be needed).`,
    researchPrompt: [
      `Find 3 real hotels in ${req.destination} for ${nights} nights (${req.departureDate} to ${req.returnDate}) for ${req.travelers} traveler(s).`,
      `Preference: ${req.accommodationPreference}. Style: ${req.travelStyle}. Total trip budget (including flights, stay, food, activities): ${req.budgetTotal} ${req.currency}.`,
      refinementNote ? `User refinement instruction: ${refinementNote}` : '',
      tavilyResult ? `Additional web research (Tavily):\n${tavilyResult.text}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    extractionInstruction: `Return 3 real hotel options as structured JSON matching the schema. Keep prices as numbers in ${req.currency}. Mark exactly 1 hotel as recommended: true.`,
    schema,
  });

  const combinedSources = [...(tavilyResult?.sources ?? []), ...sources].slice(0, 8);
  const rawHotels = Array.isArray(data.hotels) ? data.hotels.slice(0, 4) : [];
  const hotels: HotelOption[] = rawHotels.map((h, idx) => {
    const ppn = Math.max(0, Math.round(Number(h.pricePerNight) || 0));
    return {
      id: String(h.id || `htl_${idx + 1}`),
      name: String(h.name || 'Selected Property'),
      neighborhood: String(h.neighborhood || 'Central District'),
      category: String(h.category || 'Boutique Stay'),
      ratingNote: String(h.ratingNote || 'Highly rated by travelers'),
      pricePerNight: ppn,
      nights,
      totalEstimatedPrice: ppn * nights,
      currency: req.currency,
      highlights: Array.isArray(h.highlights) ? h.highlights.map(String).slice(0, 4) : [],
      whyItFits: String(h.whyItFits || 'Well-situated for your planned itinerary.'),
      caveat: String(h.caveat || 'Rates fluctuate by season; confirm cancellation terms.'),
      recommended: Boolean(h.recommended),
    };
  });

  if (hotels.length > 0 && !hotels.some((h) => h.recommended)) {
    hotels[0].recommended = true;
  }

  return { hotels, sources: combinedSources, providerUsed };
}

async function runItineraryNode(
  req: ParsedTripRequest,
  selectedFlight: FlightOption | null,
  selectedHotel: HotelOption | null,
  priorItinerary?: ItineraryDay[],
  refinementNote?: string
): Promise<ItineraryDay[]> {
  const schema = {
    type: 'object',
    properties: {
      days: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            dayNumber: { type: 'integer' },
            dateLabel: { type: 'string', description: 'e.g. Day 1 · May 14' },
            theme: { type: 'string' },
            neighborhoodFocus: { type: 'string' },
            blocks: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  timeOfDay: { type: 'string', enum: ['Morning', 'Afternoon', 'Evening'] },
                  title: { type: 'string' },
                  area: { type: 'string' },
                  description: { type: 'string' },
                  estimatedCostPerPerson: { type: 'number' },
                  durationHours: { type: 'number' },
                  transitTip: { type: 'string' },
                },
                required: [
                  'timeOfDay',
                  'title',
                  'area',
                  'description',
                  'estimatedCostPerPerson',
                  'durationHours',
                  'transitTip',
                ],
              },
            },
            diningSuggestions: { type: 'array', items: { type: 'string' } },
            localTip: { type: 'string' },
            dailyEstimatedTotal: {
              type: 'number',
              description: 'Estimated total group spend for activities, food, and local transit this day (excluding hotel & flights)',
            },
          },
          required: [
            'dayNumber',
            'dateLabel',
            'theme',
            'neighborhoodFocus',
            'blocks',
            'diningSuggestions',
            'localTip',
            'dailyEstimatedTotal',
          ],
        },
      },
    },
    required: ['days'],
  };

  const result = await runStructuredInteraction<{ days: ItineraryDay[] }>({
    systemInstruction: `You are the Itinerary Planner Agent for TripMate AI.
Craft a coherent, geographically smart, realistic day-by-day itinerary for ${req.durationDays} day(s) in ${req.destination}.
Avoid zigzagging across town—cluster attractions by neighborhood.
Anchor Day 1 arrival around the flight schedule and base departures from the selected hotel neighborhood.
Include genuine, culturally authentic local dining suggestions and practical transit tips.
Respect every interest and constraint stated by the traveler.
All currency estimates must be in ${req.currency}.`,
    input: [
      `Trip Specification: ${JSON.stringify(req)}`,
      selectedFlight ? `Selected Flight: ${selectedFlight.airline} (${selectedFlight.arrivalTime} arrival, ${selectedFlight.stops})` : '',
      selectedHotel ? `Selected Hotel Base: ${selectedHotel.name} in ${selectedHotel.neighborhood}` : '',
      refinementNote && priorItinerary?.length
        ? `Previous Itinerary to refine:\n${JSON.stringify(priorItinerary)}\n\nUser Refinement Request: "${refinementNote}"`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n'),
    schema,
    thinkingLevel: 'low',
  });

  const days = Array.isArray(result.days) ? result.days.slice(0, req.durationDays) : [];
  return days.map((d, i) => ({
    ...d,
    dayNumber: Number(d.dayNumber) || i + 1,
    blocks: Array.isArray(d.blocks) ? d.blocks.slice(0, 3) : [],
    diningSuggestions: Array.isArray(d.diningSuggestions) ? d.diningSuggestions.slice(0, 4) : [],
    dailyEstimatedTotal: Math.max(0, Math.round(Number(d.dailyEstimatedTotal) || 0)),
  }));
}

export function calculateDeterministicBudget(
  req: ParsedTripRequest,
  selectedFlight: FlightOption | null,
  selectedHotel: HotelOption | null,
  itinerary: ItineraryDay[],
  savingsSuggestions: string[] = []
): BudgetEstimate {
  const flightTotal = selectedFlight ? selectedFlight.estimatedTotalPrice : 0;
  const hotelTotal = selectedHotel ? selectedHotel.totalEstimatedPrice : 0;

  let activitiesTotal = 0;
  for (const day of itinerary) {
    const blockSum = day.blocks.reduce(
      (sum, b) => sum + (Number(b.estimatedCostPerPerson) || 0) * req.travelers,
      0
    );
    activitiesTotal += blockSum;
  }
  activitiesTotal = Math.round(activitiesTotal);

  const itineraryDayTotalSum = itinerary.reduce(
    (sum, d) => sum + (Number(d.dailyEstimatedTotal) || 0),
    0
  );

  // Separate dining and local transit out cleanly from daily totals (never double-count)
  const residualGroundTotal = Math.max(
    itineraryDayTotalSum - activitiesTotal,
    req.durationDays * req.travelers * 38
  );
  const diningTotal = Math.round(residualGroundTotal * 0.72);
  const transitTotal = Math.round(residualGroundTotal * 0.28);

  const subtotal = flightTotal + hotelTotal + activitiesTotal + diningTotal + transitTotal;
  const bufferTotal = Math.round(subtotal * 0.08);
  const grandTotal = subtotal + bufferTotal;

  const rawItems = [
    {
      category: 'Flights (Round-trip)',
      estimatedTotal: flightTotal,
      notes: selectedFlight
        ? `${selectedFlight.airline} ${selectedFlight.flightNumber} · ${req.travelers} traveler(s)`
        : 'Pending flight selection',
    },
    {
      category: 'Accommodation',
      estimatedTotal: hotelTotal,
      notes: selectedHotel
        ? `${selectedHotel.name} · ${selectedHotel.nights} night(s)`
        : 'Pending hotel selection',
    },
    {
      category: 'Dining & Cafés',
      estimatedTotal: diningTotal,
      notes: `Estimated local meals across ${req.durationDays} day(s)`,
    },
    {
      category: 'Activities & Entry',
      estimatedTotal: activitiesTotal,
      notes: 'Tours, museum admissions, and scheduled experiences',
    },
    {
      category: 'Local Transit',
      estimatedTotal: transitTotal,
      notes: 'Airport transfers, metro/rail passes, and short rides',
    },
    {
      category: 'Contingency Buffer (8%)',
      estimatedTotal: bufferTotal,
      notes: 'Taxes, city fees, tips, and minor schedule shifts',
    },
  ];

  const lineItems = rawItems.map((item) => ({
    ...item,
    perPerson: Math.round(item.estimatedTotal / Math.max(1, req.travelers)),
    percentOfTotal: grandTotal > 0 ? Math.round((item.estimatedTotal / grandTotal) * 100) : 0,
  }));

  const variance = req.budgetTotal - grandTotal;
  const status: BudgetEstimate['status'] =
    grandTotal <= req.budgetTotal * 0.96
      ? 'within_budget'
      : grandTotal <= req.budgetTotal * 1.05
      ? 'near_limit'
      : 'over_budget';

  return {
    currency: req.currency,
    targetBudget: req.budgetTotal,
    estimatedGrandTotal: grandTotal,
    perPersonTotal: Math.round(grandTotal / Math.max(1, req.travelers)),
    perDayTotal: Math.round(grandTotal / Math.max(1, req.durationDays)),
    variance,
    status,
    lineItems,
    savingsSuggestions,
  };
}

async function runBudgetNode(
  req: ParsedTripRequest,
  selectedFlight: FlightOption | null,
  selectedHotel: HotelOption | null,
  itinerary: ItineraryDay[]
): Promise<BudgetEstimate> {
  const baseBudget = calculateDeterministicBudget(req, selectedFlight, selectedHotel, itinerary);

  const schema = {
    type: 'object',
    properties: {
      savingsSuggestions: {
        type: 'array',
        items: { type: 'string' },
        description: '3 to 4 concrete, destination-specific ways to optimize spending without sacrificing quality',
      },
    },
    required: ['savingsSuggestions'],
  };

  const tips = await runStructuredInteraction<{ savingsSuggestions: string[] }>({
    systemInstruction:
      'You are the Expense & Budget Optimization Agent for TripMate AI. Provide specific, practical savings recommendations tailored to this exact destination, itinerary, and budget variance.',
    input: JSON.stringify({
      destination: req.destination,
      currency: req.currency,
      targetBudget: req.budgetTotal,
      estimatedGrandTotal: baseBudget.estimatedGrandTotal,
      status: baseBudget.status,
      breakdown: baseBudget.lineItems,
    }),
    schema,
    thinkingLevel: 'minimal',
  });

  return {
    ...baseBudget,
    savingsSuggestions: Array.isArray(tips.savingsSuggestions) ? tips.savingsSuggestions.slice(0, 4) : [],
  };
}

async function runAdvisorNode(state: TravelState): Promise<TravelAdvisory> {
  const schema = {
    type: 'object',
    properties: {
      executiveSummary: { type: 'string', description: 'Crisp 2-3 sentence overview of the completed travel plan' },
      topRecommendations: { type: 'array', items: { type: 'string' } },
      packingChecklist: { type: 'array', items: { type: 'string' } },
      entryAndLogistics: { type: 'array', items: { type: 'string' } },
      culturalEtiquette: { type: 'array', items: { type: 'string' } },
      sustainabilityAndSafety: { type: 'array', items: { type: 'string' } },
      aiTransparencyNotes: {
        type: 'array',
        items: { type: 'string' },
        description: 'Clear governance notes stating what is AI-estimated vs grounded and what travelers should verify independently',
      },
    },
    required: [
      'executiveSummary',
      'topRecommendations',
      'packingChecklist',
      'entryAndLogistics',
      'culturalEtiquette',
      'sustainabilityAndSafety',
      'aiTransparencyNotes',
    ],
  };

  const req = state.request!;
  const selectedFlight = state.flights.find((f) => f.id === state.selectedFlightId) ?? state.flights[0] ?? null;
  const selectedHotel = state.hotels.find((h) => h.id === state.selectedHotelId) ?? state.hotels[0] ?? null;

  return runStructuredInteraction<TravelAdvisory>({
    systemInstruction: `You are the Final Recommendation & Responsible AI Governance Agent for TripMate AI.
Deliver warm, practical, authoritative final guidance, including sustainability, safety, and transparent AI governance notes clarifying price estimation limits, visa verification responsibilities, and citation provenance.`,
    input: JSON.stringify({
      request: req,
      selectedFlight,
      selectedHotel,
      itineraryThemes: state.itinerary.map((d) => ({ day: d.dayNumber, theme: d.theme, area: d.neighborhoodFocus })),
      budgetStatus: state.budget?.status,
      estimatedGrandTotal: state.budget?.estimatedGrandTotal,
      targetBudget: req.budgetTotal,
      flightSourceCount: state.flightSources.length,
      hotelSourceCount: state.hotelSources.length,
    }),
    schema,
    thinkingLevel: 'low',
  });
}

export async function executeFullTravelGraph(
  thread: TravelThread,
  input: ValidatedPlanRequest,
  emit: (event: StreamEvent) => void
): Promise<TravelThread> {
  emit({
    type: 'thread_initialized',
    threadId: thread.threadId,
    title: thread.title,
    timestamp: new Date().toISOString(),
    traces: thread.traces,
  });

  let activeNode: AgentNodeName | undefined;

  try {
    // Node 1: Request Intake
    activeNode = 'intake_parser';
    let t0 = Date.now();
    setTrace(thread, activeNode, { status: 'running', startedAt: new Date().toISOString() });
    emit({ type: 'node_started', threadId: thread.threadId, node: activeNode, label: getNodeLabel(activeNode), timestamp: new Date().toISOString() });

    const req = await runIntakeNode(input);
    thread.state.request = req;
    thread.title = req.tripTitle;
    let ms = Date.now() - t0;
    setTrace(thread, activeNode, {
      status: 'completed',
      completedAt: new Date().toISOString(),
      durationMs: ms,
      summary: `${req.origin} → ${req.destination} · ${req.durationDays}d · ${req.travelers} traveler(s)`,
      dataSourceUsed: 'Gemini Structured Output (Zod Validated)',
    });
    let cp = appendCheckpoint(thread, activeNode, `Parsed trip request for ${req.destination}`);
    emit({
      type: 'node_completed',
      threadId: thread.threadId,
      node: activeNode,
      label: getNodeLabel(activeNode),
      durationMs: ms,
      summary: `${req.origin} → ${req.destination} · ${req.durationDays}d · ${req.travelers} traveler(s)`,
      dataSourceUsed: 'Gemini Structured Output (Zod Validated)',
      state: thread.state,
      checkpoint: cp,
      timestamp: new Date().toISOString(),
    });

    // Node 2: Flight Research
    activeNode = 'flight_agent';
    t0 = Date.now();
    setTrace(thread, activeNode, { status: 'running', startedAt: new Date().toISOString() });
    emit({ type: 'node_started', threadId: thread.threadId, node: activeNode, label: getNodeLabel(activeNode), timestamp: new Date().toISOString() });

    const flightResult = await runFlightNode(req);
    thread.state.flights = flightResult.flights;
    thread.state.flightSources = flightResult.sources;
    thread.state.flightProviderUsed = flightResult.providerUsed;
    thread.state.selectedFlightId =
      flightResult.flights.find((f) => f.recommended)?.id ?? flightResult.flights[0]?.id ?? null;
    ms = Date.now() - t0;
    const fltSummary = `${flightResult.flights.length} route options · ${flightResult.sources.length} cited source(s)`;
    setTrace(thread, activeNode, {
      status: 'completed',
      completedAt: new Date().toISOString(),
      durationMs: ms,
      summary: fltSummary,
      sourcesCount: flightResult.sources.length,
      dataSourceUsed: flightResult.providerUsed,
    });
    cp = appendCheckpoint(thread, activeNode, `Researched ${flightResult.flights.length} flight options`);
    emit({
      type: 'node_completed',
      threadId: thread.threadId,
      node: activeNode,
      label: getNodeLabel(activeNode),
      durationMs: ms,
      summary: fltSummary,
      dataSourceUsed: flightResult.providerUsed,
      sourcesCount: flightResult.sources.length,
      state: thread.state,
      checkpoint: cp,
      timestamp: new Date().toISOString(),
    });

    // Node 3: Hotel Research
    activeNode = 'hotel_agent';
    t0 = Date.now();
    setTrace(thread, activeNode, { status: 'running', startedAt: new Date().toISOString() });
    emit({ type: 'node_started', threadId: thread.threadId, node: activeNode, label: getNodeLabel(activeNode), timestamp: new Date().toISOString() });

    const hotelResult = await runHotelNode(req);
    thread.state.hotels = hotelResult.hotels;
    thread.state.hotelSources = hotelResult.sources;
    thread.state.hotelProviderUsed = hotelResult.providerUsed;
    thread.state.selectedHotelId =
      hotelResult.hotels.find((h) => h.recommended)?.id ?? hotelResult.hotels[0]?.id ?? null;
    ms = Date.now() - t0;
    const htlSummary = `${hotelResult.hotels.length} properties · ${hotelResult.sources.length} cited source(s)`;
    setTrace(thread, activeNode, {
      status: 'completed',
      completedAt: new Date().toISOString(),
      durationMs: ms,
      summary: htlSummary,
      sourcesCount: hotelResult.sources.length,
      dataSourceUsed: hotelResult.providerUsed,
    });
    cp = appendCheckpoint(thread, activeNode, `Researched ${hotelResult.hotels.length} hotel stays`);
    emit({
      type: 'node_completed',
      threadId: thread.threadId,
      node: activeNode,
      label: getNodeLabel(activeNode),
      durationMs: ms,
      summary: htlSummary,
      dataSourceUsed: hotelResult.providerUsed,
      sourcesCount: hotelResult.sources.length,
      state: thread.state,
      checkpoint: cp,
      timestamp: new Date().toISOString(),
    });

    // Node 4: Itinerary Planner
    activeNode = 'itinerary_agent';
    t0 = Date.now();
    setTrace(thread, activeNode, { status: 'running', startedAt: new Date().toISOString() });
    emit({ type: 'node_started', threadId: thread.threadId, node: activeNode, label: getNodeLabel(activeNode), timestamp: new Date().toISOString() });

    const selectedFlight = thread.state.flights.find((f) => f.id === thread.state.selectedFlightId) ?? null;
    const selectedHotel = thread.state.hotels.find((h) => h.id === thread.state.selectedHotelId) ?? null;
    const itinerary = await runItineraryNode(req, selectedFlight, selectedHotel);
    thread.state.itinerary = itinerary;
    ms = Date.now() - t0;
    const itinSummary = `${itinerary.length} day-by-day plans drafted`;
    setTrace(thread, activeNode, {
      status: 'completed',
      completedAt: new Date().toISOString(),
      durationMs: ms,
      summary: itinSummary,
      dataSourceUsed: 'Gemini Structured Output',
    });
    cp = appendCheckpoint(thread, activeNode, `Generated ${itinerary.length}-day itinerary`);
    emit({
      type: 'node_completed',
      threadId: thread.threadId,
      node: activeNode,
      label: getNodeLabel(activeNode),
      durationMs: ms,
      summary: itinSummary,
      dataSourceUsed: 'Gemini Structured Output',
      state: thread.state,
      checkpoint: cp,
      timestamp: new Date().toISOString(),
    });

    // Node 5: Budget Estimator
    activeNode = 'budget_agent';
    t0 = Date.now();
    setTrace(thread, activeNode, { status: 'running', startedAt: new Date().toISOString() });
    emit({ type: 'node_started', threadId: thread.threadId, node: activeNode, label: getNodeLabel(activeNode), timestamp: new Date().toISOString() });

    const budget = await runBudgetNode(req, selectedFlight, selectedHotel, itinerary);
    thread.state.budget = budget;
    ms = Date.now() - t0;
    const bgtSummary = `Est. ${budget.currency} ${budget.estimatedGrandTotal.toLocaleString()} (${budget.status.replace('_', ' ')})`;
    setTrace(thread, activeNode, {
      status: 'completed',
      completedAt: new Date().toISOString(),
      durationMs: ms,
      summary: bgtSummary,
      dataSourceUsed: 'Deterministic Calculator + Gemini Advisor',
    });
    cp = appendCheckpoint(thread, activeNode, `Calculated itemized budget: ${budget.currency} ${budget.estimatedGrandTotal}`);
    emit({
      type: 'node_completed',
      threadId: thread.threadId,
      node: activeNode,
      label: getNodeLabel(activeNode),
      durationMs: ms,
      summary: bgtSummary,
      dataSourceUsed: 'Deterministic Calculator + Gemini Advisor',
      state: thread.state,
      checkpoint: cp,
      timestamp: new Date().toISOString(),
    });

    // Node 6: Advisory & Governance
    activeNode = 'advisor_agent';
    t0 = Date.now();
    setTrace(thread, activeNode, { status: 'running', startedAt: new Date().toISOString() });
    emit({ type: 'node_started', threadId: thread.threadId, node: activeNode, label: getNodeLabel(activeNode), timestamp: new Date().toISOString() });

    const advisory = await runAdvisorNode(thread.state);
    thread.state.advisory = advisory;
    ms = Date.now() - t0;
    setTrace(thread, activeNode, {
      status: 'completed',
      completedAt: new Date().toISOString(),
      durationMs: ms,
      summary: 'Final guidance, logistics & AI transparency compiled',
      dataSourceUsed: 'Gemini Structured Output',
    });
    thread.status = 'completed';
    thread.messages.push({
      id: `msg_${Date.now()}`,
      role: 'assistant',
      content: advisory.executiveSummary,
      timestamp: new Date().toISOString(),
      nodesExecuted: GRAPH_NODE_DEFS.map((d) => d.node),
    });
    cp = appendCheckpoint(thread, activeNode, 'Completed full multi-agent travel plan');
    emit({
      type: 'node_completed',
      threadId: thread.threadId,
      node: activeNode,
      label: getNodeLabel(activeNode),
      durationMs: ms,
      summary: 'Final guidance, logistics & AI transparency compiled',
      dataSourceUsed: 'Gemini Structured Output',
      state: thread.state,
      checkpoint: cp,
      timestamp: new Date().toISOString(),
    });

    saveThread(thread);
    emit({
      type: 'workflow_complete',
      threadId: thread.threadId,
      thread,
      timestamp: new Date().toISOString(),
    });
    return thread;
  } catch (err) {
    const message = formatGeminiError(err);
    thread.status = 'error';
    thread.errorMessage = message;
    if (activeNode) {
      setTrace(thread, activeNode, {
        status: 'error',
        completedAt: new Date().toISOString(),
        error: message,
      });
    }
    saveThread(thread);
    emit({
      type: 'workflow_error',
      threadId: thread.threadId,
      node: activeNode,
      message,
      timestamp: new Date().toISOString(),
    });
    return thread;
  }
}

export async function runRefineTravelGraph(
  thread: TravelThread,
  instruction: string,
  emit: (event: StreamEvent) => void
): Promise<TravelThread> {
  if (!thread.state.request) {
    throw new Error('Cannot refine a thread without an initial parsed trip request.');
  }

  thread.status = 'running';
  thread.messages.push({
    id: `msg_u_${Date.now()}`,
    role: 'user',
    content: instruction,
    timestamp: new Date().toISOString(),
  });
  saveThread(thread);

  emit({
    type: 'thread_initialized',
    threadId: thread.threadId,
    title: thread.title,
    timestamp: new Date().toISOString(),
    traces: thread.traces,
  });

  let activeNode: AgentNodeName | undefined;

  try {
    // Route only the necessary agents (conditional edge routing, LangGraph style)
    const routerSchema = {
      type: 'object',
      properties: {
        rerunFlights: { type: 'boolean' },
        rerunHotels: { type: 'boolean' },
        rerunItinerary: { type: 'boolean' },
        rationale: { type: 'string' },
      },
      required: ['rerunFlights', 'rerunHotels', 'rerunItinerary', 'rationale'],
    };

    const routeDecision = await runStructuredInteraction<{
      rerunFlights: boolean;
      rerunHotels: boolean;
      rerunItinerary: boolean;
      rationale: string;
    }>({
      systemInstruction:
        'You are the Graph Router Agent. Decide which downstream agents must re-run based on the traveler follow-up request. Always set rerunItinerary true if dining, pace, days, activities, or hotel neighborhood change. Set rerunBudget/Advisor implicitly true afterward.',
      input: `Current trip: ${thread.state.request.tripTitle} (${thread.state.request.budgetTotal} ${thread.state.request.currency}, ${thread.state.request.durationDays} days, ${thread.state.request.travelers} travelers)\nFollow-up instruction: "${instruction}"`,
      schema: routerSchema,
      thinkingLevel: 'minimal',
    });

    const executed: AgentNodeName[] = [];

    emit({
      type: 'node_skipped',
      threadId: thread.threadId,
      node: 'intake_parser',
      reason: 'Reusing checkpointed trip specification',
      timestamp: new Date().toISOString(),
    });

    if (routeDecision.rerunFlights) {
      activeNode = 'flight_agent';
      const t0 = Date.now();
      setTrace(thread, activeNode, { status: 'running', startedAt: new Date().toISOString() });
      emit({ type: 'node_started', threadId: thread.threadId, node: activeNode, label: getNodeLabel(activeNode), timestamp: new Date().toISOString() });
      const fr = await runFlightNode(thread.state.request, instruction);
      thread.state.flights = fr.flights;
      thread.state.flightSources = fr.sources;
      thread.state.flightProviderUsed = fr.providerUsed;
      thread.state.selectedFlightId = fr.flights.find((f) => f.recommended)?.id ?? fr.flights[0]?.id ?? null;
      const ms = Date.now() - t0;
      executed.push(activeNode);
      setTrace(thread, activeNode, { status: 'completed', durationMs: ms, summary: `Updated ${fr.flights.length} flights` });
      const cp = appendCheckpoint(thread, activeNode, `Refined flights: ${instruction.slice(0, 60)}`);
      emit({
        type: 'node_completed',
        threadId: thread.threadId,
        node: activeNode,
        label: getNodeLabel(activeNode),
        durationMs: ms,
        summary: `Updated ${fr.flights.length} flights`,
        dataSourceUsed: fr.providerUsed,
        sourcesCount: fr.sources.length,
        state: thread.state,
        checkpoint: cp,
        timestamp: new Date().toISOString(),
      });
    } else {
      emit({
        type: 'node_skipped',
        threadId: thread.threadId,
        node: 'flight_agent',
        reason: 'Flights unaffected by follow-up',
        timestamp: new Date().toISOString(),
      });
    }

    if (routeDecision.rerunHotels) {
      activeNode = 'hotel_agent';
      const t0 = Date.now();
      setTrace(thread, activeNode, { status: 'running', startedAt: new Date().toISOString() });
      emit({ type: 'node_started', threadId: thread.threadId, node: activeNode, label: getNodeLabel(activeNode), timestamp: new Date().toISOString() });
      const hr = await runHotelNode(thread.state.request, instruction);
      thread.state.hotels = hr.hotels;
      thread.state.hotelSources = hr.sources;
      thread.state.hotelProviderUsed = hr.providerUsed;
      thread.state.selectedHotelId = hr.hotels.find((h) => h.recommended)?.id ?? hr.hotels[0]?.id ?? null;
      const ms = Date.now() - t0;
      executed.push(activeNode);
      setTrace(thread, activeNode, { status: 'completed', durationMs: ms, summary: `Updated ${hr.hotels.length} hotels` });
      const cp = appendCheckpoint(thread, activeNode, `Refined hotels: ${instruction.slice(0, 60)}`);
      emit({
        type: 'node_completed',
        threadId: thread.threadId,
        node: activeNode,
        label: getNodeLabel(activeNode),
        durationMs: ms,
        summary: `Updated ${hr.hotels.length} hotels`,
        dataSourceUsed: hr.providerUsed,
        sourcesCount: hr.sources.length,
        state: thread.state,
        checkpoint: cp,
        timestamp: new Date().toISOString(),
      });
    } else {
      emit({
        type: 'node_skipped',
        threadId: thread.threadId,
        node: 'hotel_agent',
        reason: 'Hotels unaffected by follow-up',
        timestamp: new Date().toISOString(),
      });
    }

    const selectedFlight = thread.state.flights.find((f) => f.id === thread.state.selectedFlightId) ?? null;
    const selectedHotel = thread.state.hotels.find((h) => h.id === thread.state.selectedHotelId) ?? null;

    if (routeDecision.rerunItinerary || routeDecision.rerunHotels) {
      activeNode = 'itinerary_agent';
      const t0 = Date.now();
      setTrace(thread, activeNode, { status: 'running', startedAt: new Date().toISOString() });
      emit({ type: 'node_started', threadId: thread.threadId, node: activeNode, label: getNodeLabel(activeNode), timestamp: new Date().toISOString() });
      const itin = await runItineraryNode(
        thread.state.request,
        selectedFlight,
        selectedHotel,
        thread.state.itinerary,
        instruction
      );
      thread.state.itinerary = itin;
      const ms = Date.now() - t0;
      executed.push(activeNode);
      setTrace(thread, activeNode, { status: 'completed', durationMs: ms, summary: `Revised ${itin.length}-day itinerary` });
      const cp = appendCheckpoint(thread, activeNode, `Refined itinerary: ${instruction.slice(0, 60)}`);
      emit({
        type: 'node_completed',
        threadId: thread.threadId,
        node: activeNode,
        label: getNodeLabel(activeNode),
        durationMs: ms,
        summary: `Revised ${itin.length}-day itinerary`,
        dataSourceUsed: 'Gemini Structured Output',
        state: thread.state,
        checkpoint: cp,
        timestamp: new Date().toISOString(),
      });
    } else {
      emit({
        type: 'node_skipped',
        threadId: thread.threadId,
        node: 'itinerary_agent',
        reason: 'Itinerary kept from checkpoint',
        timestamp: new Date().toISOString(),
      });
    }

    // Always recalculate budget & refresh advisory
    activeNode = 'budget_agent';
    let t0 = Date.now();
    setTrace(thread, activeNode, { status: 'running', startedAt: new Date().toISOString() });
    emit({ type: 'node_started', threadId: thread.threadId, node: activeNode, label: getNodeLabel(activeNode), timestamp: new Date().toISOString() });
    const budget = await runBudgetNode(thread.state.request, selectedFlight, selectedHotel, thread.state.itinerary);
    thread.state.budget = budget;
    let ms = Date.now() - t0;
    executed.push(activeNode);
    setTrace(thread, activeNode, {
      status: 'completed',
      durationMs: ms,
      summary: `Recalculated: ${budget.currency} ${budget.estimatedGrandTotal.toLocaleString()}`,
    });
    let cp = appendCheckpoint(thread, activeNode, `Budget recalculated after refinement`);
    emit({
      type: 'node_completed',
      threadId: thread.threadId,
      node: activeNode,
      label: getNodeLabel(activeNode),
      durationMs: ms,
      summary: `Recalculated: ${budget.currency} ${budget.estimatedGrandTotal.toLocaleString()}`,
      dataSourceUsed: 'Deterministic Calculator + Gemini Advisor',
      state: thread.state,
      checkpoint: cp,
      timestamp: new Date().toISOString(),
    });

    activeNode = 'advisor_agent';
    t0 = Date.now();
    setTrace(thread, activeNode, { status: 'running', startedAt: new Date().toISOString() });
    emit({ type: 'node_started', threadId: thread.threadId, node: activeNode, label: getNodeLabel(activeNode), timestamp: new Date().toISOString() });
    const advisory = await runAdvisorNode(thread.state);
    thread.state.advisory = advisory;
    ms = Date.now() - t0;
    executed.push(activeNode);
    setTrace(thread, activeNode, { status: 'completed', durationMs: ms, summary: 'Updated summary & guidance' });
    thread.status = 'completed';
    thread.messages.push({
      id: `msg_a_${Date.now()}`,
      role: 'assistant',
      content: `${routeDecision.rationale} ${advisory.executiveSummary}`,
      timestamp: new Date().toISOString(),
      nodesExecuted: executed,
    });
    cp = appendCheckpoint(thread, 'user_refinement', `Session continued: ${instruction.slice(0, 60)}`);
    emit({
      type: 'node_completed',
      threadId: thread.threadId,
      node: activeNode,
      label: getNodeLabel(activeNode),
      durationMs: ms,
      summary: 'Updated summary & guidance',
      dataSourceUsed: 'Gemini Structured Output',
      state: thread.state,
      checkpoint: cp,
      timestamp: new Date().toISOString(),
    });

    saveThread(thread);
    emit({
      type: 'workflow_complete',
      threadId: thread.threadId,
      thread,
      timestamp: new Date().toISOString(),
    });
    return thread;
  } catch (err) {
    const message = formatGeminiError(err);
    thread.status = 'error';
    thread.errorMessage = message;
    if (activeNode) {
      setTrace(thread, activeNode, { status: 'error', error: message });
    }
    saveThread(thread);
    emit({
      type: 'workflow_error',
      threadId: thread.threadId,
      node: activeNode,
      message,
      timestamp: new Date().toISOString(),
    });
    return thread;
  }
}

export function recomputeBudgetForSelection(thread: TravelThread): TravelThread {
  if (!thread.state.request) return thread;
  const selectedFlight = thread.state.flights.find((f) => f.id === thread.state.selectedFlightId) ?? null;
  const selectedHotel = thread.state.hotels.find((h) => h.id === thread.state.selectedHotelId) ?? null;
  const existingSuggestions = thread.state.budget?.savingsSuggestions ?? [];
  thread.state.budget = calculateDeterministicBudget(
    thread.state.request,
    selectedFlight,
    selectedHotel,
    thread.state.itinerary,
    existingSuggestions
  );
  appendCheckpoint(thread, 'selection_update', 'Updated selected flight/hotel and recalculated budget');
  return thread;
}
