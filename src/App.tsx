import { useCallback, useEffect, useState } from 'react';
import { Header, type NavView } from './components/Header';
import { PlannerHero, type PlanSubmitPayload } from './components/PlannerHero';
import { TripWorkspace } from './components/TripWorkspace';
import { ThreadsView } from './components/ThreadsView';
import { CurriculumView } from './components/CurriculumView';
import { ArchitectureView } from './components/ArchitectureView';
import type { StreamEvent, ThreadSummary, TravelThread } from './types/travel';

const STORAGE_KEY_THREADS = 'tripmate_ai_threads_backup_v1';

function backupThreadsLocal(threads: ThreadSummary[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_THREADS, JSON.stringify(threads));
  } catch {
    // ignore quota errors
  }
}

function readBackupThreadsLocal(): ThreadSummary[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_THREADS);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ThreadSummary[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function createEmptyClientThread(threadId: string, title: string, traces: TravelThread['traces']): TravelThread {
  const now = new Date().toISOString();
  return {
    threadId,
    title,
    createdAt: now,
    updatedAt: now,
    status: 'running',
    state: {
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
    },
    traces,
    messages: [],
    checkpoints: [],
  };
}

export default function App() {
  const [activeView, setActiveView] = useState<NavView>('planner');
  const [threads, setThreads] = useState<ThreadSummary[]>(() => readBackupThreadsLocal());
  const [activeThread, setActiveThread] = useState<TravelThread | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [plannerError, setPlannerError] = useState<string | null>(null);

  const refreshThreads = useCallback(async () => {
    try {
      const res = await fetch('/api/threads');
      if (!res.ok) return;
      const data = (await res.json()) as { threads?: ThreadSummary[] };
      if (Array.isArray(data.threads)) {
        setThreads(data.threads);
        backupThreadsLocal(data.threads);
      }
    } catch {
      // Keep local backup
    }
  }, []);

  useEffect(() => {
    void refreshThreads();
  }, [refreshThreads]);

  const consumeSseStream = async (response: Response) => {
    if (!response.body) {
      throw new Error('Streaming response body unavailable.');
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const chunks = buffer.split('\n\n');
      buffer = chunks.pop() ?? '';

      for (const chunk of chunks) {
        const line = chunk
          .split('\n')
          .find((l) => l.startsWith('data:'));
        if (!line) continue;
        const rawJson = line.slice(5).trim();
        if (!rawJson) continue;
        let event: StreamEvent;
        try {
          event = JSON.parse(rawJson) as StreamEvent;
        } catch {
          continue;
        }

        if (event.type === 'thread_initialized') {
          setActiveThread((prev) => {
            if (prev && prev.threadId === event.threadId) {
              return { ...prev, status: 'running', errorMessage: undefined, traces: event.traces };
            }
            return createEmptyClientThread(event.threadId, event.title, event.traces);
          });
          setActiveView('itinerary');
        } else if (event.type === 'node_started') {
          setActiveThread((prev) => {
            if (!prev || prev.threadId !== event.threadId) return prev;
            return {
              ...prev,
              traces: prev.traces.map((t) =>
                t.node === event.node ? { ...t, status: 'running', startedAt: event.timestamp } : t
              ),
            };
          });
        } else if (event.type === 'node_skipped') {
          setActiveThread((prev) => {
            if (!prev || prev.threadId !== event.threadId) return prev;
            return {
              ...prev,
              traces: prev.traces.map((t) =>
                t.node === event.node ? { ...t, status: 'skipped', summary: event.reason } : t
              ),
            };
          });
        } else if (event.type === 'node_completed') {
          setActiveThread((prev) => {
            if (!prev || prev.threadId !== event.threadId) return prev;
            const nextTitle = event.state.request?.tripTitle || prev.title;
            return {
              ...prev,
              title: nextTitle,
              state: event.state,
              traces: prev.traces.map((t) =>
                t.node === event.node
                  ? {
                      ...t,
                      status: 'completed',
                      durationMs: event.durationMs,
                      summary: event.summary,
                      dataSourceUsed: event.dataSourceUsed,
                      sourcesCount: event.sourcesCount,
                    }
                  : t
              ),
              checkpoints: [...prev.checkpoints, event.checkpoint],
            };
          });
        } else if (event.type === 'workflow_complete') {
          setActiveThread(event.thread);
          void refreshThreads();
        } else if (event.type === 'workflow_error') {
          setPlannerError(event.message);
          setActiveThread((prev) => {
            if (!prev || prev.threadId !== event.threadId) return prev;
            return {
              ...prev,
              status: 'error',
              errorMessage: event.message,
              traces: event.node
                ? prev.traces.map((t) =>
                    t.node === event.node ? { ...t, status: 'error', error: event.message } : t
                  )
                : prev.traces,
            };
          });
          void refreshThreads();
        }
      }
    }
  };

  const handlePlanSubmit = async (payload: PlanSubmitPayload) => {
    setPlannerError(null);
    setIsRunning(true);
    try {
      const response = await fetch('/api/plan/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const errData = (await response.json().catch(() => ({}))) as { error?: string };
        setPlannerError(errData.error || 'Could not start travel planning workflow.');
        return;
      }
      await consumeSseStream(response);
    } catch (err) {
      setPlannerError(err instanceof Error ? err.message : 'Unable to reach planning server.');
    } finally {
      setIsRunning(false);
    }
  };

  const handleRefine = async (instruction: string) => {
    if (!activeThread || isRunning) return;
    setIsRunning(true);
    try {
      const response = await fetch(`/api/threads/${encodeURIComponent(activeThread.threadId)}/refine/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instruction }),
      });
      if (!response.ok) {
        const errData = (await response.json().catch(() => ({}))) as { error?: string };
        setActiveThread((prev) =>
          prev ? { ...prev, status: 'error', errorMessage: errData.error || 'Refinement failed.' } : prev
        );
        return;
      }
      await consumeSseStream(response);
    } catch (err) {
      setActiveThread((prev) =>
        prev
          ? {
              ...prev,
              status: 'error',
              errorMessage: err instanceof Error ? err.message : 'Unable to reach refinement endpoint.',
            }
          : prev
      );
    } finally {
      setIsRunning(false);
    }
  };

  const handleSelectOption = async (patch: { selectedFlightId?: string; selectedHotelId?: string }) => {
    if (!activeThread) return;
    try {
      const res = await fetch(`/api/threads/${encodeURIComponent(activeThread.threadId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { thread?: TravelThread };
      if (data.thread) {
        setActiveThread(data.thread);
        void refreshThreads();
      }
    } catch {
      // ignore transient error
    }
  };

  const loadThread = async (threadId: string): Promise<TravelThread | null> => {
    try {
      const res = await fetch(`/api/threads/${encodeURIComponent(threadId)}`);
      if (!res.ok) return null;
      const data = (await res.json()) as { thread?: TravelThread };
      return data.thread ?? null;
    } catch {
      return null;
    }
  };

  const handleResumeThread = async (threadId: string) => {
    const loaded = await loadThread(threadId);
    if (loaded) {
      setActiveThread(loaded);
      setActiveView('itinerary');
    }
  };

  const handleDeleteThread = async (threadId: string) => {
    try {
      await fetch(`/api/threads/${encodeURIComponent(threadId)}`, { method: 'DELETE' });
    } catch {
      // ignore
    }
    if (activeThread?.threadId === threadId) {
      setActiveThread(null);
      if (activeView === 'itinerary') setActiveView('planner');
    }
    void refreshThreads();
  };

  const handleNewTrip = () => {
    setPlannerError(null);
    setActiveView('planner');
  };

  const handleNavigate = (view: NavView) => {
    if (view === 'itinerary' && !activeThread && threads.length > 0) {
      void handleResumeThread(threads[0].threadId);
      return;
    }
    setActiveView(view);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F7] text-[#14181C]">
      <Header activeView={activeView} onNavigate={handleNavigate} onNewTrip={handleNewTrip} />

      <main className="flex-1">
        {activeView === 'planner' ? (
          <PlannerHero
            isRunning={isRunning}
            errorMessage={plannerError}
            onSubmit={handlePlanSubmit}
          />
        ) : null}

        {activeView === 'itinerary' ? (
          activeThread ? (
            <TripWorkspace
              thread={activeThread}
              isRunning={isRunning}
              onBackToPlanner={() => setActiveView('planner')}
              onSelectFlight={(flightId) => void handleSelectOption({ selectedFlightId: flightId })}
              onSelectHotel={(hotelId) => void handleSelectOption({ selectedHotelId: hotelId })}
              onRefine={(instruction) => void handleRefine(instruction)}
            />
          ) : (
            <div className="mx-auto max-w-[1320px] px-6 py-20 text-center lg:px-10">
              <h1 className="font-display text-3xl font-medium text-[#14181C]">
                No active itinerary yet
              </h1>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#4A525A]">
                Describe a destination in the Planner to watch the multi-agent workflow assemble flights, stays, day-by-day plans, and expenses.
              </p>
              <button
                type="button"
                onClick={() => setActiveView('planner')}
                className="mt-6 rounded-lg bg-[#0F4C5C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0B3A47]"
              >
                Open Planner
              </button>
            </div>
          )
        ) : null}

        {activeView === 'threads' ? (
          <ThreadsView
            threads={threads}
            activeThread={activeThread}
            onResumeThread={(id) => void handleResumeThread(id)}
            onDeleteThread={(id) => void handleDeleteThread(id)}
            onNewTrip={handleNewTrip}
            onLoadThreadForInspect={loadThread}
          />
        ) : null}

        {activeView === 'curriculum' ? <CurriculumView /> : null}

        {activeView === 'architecture' ? <ArchitectureView /> : null}
      </main>

      <footer className="mt-12 border-t border-[#E4E2DC] bg-[#FAF9F7] print:hidden">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-4 px-6 py-6 text-xs text-[#6C737A] lg:px-10">
          <p className="font-display text-sm font-medium text-[#14181C]">TripMate</p>
          <p>Verify live fares, visas, and booking terms independently before travel.</p>
        </div>
      </footer>
    </div>
  );
}
