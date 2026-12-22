import fs from 'fs';
import path from 'path';
import type {
  AgentNodeName,
  ThreadSummary,
  TravelState,
  TravelThread,
  WorkflowCheckpoint,
} from '../../src/types/travel.ts';

const DATA_DIR = path.resolve(process.cwd(), '.tripmate_data');
const DATA_FILE = path.join(DATA_DIR, 'checkpoints.json');

let threadsCache: Map<string, TravelThread> | null = null;

function ensureStoreLoaded(): Map<string, TravelThread> {
  if (threadsCache) return threadsCache;
  threadsCache = new Map<string, TravelThread>();
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as TravelThread[];
      if (Array.isArray(parsed)) {
        for (const thread of parsed) {
          if (thread && typeof thread.threadId === 'string') {
            threadsCache.set(thread.threadId, thread);
          }
        }
      }
    }
  } catch (err) {
    console.warn('Could not load local checkpoint store, starting fresh:', err);
  }
  return threadsCache;
}

function flushStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const store = ensureStoreLoaded();
    const list = Array.from(store.values())
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 40);
    const tmpFile = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(list, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DATA_FILE);
  } catch (err) {
    console.warn('Could not persist local checkpoint store:', err);
  }
}

export function cloneState(state: TravelState): TravelState {
  return JSON.parse(JSON.stringify(state)) as TravelState;
}

export function generateThreadId(): string {
  const random = Math.random().toString(36).slice(2, 8);
  const stamp = Date.now().toString(36).slice(-4);
  return `tm_${stamp}${random}`;
}

export function listThreadSummaries(): ThreadSummary[] {
  const store = ensureStoreLoaded();
  return Array.from(store.values())
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((t) => ({
      threadId: t.threadId,
      title: t.title,
      origin: t.state.request?.origin ?? '—',
      destination: t.state.request?.destination ?? 'Pending',
      durationDays: t.state.request?.durationDays ?? 0,
      travelers: t.state.request?.travelers ?? 0,
      budgetTotal: t.state.request?.budgetTotal ?? 0,
      estimatedGrandTotal: t.state.budget?.estimatedGrandTotal ?? 0,
      currency: t.state.request?.currency ?? 'USD',
      status: t.status,
      checkpointCount: t.checkpoints.length,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    }));
}

export function getThread(threadId: string): TravelThread | null {
  const store = ensureStoreLoaded();
  return store.get(threadId) ?? null;
}

export function saveThread(thread: TravelThread): TravelThread {
  const store = ensureStoreLoaded();
  thread.updatedAt = new Date().toISOString();
  store.set(thread.threadId, thread);
  flushStore();
  return thread;
}

export function appendCheckpoint(
  thread: TravelThread,
  node: AgentNodeName | 'user_refinement' | 'selection_update',
  note: string
): WorkflowCheckpoint {
  const nextVersion = thread.checkpoints.length + 1;
  const checkpoint: WorkflowCheckpoint = {
    checkpointId: `chk_${thread.threadId}_v${nextVersion}`,
    threadId: thread.threadId,
    version: nextVersion,
    node,
    note,
    createdAt: new Date().toISOString(),
    stateSnapshot: cloneState(thread.state),
  };
  thread.checkpoints.push(checkpoint);
  // Keep at most 24 checkpoints per thread so file stays compact
  if (thread.checkpoints.length > 24) {
    thread.checkpoints = thread.checkpoints.slice(-24);
  }
  saveThread(thread);
  return checkpoint;
}

export function deleteThread(threadId: string): boolean {
  const store = ensureStoreLoaded();
  const existed = store.delete(threadId);
  if (existed) {
    flushStore();
  }
  return existed;
}

export function getStoreStats(): { threadCount: number; checkpointCount: number; storageMode: string } {
  const store = ensureStoreLoaded();
  let checkpointCount = 0;
  for (const t of store.values()) {
    checkpointCount += t.checkpoints.length;
  }
  return {
    threadCount: store.size,
    checkpointCount,
    storageMode: 'Persistent JSON checkpoint store (local disk)',
  };
}
