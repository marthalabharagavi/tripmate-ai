import { GoogleGenAI } from '@google/genai';
import type { GroundingSource } from '../../src/types/travel.ts';

const GEMINI_MODEL = 'gemini-helium';

let cachedClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your key in the Settings > Secrets panel.'
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return (
    message.includes('429') ||
    message.includes('503') ||
    message.includes('502') ||
    message.includes('ETIMEDOUT') ||
    message.includes('ECONNRESET') ||
    message.includes('RESOURCE_EXHAUSTED')
  );
}

export function formatGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return 'Gemini API authentication failed. Please verify your GEMINI_API_KEY in Settings > Secrets.';
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return 'Gemini API quota limit reached. Please wait a moment and retry, or check your billing tier in Settings > Secrets.';
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return 'Requested Gemini model endpoint was not found. Please verify model configuration.';
  }
  return raw || 'Upstream AI service request failed.';
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts && isRetryableError(err)) {
        const delay = 600 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 250);
        await sleep(delay);
        continue;
      }
      break;
    }
  }
  throw lastError;
}

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function extractGroundingSources(steps: unknown): GroundingSource[] {
  const seen = new Set<string>();
  const sources: GroundingSource[] = [];
  if (!Array.isArray(steps)) return sources;

  for (const step of steps) {
    if (step && typeof step === 'object' && (step as { type?: string }).type === 'model_output') {
      const content = (step as { content?: unknown[] }).content;
      if (!Array.isArray(content)) continue;
      for (const block of content) {
        if (block && typeof block === 'object' && (block as { type?: string }).type === 'text') {
          const annotations = (block as { annotations?: unknown[] }).annotations;
          if (!Array.isArray(annotations)) continue;
          for (const ann of annotations) {
            if (!ann || typeof ann !== 'object') continue;
            const rec = ann as { type?: string; url?: string; title?: string };
            if (rec.type === 'url_citation' && rec.url && !seen.has(rec.url)) {
              seen.add(rec.url);
              sources.push({
                url: rec.url,
                title: rec.title?.trim() || extractDomain(rec.url) || 'Web source',
                domain: extractDomain(rec.url),
              });
            }
          }
        }
      }
    }
  }
  return sources.slice(0, 8);
}

export function parseJsonLoose<T>(text: string): T | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const candidates: string[] = [trimmed];
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    candidates.unshift(fenced[1].trim());
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }
  const firstBracket = trimmed.indexOf('[');
  const lastBracket = trimmed.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    candidates.push(trimmed.slice(firstBracket, lastBracket + 1));
  }

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate) as T;
    } catch {
      continue;
    }
  }
  return null;
}

export interface StructuredInteractionOptions {
  systemInstruction: string;
  input: string;
  schema: Record<string, unknown>;
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
}

export async function runStructuredInteraction<T>(
  options: StructuredInteractionOptions
): Promise<T> {
  const ai = getGeminiClient();

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction: options.systemInstruction,
      input: options.input,
      store: false,
      generation_config: options.thinkingLevel
        ? { thinking_level: options.thinkingLevel }
        : { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: options.schema,
      },
    })
  );

  const outputText = interaction.output_text?.trim() ?? '';
  const parsed = parseJsonLoose<T>(outputText);
  if (!parsed) {
    throw new Error('Structured AI output could not be parsed as valid JSON.');
  }
  return parsed;
}

export interface GroundedJsonOptions {
  systemInstruction: string;
  researchPrompt: string;
  schema: Record<string, unknown>;
  extractionInstruction: string;
}

export async function runGroundedJsonInteraction<T>(
  options: GroundedJsonOptions
): Promise<{ data: T; sources: GroundingSource[] }> {
  const ai = getGeminiClient();

  let researchText = '';
  let sources: GroundingSource[] = [];

  try {
    const groundedInteraction = await withRetry(() =>
      ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: options.systemInstruction,
        input: options.researchPrompt,
        tools: [{ type: 'google_search' }],
        store: false,
        generation_config: { thinking_level: 'low' },
      })
    );
    researchText = groundedInteraction.output_text?.trim() ?? '';
    sources = extractGroundingSources(groundedInteraction.steps);
  } catch (searchErr) {
    // If google_search grounding itself fails due to auth or quota, rethrow so caller reports cleanly.
    const msg = searchErr instanceof Error ? searchErr.message : String(searchErr);
    if (
      msg.includes('API_KEY_INVALID') ||
      msg.includes('PERMISSION_DENIED') ||
      msg.includes('RESOURCE_EXHAUSTED') ||
      msg.includes('GEMINI_API_KEY')
    ) {
      throw searchErr;
    }
    // Otherwise let extraction pass still proceed from prompt context.
    researchText = '';
  }

  const directParsed = researchText ? parseJsonLoose<T>(researchText) : null;
  if (directParsed && typeof directParsed === 'object') {
    return { data: directParsed, sources };
  }

  const extractionInput = researchText
    ? `${options.extractionInstruction}\n\nResearch Findings:\n${researchText}\n\nOriginal Query:\n${options.researchPrompt}`
    : `${options.extractionInstruction}\n\nOriginal Query:\n${options.researchPrompt}`;

  const data = await runStructuredInteraction<T>({
    systemInstruction: options.systemInstruction,
    input: extractionInput,
    schema: options.schema,
    thinkingLevel: 'low',
  });

  return { data, sources };
}

export async function runTextInteraction(
  systemInstruction: string,
  input: string,
  thinkingLevel: 'minimal' | 'low' | 'medium' = 'low'
): Promise<string> {
  const ai = getGeminiClient();
  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction: systemInstruction,
      input,
      store: false,
      generation_config: { thinking_level: thinkingLevel },
    })
  );
  return interaction.output_text?.trim() ?? '';
}
