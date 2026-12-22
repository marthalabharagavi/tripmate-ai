import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import type { StreamEvent, TravelThread } from './src/types/travel.ts';
import {
  PatchThreadSchema,
  PlanRequestSchema,
  PromptLabSchema,
  RefineRequestSchema,
} from './server/lib/validators.ts';
import {
  deleteThread,
  generateThreadId,
  getStoreStats,
  getThread,
  listThreadSummaries,
  saveThread,
} from './server/lib/checkpointStore.ts';
import {
  createEmptyState,
  createInitialTraces,
  executeFullTravelGraph,
  recomputeBudgetForSelection,
  runRefineTravelGraph,
} from './server/agents/travelGraph.ts';
import { formatGeminiError, runStructuredInteraction, runTextInteraction } from './server/lib/gemini.ts';
import { CURRICULUM_BLUEPRINTS } from './server/blueprints.ts';

const PORT = Number(process.env.PORT) || 3000;

function writeSse(res: express.Response, event: StreamEvent): void {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

function setupSseHeaders(res: express.Response): void {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const stats = getStoreStats();
    res.json({
      status: 'ok',
      service: 'tripmate-ai',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      aviationStackConfigured: Boolean(process.env.AVIATIONSTACK_API_KEY),
      tavilyConfigured: Boolean(process.env.TAVILY_API_KEY),
      checkpointStore: stats,
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/validate', (req, res) => {
    const parsed = PlanRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        valid: false,
        errors: parsed.error.issues.map((i) => ({
          field: i.path.join('.') || 'request',
          message: i.message,
        })),
      });
      return;
    }
    res.json({ valid: true, sanitized: parsed.data });
  });

  app.get('/api/blueprints', (_req, res) => {
    res.json({ blueprints: CURRICULUM_BLUEPRINTS });
  });

  app.get('/api/threads', (_req, res) => {
    res.json({ threads: listThreadSummaries() });
  });

  app.get('/api/threads/:threadId', (req, res) => {
    const thread = getThread(req.params.threadId);
    if (!thread) {
      res.status(404).json({ error: 'Travel thread not found.' });
      return;
    }
    res.json({ thread });
  });

  app.patch('/api/threads/:threadId', (req, res) => {
    const thread = getThread(req.params.threadId);
    if (!thread) {
      res.status(404).json({ error: 'Travel thread not found.' });
      return;
    }
    const parsed = PatchThreadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update payload.' });
      return;
    }
    let selectionChanged = false;
    if (parsed.data.title) {
      thread.title = parsed.data.title;
    }
    if (
      parsed.data.selectedFlightId &&
      thread.state.flights.some((f) => f.id === parsed.data.selectedFlightId)
    ) {
      thread.state.selectedFlightId = parsed.data.selectedFlightId;
      selectionChanged = true;
    }
    if (
      parsed.data.selectedHotelId &&
      thread.state.hotels.some((h) => h.id === parsed.data.selectedHotelId)
    ) {
      thread.state.selectedHotelId = parsed.data.selectedHotelId;
      selectionChanged = true;
    }
    if (selectionChanged) {
      recomputeBudgetForSelection(thread);
    } else {
      saveThread(thread);
    }
    res.json({ thread });
  });

  app.delete('/api/threads/:threadId', (req, res) => {
    const deleted = deleteThread(req.params.threadId);
    if (!deleted) {
      res.status(404).json({ error: 'Travel thread not found.' });
      return;
    }
    res.json({ deleted: true, threadId: req.params.threadId });
  });

  app.post('/api/plan/stream', async (req, res) => {
    const parsed = PlanRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid travel request.',
        issues: parsed.error.issues,
      });
      return;
    }

    setupSseHeaders(res);

    const threadId = parsed.data.threadId || generateThreadId();
    const now = new Date().toISOString();
    const thread: TravelThread = {
      threadId,
      title: parsed.data.destination ? `Trip to ${parsed.data.destination}` : 'New Travel Plan',
      createdAt: now,
      updatedAt: now,
      status: 'running',
      state: createEmptyState(),
      traces: createInitialTraces(),
      messages: [
        {
          id: `msg_u_${Date.now()}`,
          role: 'user',
          content: parsed.data.prompt,
          timestamp: now,
        },
      ],
      checkpoints: [],
    };
    saveThread(thread);

    let clientClosed = false;
    req.on('close', () => {
      clientClosed = true;
    });

    await executeFullTravelGraph(thread, parsed.data, (event) => {
      if (!clientClosed && !res.writableEnded) {
        writeSse(res, event);
      }
    });

    if (!res.writableEnded) {
      res.end();
    }
  });

  app.post('/api/threads/:threadId/refine/stream', async (req, res) => {
    const thread = getThread(req.params.threadId);
    if (!thread) {
      res.status(404).json({ error: 'Travel thread not found.' });
      return;
    }
    const parsed = RefineRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid refinement input.' });
      return;
    }

    setupSseHeaders(res);

    let clientClosed = false;
    req.on('close', () => {
      clientClosed = true;
    });

    try {
      await runRefineTravelGraph(thread, parsed.data.instruction, (event) => {
        if (!clientClosed && !res.writableEnded) {
          writeSse(res, event);
        }
      });
    } catch (err) {
      if (!clientClosed && !res.writableEnded) {
        writeSse(res, {
          type: 'workflow_error',
          threadId: thread.threadId,
          message: formatGeminiError(err),
          timestamp: new Date().toISOString(),
        });
      }
    }

    if (!res.writableEnded) {
      res.end();
    }
  });

  app.post('/api/prompt-lab', async (req, res) => {
    const parsed = PromptLabSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid prompt input.' });
      return;
    }
    const t0 = Date.now();
    try {
      if (parsed.data.mode === 'structured_json') {
        const output = await runStructuredInteraction<Record<string, unknown>>({
          systemInstruction: parsed.data.systemPrompt,
          input: parsed.data.userPrompt,
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              extractedPreferences: { type: 'array', items: { type: 'string' } },
              suggestedNeighborhoods: { type: 'array', items: { type: 'string' } },
              estimatedDailyBudgetNote: { type: 'string' },
              followUpQuestions: { type: 'array', items: { type: 'string' } },
            },
            required: [
              'summary',
              'extractedPreferences',
              'suggestedNeighborhoods',
              'estimatedDailyBudgetNote',
              'followUpQuestions',
            ],
          },
          thinkingLevel: 'minimal',
        });
        res.json({ output: JSON.stringify(output, null, 2), durationMs: Date.now() - t0, mode: 'structured_json' });
      } else {
        const output = await runTextInteraction(parsed.data.systemPrompt, parsed.data.userPrompt, 'minimal');
        res.json({ output, durationMs: Date.now() - t0, mode: 'freeform' });
      }
    } catch (err) {
      res.status(500).json({ error: formatGeminiError(err) });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TripMate AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start TripMate AI server:', err);
  process.exit(1);
});
