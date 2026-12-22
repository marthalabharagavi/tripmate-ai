import { useState, type FormEvent } from 'react';
import { ArrowRight, SlidersHorizontal } from 'lucide-react';
import { DestinationImage } from './DestinationImage';
import { EDITORIAL_IMAGES, SAMPLE_PROMPTS, type SamplePrompt } from '../utils/format';

export interface PlanSubmitPayload {
  prompt: string;
  origin?: string;
  destination?: string;
  durationDays?: number;
  travelers?: number;
  budgetTotal?: number;
  currency?: 'USD' | 'EUR' | 'GBP' | 'INR' | 'JPY' | 'CAD' | 'AUD';
  travelStyle?: string;
}

interface PlannerHeroProps {
  isRunning: boolean;
  errorMessage: string | null;
  onSubmit: (payload: PlanSubmitPayload) => void;
}

const CAPABILITY_STEPS = [
  {
    index: '01',
    title: 'Request Parsing',
    body: 'Transforms free-form travel intent into a validated itinerary specification and budget cap.',
  },
  {
    index: '02',
    title: 'Flight & Stay Research',
    body: 'Grounds routes, airline schedules, and neighborhood accommodations in live web search citations.',
  },
  {
    index: '03',
    title: 'Day-by-Day Planning',
    body: 'Clusters attractions geographically with morning, afternoon, evening dining, and transit notes.',
  },
  {
    index: '04',
    title: 'Budget & Checkpoints',
    body: 'Reconciles itemized fares against your ceiling and saves every step to a resumable thread.',
  },
];

export function PlannerHero({ isRunning, errorMessage, onSubmit }: PlannerHeroProps) {
  const [prompt, setPrompt] = useState(
    'Plan a 5-day cultural trip to Kyoto, Japan for 2 travelers from San Francisco (SFO) with a $3,600 USD budget. We enjoy quiet morning temples, tea houses, local ramen, and a walkable boutique stay.'
  );
  const [showOptions, setShowOptions] = useState(false);
  const [origin, setOrigin] = useState('');
  const [durationDays, setDurationDays] = useState('');
  const [travelers, setTravelers] = useState('');
  const [budgetTotal, setBudgetTotal] = useState('');
  const [currency, setCurrency] = useState<'USD' | 'EUR' | 'GBP' | 'INR' | 'JPY' | 'CAD' | 'AUD'>('USD');
  const [travelStyle, setTravelStyle] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = prompt.trim();
    if (cleaned.length < 10) {
      setValidationError('Describe your trip in at least 10 characters so the agents have enough context.');
      return;
    }
    setValidationError(null);
    onSubmit({
      prompt: cleaned,
      origin: origin.trim() || undefined,
      durationDays: durationDays ? Number(durationDays) : undefined,
      travelers: travelers ? Number(travelers) : undefined,
      budgetTotal: budgetTotal ? Number(budgetTotal) : undefined,
      currency: showOptions ? currency : undefined,
      travelStyle: travelStyle.trim() || undefined,
    });
  };

  const applySample = (sample: SamplePrompt) => {
    setPrompt(sample.prompt);
    setOrigin(sample.origin);
    setDurationDays(String(sample.durationDays));
    setTravelers(String(sample.travelers));
    setBudgetTotal(String(sample.budgetTotal));
    setCurrency(sample.currency);
    setTravelStyle(sample.travelStyle);
    setValidationError(null);
  };

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-10 lg:px-10 lg:py-14">
      {/* Asymmetric Editorial Hero Split */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch lg:gap-10">
        <div className="flex flex-col justify-between lg:col-span-7">
          <div>
            <p className="text-xs font-medium tracking-wide text-[#0F4C5C]">
              Multi-agent travel planning studio
            </p>
            <h1 className="mt-3 font-display text-[clamp(2.25rem,3.8vw,3.5rem)] font-medium leading-[1.08] tracking-tight text-[#14181C] [text-wrap:balance]">
              From a single sentence to a complete journey.
            </h1>
            <p className="mt-4 max-w-[60ch] text-[15px] leading-relaxed text-[#4A525A]">
              Describe where you want to go, how long you have, and what matters most. TripMate coordinates six specialized AI agents to research flights, stays, day-by-day plans, expenses, and practical advice—saved as a resumable thread at every step.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="mt-8 rounded-xl border border-[#E4E2DC] bg-white p-5 sm:p-6"
          >
            <label htmlFor="trip-prompt" className="block text-xs font-semibold text-[#14181C]">
              Describe your trip
            </label>
            <textarea
              id="trip-prompt"
              value={prompt}
              onChange={(e) => {
                setPrompt(e.target.value);
                if (validationError) setValidationError(null);
              }}
              rows={4}
              placeholder="e.g., Plan a 4-day getaway to Lisbon from London for 2 adults under €2,400 focused on architecture, seafood, and a quiet central hotel..."
              className="mt-2 w-full resize-none rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] px-3.5 py-3 text-sm leading-relaxed text-[#14181C] placeholder:text-[#6C737A] focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
            />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowOptions((prev) => !prev)}
                className="inline-flex items-center gap-2 text-xs font-medium text-[#4A525A] transition-colors hover:text-[#14181C] whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {showOptions ? 'Hide trip parameters' : 'Optional parameters'}
              </button>

              <button
                type="submit"
                disabled={isRunning}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F4C5C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0B3A47] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {isRunning ? 'Planning trip…' : 'Plan Trip'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            {showOptions ? (
              <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#E4E2DC] pt-4 sm:grid-cols-3">
                <label className="block">
                  <span className="text-[11px] font-medium text-[#4A525A]">Origin city</span>
                  <input
                    type="text"
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                    placeholder="San Francisco (SFO)"
                    className="mt-1 w-full rounded-md border border-[#E4E2DC] bg-[#FAF9F7] px-2.5 py-1.5 text-xs text-[#14181C] focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-medium text-[#4A525A]">Days</span>
                  <input
                    type="number"
                    min={1}
                    max={21}
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                    placeholder="5"
                    className="mt-1 w-full rounded-md border border-[#E4E2DC] bg-[#FAF9F7] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#14181C] focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-medium text-[#4A525A]">Travelers</span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={travelers}
                    onChange={(e) => setTravelers(e.target.value)}
                    placeholder="2"
                    className="mt-1 w-full rounded-md border border-[#E4E2DC] bg-[#FAF9F7] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#14181C] focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-medium text-[#4A525A]">Budget cap</span>
                  <input
                    type="number"
                    min={100}
                    value={budgetTotal}
                    onChange={(e) => setBudgetTotal(e.target.value)}
                    placeholder="3600"
                    className="mt-1 w-full rounded-md border border-[#E4E2DC] bg-[#FAF9F7] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#14181C] focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-medium text-[#4A525A]">Currency</span>
                  <select
                    value={currency}
                    onChange={(e) =>
                      setCurrency(e.target.value as 'USD' | 'EUR' | 'GBP' | 'INR' | 'JPY' | 'CAD' | 'AUD')
                    }
                    className="mt-1 w-full rounded-md border border-[#E4E2DC] bg-[#FAF9F7] px-2.5 py-1.5 text-xs text-[#14181C] focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
                  >
                    {['USD', 'EUR', 'GBP', 'INR', 'JPY', 'CAD', 'AUD'].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-[11px] font-medium text-[#4A525A]">Travel style</span>
                  <input
                    type="text"
                    value={travelStyle}
                    onChange={(e) => setTravelStyle(e.target.value)}
                    placeholder="Balanced Cultural"
                    className="mt-1 w-full rounded-md border border-[#E4E2DC] bg-[#FAF9F7] px-2.5 py-1.5 text-xs text-[#14181C] focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
                  />
                </label>
              </div>
            ) : null}

            {validationError ? (
              <p className="mt-3 text-xs font-medium text-[#B91C1C]" role="alert">
                {validationError}
              </p>
            ) : null}
            {errorMessage ? (
              <div
                className="mt-3 rounded-lg border border-[#B91C1C]/25 bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]"
                role="alert"
              >
                {errorMessage}
              </div>
            ) : null}
          </form>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-[#E4E2DC] bg-[#E4E2DC]/40 lg:col-span-5">
          <DestinationImage
            src={EDITORIAL_IMAGES.heroCoastal}
            alt="Sunlit limestone terrace overlooking a tranquil teal coastline"
            caption="TripMate Editorial Dispatch"
            className="h-[320px] w-full object-cover sm:h-[400px] lg:h-full"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent p-6 text-white">
            <p className="text-xs font-medium text-white/85">Grounded multi-agent synthesis</p>
            <p className="mt-1 font-display text-lg font-medium leading-snug">
              Flights, neighborhood stays, schedules, and costs united in a single state graph.
            </p>
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column Capability Strip */}
      <section className="mt-12 grid grid-cols-1 gap-6 border-y border-[#E4E2DC] py-8 sm:grid-cols-2 lg:grid-cols-4">
        {CAPABILITY_STEPS.map((step) => (
          <div key={step.index} className="space-y-2">
            <p className="font-mono text-xs text-[#0F4C5C] tabular-nums">{step.index}</p>
            <h2 className="font-display text-lg font-medium text-[#14181C]">{step.title}</h2>
            <p className="text-sm leading-relaxed text-[#4A525A]">{step.body}</p>
          </div>
        ))}
      </section>

      {/* Curated Starter Itineraries */}
      <section className="mt-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-medium text-[#14181C]">
              Start from a sample brief
            </h2>
            <p className="mt-1 text-sm text-[#4A525A]">
              Load any curated request into the composer, customize the constraints, and run the agent graph.
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
          {SAMPLE_PROMPTS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => applySample(sample)}
              className="group flex flex-col overflow-hidden rounded-xl border border-[#E4E2DC] bg-white text-left transition-colors hover:border-[#0F4C5C]/50"
            >
              <div className="aspect-[16/9] w-full overflow-hidden bg-[#F3F2EE]">
                <DestinationImage
                  src={sample.image}
                  alt={sample.title}
                  caption={sample.title}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </div>
              <div className="flex flex-1 flex-col p-5">
                <p className="text-xs text-[#6C737A] tabular-nums">{sample.subtitle}</p>
                <h3 className="mt-1.5 font-display text-lg font-medium text-[#14181C]">
                  {sample.title}
                </h3>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#4A525A]">
                  {sample.prompt}
                </p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F4C5C]">
                  Load into planner
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
