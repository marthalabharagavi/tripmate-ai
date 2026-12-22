import { useMemo, useState } from 'react';
import { ArrowUpRight, History, Search, Trash2 } from 'lucide-react';
import type { ThreadSummary, TravelThread, WorkflowCheckpoint } from '../types/travel';
import { formatCurrency, formatShortDate } from '../utils/format';

interface ThreadsViewProps {
  threads: ThreadSummary[];
  activeThread: TravelThread | null;
  onResumeThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  onNewTrip: () => void;
  onLoadThreadForInspect: (threadId: string) => Promise<TravelThread | null>;
}

export function ThreadsView({
  threads,
  activeThread,
  onResumeThread,
  onDeleteThread,
  onNewTrip,
  onLoadThreadForInspect,
}: ThreadsViewProps) {
  const [query, setQuery] = useState('');
  const [inspectedThread, setInspectedThread] = useState<TravelThread | null>(activeThread);
  const [selectedCheckpointId, setSelectedCheckpointId] = useState<string | null>(null);
  const [loadingInspect, setLoadingInspect] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.destination.toLowerCase().includes(q) ||
        t.origin.toLowerCase().includes(q) ||
        t.threadId.toLowerCase().includes(q)
    );
  }, [threads, query]);

  const handleInspect = async (threadId: string) => {
    setLoadingInspect(true);
    const loaded = await onLoadThreadForInspect(threadId);
    setInspectedThread(loaded);
    setSelectedCheckpointId(loaded?.checkpoints[loaded.checkpoints.length - 1]?.checkpointId ?? null);
    setLoadingInspect(false);
  };

  const activeCheckpoint: WorkflowCheckpoint | null =
    inspectedThread?.checkpoints.find((c) => c.checkpointId === selectedCheckpointId) ??
    inspectedThread?.checkpoints[inspectedThread.checkpoints.length - 1] ??
    null;

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-10 lg:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight text-[#14181C]">
            Saved Threads & Checkpoints
          </h1>
          <p className="mt-2 max-w-[62ch] text-sm text-[#4A525A]">
            Every agent node completion records an immutable state snapshot under a unique thread identifier, allowing you to inspect past decisions or continue planning right where you left off.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6C737A]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by city or thread ID…"
            className="w-full rounded-lg border border-[#E4E2DC] bg-white py-2 pl-9 pr-3 text-sm text-[#14181C] placeholder:text-[#6C737A] focus:border-[#0F4C5C] focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-8 rounded-xl border border-[#E4E2DC] bg-white px-6 py-14 text-center">
          <History className="mx-auto h-7 w-7 text-[#6C737A]" strokeWidth={1.5} />
          <h2 className="mt-3 font-display text-xl font-medium text-[#14181C]">
            {threads.length === 0 ? 'No saved planning threads yet' : 'No threads match your filter'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#4A525A]">
            {threads.length === 0
              ? 'Submit a travel request in the Planner to generate your first checkpointed session.'
              : 'Try clearing the search query or searching by destination city.'}
          </p>
          {threads.length === 0 ? (
            <button
              type="button"
              onClick={onNewTrip}
              className="mt-5 rounded-lg bg-[#0F4C5C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0B3A47]"
            >
              Start First Trip
            </button>
          ) : null}
        </div>
      ) : (
        <div className="mt-8 overflow-hidden rounded-xl border border-[#E4E2DC] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E4E2DC] bg-[#F3F2EE]/60 text-xs font-medium text-[#4A525A]">
                <tr>
                  <th className="px-5 py-3">Trip & Thread ID</th>
                  <th className="px-5 py-3">Route</th>
                  <th className="px-5 py-3 text-right">Days</th>
                  <th className="px-5 py-3 text-right">Estimated Total</th>
                  <th className="px-5 py-3 text-right">Checkpoints</th>
                  <th className="px-5 py-3">Updated</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E2DC]">
                {filtered.map((item) => (
                  <tr key={item.threadId} className="hover:bg-[#FAF9F7]">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-[#14181C]">{item.title}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#6C737A]">{item.threadId}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#4A525A]">
                      {item.origin} → {item.destination}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs text-[#4A525A] tabular-nums">
                      {item.durationDays || '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs font-medium text-[#14181C] tabular-nums">
                      {item.estimatedGrandTotal > 0
                        ? formatCurrency(item.estimatedGrandTotal, item.currency)
                        : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs text-[#4A525A] tabular-nums">
                      {item.checkpointCount}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#6C737A] whitespace-nowrap">
                      {formatShortDate(item.updatedAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handleInspect(item.threadId)}
                          className="text-xs font-medium text-[#4A525A] hover:text-[#14181C]"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() => onResumeThread(item.threadId)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F4C5C] hover:underline"
                        >
                          Resume
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteThread(item.threadId);
                            if (inspectedThread?.threadId === item.threadId) {
                              setInspectedThread(null);
                            }
                          }}
                          aria-label={`Delete thread ${item.threadId}`}
                          className="text-[#6C737A] transition-colors hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Checkpoint Time-Travel Inspector */}
      {inspectedThread ? (
        <section className="mt-8 rounded-xl border border-[#E4E2DC] bg-white p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#E4E2DC] pb-4">
            <div>
              <p className="text-xs font-medium text-[#0F4C5C]">Checkpoint Time-Travel Inspector</p>
              <h2 className="mt-1 font-display text-xl font-medium text-[#14181C]">
                {inspectedThread.title}
              </h2>
            </div>
            <span className="font-mono text-xs text-[#6C737A]">
              {inspectedThread.threadId} · {inspectedThread.checkpoints.length} snapshot(s)
            </span>
          </div>

          {loadingInspect ? (
            <p className="py-6 text-sm text-[#6C737A]">Loading checkpoint snapshots…</p>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-1.5 lg:col-span-4">
                {inspectedThread.checkpoints.map((cp) => {
                  const isActive = cp.checkpointId === activeCheckpoint?.checkpointId;
                  return (
                    <button
                      key={cp.checkpointId}
                      type="button"
                      onClick={() => setSelectedCheckpointId(cp.checkpointId)}
                      className={`w-full rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                        isActive
                          ? 'border-[#0F4C5C] bg-[#EEF5F7]/60'
                          : 'border-[#E4E2DC] bg-white hover:bg-[#FAF9F7]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-medium text-[#0F4C5C] tabular-nums">
                          v{cp.version} · {cp.node}
                        </span>
                        <span className="text-[11px] text-[#6C737A]">
                          {formatShortDate(cp.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#4A525A] truncate">{cp.note}</p>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-8">
                {activeCheckpoint ? (
                  <div>
                    <div className="mb-2 flex items-center justify-between text-xs text-[#6C737A]">
                      <span>Snapshot ID: {activeCheckpoint.checkpointId}</span>
                      <span>Node: {activeCheckpoint.node}</span>
                    </div>
                    <pre className="max-h-[420px] overflow-auto rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-4 font-mono text-[11px] leading-relaxed text-[#14181C]">
                      {JSON.stringify(activeCheckpoint.stateSnapshot, null, 2)}
                    </pre>
                  </div>
                ) : (
                  <p className="text-sm text-[#6C737A]">Select a checkpoint version to inspect its saved state.</p>
                )}
              </div>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
