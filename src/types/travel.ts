export type AgentNodeName =
  | 'intake_parser'
  | 'flight_agent'
  | 'hotel_agent'
  | 'itinerary_agent'
  | 'budget_agent'
  | 'advisor_agent';

export type NodeStatus = 'pending' | 'running' | 'completed' | 'skipped' | 'error';

export interface GroundingSource {
  title: string;
  url: string;
  domain?: string;
}

export interface ParsedTripRequest {
  rawPrompt: string;
  tripTitle: string;
  origin: string;
  destination: string;
  departureDate: string;
  returnDate: string;
  durationDays: number;
  travelers: number;
  budgetTotal: number;
  currency: string;
  travelStyle: string;
  accommodationPreference: string;
  interests: string[];
  constraints: string[];
  assumptionsMade: string[];
}

export interface FlightOption {
  id: string;
  airline: string;
  flightNumber: string;
  originAirport: string;
  destinationAirport: string;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  stops: string;
  cabinClass: string;
  estimatedPricePerPerson: number;
  estimatedTotalPrice: number;
  currency: string;
  sourceLabel: string;
  bookingTip: string;
  recommended: boolean;
}

export interface HotelOption {
  id: string;
  name: string;
  neighborhood: string;
  category: string;
  ratingNote: string;
  pricePerNight: number;
  nights: number;
  totalEstimatedPrice: number;
  currency: string;
  highlights: string[];
  whyItFits: string;
  caveat: string;
  recommended: boolean;
}

export interface ItineraryBlock {
  timeOfDay: 'Morning' | 'Afternoon' | 'Evening';
  title: string;
  area: string;
  description: string;
  estimatedCostPerPerson: number;
  durationHours: number;
  transitTip: string;
}

export interface ItineraryDay {
  dayNumber: number;
  dateLabel: string;
  theme: string;
  neighborhoodFocus: string;
  blocks: ItineraryBlock[];
  diningSuggestions: string[];
  localTip: string;
  dailyEstimatedTotal: number;
}

export interface BudgetLineItem {
  category: string;
  estimatedTotal: number;
  perPerson: number;
  percentOfTotal: number;
  notes: string;
}

export interface BudgetEstimate {
  currency: string;
  targetBudget: number;
  estimatedGrandTotal: number;
  perPersonTotal: number;
  perDayTotal: number;
  variance: number;
  status: 'within_budget' | 'near_limit' | 'over_budget';
  lineItems: BudgetLineItem[];
  savingsSuggestions: string[];
}

export interface TravelAdvisory {
  executiveSummary: string;
  topRecommendations: string[];
  packingChecklist: string[];
  entryAndLogistics: string[];
  culturalEtiquette: string[];
  sustainabilityAndSafety: string[];
  aiTransparencyNotes: string[];
}

export interface AgentNodeTrace {
  node: AgentNodeName;
  label: string;
  status: NodeStatus;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  summary?: string;
  sourcesCount?: number;
  dataSourceUsed?: string;
  error?: string;
}

export interface TravelState {
  request: ParsedTripRequest | null;
  flights: FlightOption[];
  selectedFlightId: string | null;
  flightSources: GroundingSource[];
  flightProviderUsed: string;
  hotels: HotelOption[];
  selectedHotelId: string | null;
  hotelSources: GroundingSource[];
  hotelProviderUsed: string;
  itinerary: ItineraryDay[];
  budget: BudgetEstimate | null;
  advisory: TravelAdvisory | null;
}

export interface WorkflowCheckpoint {
  checkpointId: string;
  threadId: string;
  version: number;
  node: AgentNodeName | 'user_refinement' | 'selection_update';
  note: string;
  createdAt: string;
  stateSnapshot: TravelState;
}

export interface ThreadMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  nodesExecuted?: AgentNodeName[];
}

export interface TravelThread {
  threadId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  status: 'running' | 'completed' | 'error';
  errorMessage?: string;
  state: TravelState;
  traces: AgentNodeTrace[];
  messages: ThreadMessage[];
  checkpoints: WorkflowCheckpoint[];
}

export interface ThreadSummary {
  threadId: string;
  title: string;
  origin: string;
  destination: string;
  durationDays: number;
  travelers: number;
  budgetTotal: number;
  estimatedGrandTotal: number;
  currency: string;
  status: 'running' | 'completed' | 'error';
  checkpointCount: number;
  createdAt: string;
  updatedAt: string;
}

export type StreamEvent =
  | {
      type: 'thread_initialized';
      threadId: string;
      title: string;
      timestamp: string;
      traces: AgentNodeTrace[];
    }
  | {
      type: 'node_started';
      threadId: string;
      node: AgentNodeName;
      label: string;
      timestamp: string;
    }
  | {
      type: 'node_completed';
      threadId: string;
      node: AgentNodeName;
      label: string;
      durationMs: number;
      summary: string;
      dataSourceUsed?: string;
      sourcesCount?: number;
      state: TravelState;
      checkpoint: WorkflowCheckpoint;
      timestamp: string;
    }
  | {
      type: 'node_skipped';
      threadId: string;
      node: AgentNodeName;
      reason: string;
      timestamp: string;
    }
  | {
      type: 'workflow_complete';
      threadId: string;
      thread: TravelThread;
      timestamp: string;
    }
  | {
      type: 'workflow_error';
      threadId: string;
      node?: AgentNodeName;
      message: string;
      timestamp: string;
    };

export interface CurriculumBlueprintFile {
  id: string;
  filename: string;
  objectiveNumber: number;
  title: string;
  language: string;
  description: string;
  code: string;
}
