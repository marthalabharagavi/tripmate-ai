import { Check, CircleAlert, Loader2, Minus } from 'lucide-react';
import type { AgentNodeName, AgentNodeTrace } from '../types/travel';
import { formatDuration } from '../utils/format';

interface AgentPipelineRailProps {
  traces: AgentNodeTrace[];
  selectedNode: AgentNodeName | null;
  onSelectNode: (node: AgentNodeName) => void;
  threadId: string;
  checkpointCount: number;
}

const NODE_SUBTITLES: Record<AgentNodeName, string> = {
  intake_parser: 'Structured request validation',
  flight_agent: 'Routes, schedules & fares',
  hotel_agent: 'Neighborhoods & stays',
  itinerary_agent: 'Day-by-day plan',
  budget_agent: 'Itemized cost model',
  advisor_agent: 'Logistics & governance',
};

export function AgentPipelineRail({
  traces,
  selectedNode,
  onSelectNode,
  threadId,
  checkpointCount,
}: AgentPipelineRailProps) {
  return (
    <aside className="rounded-xl border border-[#E4E2DC] bg-white p-5">
      <div className="mb-4 flex items-baseline justify-between gap-2 border-b border-[#E4E2DC] pb-3">
        <h2 className="font-display text-lg font-medium text-[#14181C]">Workflow Pipeline</h2>
        <span className="font-mono text-[11px] text-[#6C737A] tabular-nums">
          {checkpointCount} saved
        </span>
      </div>

      <p className="mb-4 font-mono text-[11px] text-[#6C737A] truncate" title={threadId}>
        Thread {threadId}
      </p>

      <ol className="space-y-1">
        {traces.map((trace, index) => {
          const isSelected = selectedNode === trace.node;
          return (
            <li key={trace.node}>
              <button
                type="button"
                onClick={() => onSelectNode(trace.node)}
                className={`group flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                  isSelected ? 'bg-[#EEF5F7]' : 'hover:bg-[#F3F2EE]/70'
                }`}
              >
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center">
                  {trace.status === 'completed' ? (
                    <Check className="h-4 w-4 text-[#15803D]" strokeWidth={2.2} />
                  ) : trace.status === 'running' ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#0F4C5C]" />
                  ) : trace.status === 'error' ? (
                    <CircleAlert className="h-4 w-4 text-[#B91C1C]" />
                  ) : trace.status === 'skipped' ? (
                    <Minus className="h-4 w-4 text-[#6C737A]" />
                  ) : (
                    <span className="font-mono text-[11px] text-[#6C737A] tabular-nums">
                      {index + 1}
                    </span>
                  )}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span
                      className={`text-sm truncate ${
                        trace.status === 'running'
                          ? 'font-semibold text-[#0F4C5C]'
                          : isSelected
                          ? 'font-semibold text-[#14181C]'
                          : 'font-medium text-[#14181C]'
                      }`}
                    >
                      {trace.label}
                    </span>
                    <span className="font-mono text-[11px] text-[#6C737A] tabular-nums shrink-0">
                      {trace.status === 'running'
                        ? 'Running'
                        : trace.status === 'skipped'
                        ? 'Cached'
                        : trace.durationMs
                        ? formatDuration(trace.durationMs)
                        : ''}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-xs text-[#6C737A] truncate">
                    {trace.summary || trace.error || NODE_SUBTITLES[trace.node]}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
