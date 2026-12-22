import { z } from 'zod';

export const PlanRequestSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(10, 'Please describe your trip in at least 10 characters.')
    .max(1200, 'Please keep your travel request under 1,200 characters.'),
  origin: z.string().trim().max(80).optional(),
  destination: z.string().trim().max(100).optional(),
  durationDays: z.coerce.number().int().min(1).max(21).optional(),
  travelers: z.coerce.number().int().min(1).max(12).optional(),
  budgetTotal: z.coerce.number().positive().max(250000).optional(),
  currency: z.enum(['USD', 'EUR', 'GBP', 'INR', 'JPY', 'CAD', 'AUD']).optional(),
  travelStyle: z.string().trim().max(60).optional(),
  threadId: z.string().trim().max(80).optional(),
});

export type ValidatedPlanRequest = z.infer<typeof PlanRequestSchema>;

export const RefineRequestSchema = z.object({
  instruction: z
    .string()
    .trim()
    .min(5, 'Please enter a follow-up request of at least 5 characters.')
    .max(800, 'Please keep follow-up requests under 800 characters.'),
});

export const PatchThreadSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  selectedFlightId: z.string().trim().max(80).optional(),
  selectedHotelId: z.string().trim().max(80).optional(),
});

export const PromptLabSchema = z.object({
  systemPrompt: z.string().trim().min(10).max(2000),
  userPrompt: z.string().trim().min(5).max(1000),
  mode: z.enum(['freeform', 'structured_json']).default('freeform'),
});
