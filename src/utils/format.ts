export const EDITORIAL_IMAGES = {
  heroCoastal: '/src/assets/images/hero_coastal_editorial_1797933848851.jpg',
  kyoto: '/src/assets/images/dest_kyoto_editorial_1797933849019.jpg',
  lisbon: '/src/assets/images/dest_lisbon_editorial_1797933848543.jpg',
  alps: '/src/assets/images/dest_alps_editorial_1797933849584.jpg',
};

export interface SamplePrompt {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  prompt: string;
  origin: string;
  destination: string;
  durationDays: number;
  travelers: number;
  budgetTotal: number;
  currency: 'USD' | 'EUR' | 'GBP' | 'INR' | 'JPY' | 'CAD' | 'AUD';
  travelStyle: string;
}

export const SAMPLE_PROMPTS: SamplePrompt[] = [
  {
    id: 'kyoto-autumn',
    title: 'Kyoto & Uji Quiet Heritage',
    subtitle: '5 days · 2 travelers · $3,600 USD',
    image: EDITORIAL_IMAGES.kyoto,
    prompt:
      'Plan a 5-day calm cultural trip to Kyoto, Japan for 2 travelers departing from San Francisco (SFO) with a total budget of $3,600 USD. Focus on early-morning temples, tea houses in Uji, walkable neighborhoods, authentic ramen and kaiseki dining, and a mid-range boutique hotel.',
    origin: 'San Francisco (SFO)',
    destination: 'Kyoto, Japan',
    durationDays: 5,
    travelers: 2,
    budgetTotal: 3600,
    currency: 'USD',
    travelStyle: 'Balanced Cultural',
  },
  {
    id: 'lisbon-coast',
    title: 'Lisbon Architecture & River',
    subtitle: '4 days · 2 travelers · €2,400 EUR',
    image: EDITORIAL_IMAGES.lisbon,
    prompt:
      'Design a 4-day getaway to Lisbon, Portugal from London (LHR) for 2 adults with a €2,400 EUR budget. Prioritize historic neighborhoods like Alfama and Chiado, a half-day trip to Sintra, tiled cafés, seafood dining, and a quiet boutique stay near the center.',
    origin: 'London (LHR)',
    destination: 'Lisbon, Portugal',
    durationDays: 4,
    travelers: 2,
    budgetTotal: 2400,
    currency: 'EUR',
    travelStyle: 'Boutique Mid-Range',
  },
  {
    id: 'swiss-alps',
    title: 'Swiss Alps Lakes & Rail',
    subtitle: '6 days · 2 travelers · $4,200 USD',
    image: EDITORIAL_IMAGES.alps,
    prompt:
      'Organize a 6-day scenic rail and hiking trip in the Swiss Alps around Lucerne and Interlaken departing from New York (JFK) for 2 travelers under $4,200 USD. Prefer alpine lakes, panoramic trains, timber lodge accommodations, and relaxed moderate trails.',
    origin: 'New York (JFK)',
    destination: 'Lucerne & Interlaken, Switzerland',
    durationDays: 6,
    travelers: 2,
    budgetTotal: 4200,
    currency: 'USD',
    travelStyle: 'Scenic Nature',
  },
];

export function formatCurrency(amount: number, currency = 'USD'): string {
  const safeAmount = Number.isFinite(amount) ? Math.round(amount) : 0;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency.toUpperCase(),
      maximumFractionDigits: 0,
    }).format(safeAmount);
  } catch {
    return `${currency} ${safeAmount.toLocaleString()}`;
  }
}

export function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function formatDuration(ms?: number): string {
  if (!ms || ms < 0) return '—';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function pickDestinationImage(destination?: string): string {
  if (!destination) return EDITORIAL_IMAGES.heroCoastal;
  const lower = destination.toLowerCase();
  if (lower.includes('kyoto') || lower.includes('japan') || lower.includes('tokyo') || lower.includes('osaka')) {
    return EDITORIAL_IMAGES.kyoto;
  }
  if (lower.includes('lisbon') || lower.includes('portugal') || lower.includes('porto') || lower.includes('spain')) {
    return EDITORIAL_IMAGES.lisbon;
  }
  if (lower.includes('swiss') || lower.includes('alps') || lower.includes('lucerne') || lower.includes('zurich') || lower.includes('interlaken')) {
    return EDITORIAL_IMAGES.alps;
  }
  return EDITORIAL_IMAGES.heroCoastal;
}
