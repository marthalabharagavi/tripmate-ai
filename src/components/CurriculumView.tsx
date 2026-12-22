import { useEffect, useState } from 'react';
import { Check, Copy, Download, Play } from 'lucide-react';
import type { CurriculumBlueprintFile } from '../types/travel';

interface TestResultItem {
  name: string;
  passed: boolean;
  detail: string;
}

const OBJECTIVES = [
  {
    number: '01',
    title: 'Requirements & Multi-Agent Architecture',
    summary:
      'Analyze travel planning requirements, define each specialized agent boundary, and design the shared state flow between LLM reasoning, grounded external services, checkpoint storage, and the web client.',
    skills: 'Generative AI · LLMs · GCP · Vertex AI · Cloud Computing',
  },
  {
    number: '02',
    title: 'Natural-Language Processing & Prompt Integration',
    summary:
      'Apply strict schema validation (Zod / Pydantic equivalent) to convert free-form user requests into typed travel specifications, supported by role-scoped prompt templates.',
    skills: 'Prompt Engineering · NLP · Problem Solving · Critical Thinking',
  },
  {
    number: '03',
    title: 'Multi-Agent Orchestration & Checkpointing',
    summary:
      'Coordinate specialized agents across shared TravelState using graph edges and conditional refinement routing. Persist immutable snapshots per node under unique thread IDs.',
    skills: 'AI Solution Design · Stateful Graphs · Session Continuity',
  },
  {
    number: '04',
    title: 'Web Application & Responsible AI Governance',
    summary:
      'Present flight options, stays, itineraries, expense breakdowns, cited web sources, and explicit AI transparency notes clarifying estimates versus live booking feeds.',
    skills: 'AI Ethics & Governance · Critical Thinking · Communication',
  },
  {
    number: '05',
    title: 'Evaluation, Validation & Containerized Deployment',
    summary:
      'Verify input boundaries, API health, error handling, and end-to-end reliability. Package with Docker Compose for reproducible local and cloud demonstration.',
    skills: 'Automated Testing · Containerization · Reliability Engineering',
  },
];

export function CurriculumView() {
  const [blueprints, setBlueprints] = useState<CurriculumBlueprintFile[]>([]);
  const [selectedFileId, setSelectedFileId] = useState<string>('schemas-py');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Prompt Lab state
  const [labSystem, setLabSystem] = useState(
    'You are the TripMate AI travel request analyzer. Be concise, practical, and explicitly flag any assumptions when the traveler omits dates, origin, or budget.'
  );
  const [labUser, setLabUser] = useState(
    '3 days in Florence focused on Renaissance art and bakeries with a moderate budget.'
  );
  const [labMode, setLabMode] = useState<'freeform' | 'structured_json'>('structured_json');
  const [labOutput, setLabOutput] = useState('');
  const [labDuration, setLabDuration] = useState<number | null>(null);
  const [labLoading, setLabLoading] = useState(false);
  const [labError, setLabError] = useState<string | null>(null);

  // Automated Test Suite state
  const [testResults, setTestResults] = useState<TestResultItem[]>([]);
  const [testsRunning, setTestsRunning] = useState(false);

  useEffect(() => {
    fetch('/api/blueprints')
      .then((res) => res.json())
      .then((data: { blueprints?: CurriculumBlueprintFile[] }) => {
        if (Array.isArray(data.blueprints) && data.blueprints.length > 0) {
          setBlueprints(data.blueprints);
          setSelectedFileId(data.blueprints[0].id);
        }
      })
      .catch(() => {
        setBlueprints([]);
      });
  }, []);

  const selectedFile = blueprints.find((b) => b.id === selectedFileId) ?? blueprints[0] ?? null;

  const handleCopy = (file: CurriculumBlueprintFile) => {
    navigator.clipboard.writeText(file.code).catch(() => {});
    setCopiedId(file.id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleDownload = (file: CurriculumBlueprintFile) => {
    const blob = new Blob([file.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.filename.split('/').pop() || file.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runPromptLab = async () => {
    setLabLoading(true);
    setLabError(null);
    setLabOutput('');
    try {
      const res = await fetch('/api/prompt-lab', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemPrompt: labSystem,
          userPrompt: labUser,
          mode: labMode,
        }),
      });
      const data = (await res.json()) as { output?: string; durationMs?: number; error?: string };
      if (!res.ok) {
        setLabError(data.error || 'Prompt test failed.');
      } else {
        setLabOutput(data.output || '');
        setLabDuration(data.durationMs ?? null);
      }
    } catch {
      setLabError('Unable to reach server prompt lab endpoint.');
    } finally {
      setLabLoading(false);
    }
  };

  const runEvaluationSuite = async () => {
    setTestsRunning(true);
    const results: TestResultItem[] = [];

    // Test 1: Health endpoint
    try {
      const r = await fetch('/api/health');
      const d = (await r.json()) as { status?: string; geminiConfigured?: boolean; checkpointStore?: { threadCount: number } };
      results.push({
        name: 'API Health Check (/api/health)',
        passed: r.ok && d.status === 'ok',
        detail: r.ok
          ? `Server ok · AI configured: ${d.geminiConfigured ? 'Yes' : 'No'} · Stored threads: ${d.checkpointStore?.threadCount ?? 0}`
          : `HTTP ${r.status}`,
      });
    } catch {
      results.push({ name: 'API Health Check (/api/health)', passed: false, detail: 'Network request failed' });
    }

    // Test 2: Valid request accepted
    try {
      const r = await fetch('/api/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: '5 days in Kyoto for two travelers under $3,500 USD',
          travelers: 2,
          budgetTotal: 3500,
          currency: 'USD',
        }),
      });
      results.push({
        name: 'Validation accepts well-formed travel brief',
        passed: r.status === 200,
        detail: `HTTP ${r.status} returned for valid payload`,
      });
    } catch {
      results.push({ name: 'Validation accepts well-formed travel brief', passed: false, detail: 'Network error' });
    }

    // Test 3: Rejects too-short prompt
    try {
      const r = await fetch('/api/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'hi' }),
      });
      results.push({
        name: 'Validation rejects under-specified prompt (< 10 chars)',
        passed: r.status === 400,
        detail: `HTTP ${r.status} properly rejected short input`,
      });
    } catch {
      results.push({ name: 'Validation rejects under-specified prompt (< 10 chars)', passed: false, detail: 'Network error' });
    }

    // Test 4: Rejects invalid currency / excessive travelers
    try {
      const r = await fetch('/api/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: 'Weekend trip to Lisbon for a large group',
          travelers: 99,
          currency: 'ZZZ',
        }),
      });
      results.push({
        name: 'Validation enforces traveler bounds & ISO currency',
        passed: r.status === 400,
        detail: `HTTP ${r.status} properly rejected out-of-bounds parameters`,
      });
    } catch {
      results.push({ name: 'Validation enforces traveler bounds & ISO currency', passed: false, detail: 'Network error' });
    }

    // Test 5: Thread listing & missing thread 404 handling
    try {
      const r = await fetch('/api/threads/nonexistent_thread_check');
      results.push({
        name: 'Missing thread lookup returns clean 404',
        passed: r.status === 404,
        detail: `HTTP ${r.status} handled gracefully without server crash`,
      });
    } catch {
      results.push({ name: 'Missing thread lookup returns clean 404', passed: false, detail: 'Network error' });
    }

    setTestResults(results);
    setTestsRunning(false);
  };

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-10 lg:px-10">
      <div>
        <h1 className="font-display text-3xl font-medium tracking-tight text-[#14181C]">
          Course Curriculum & Implementation Lab
        </h1>
        <p className="mt-2 max-w-[66ch] text-sm leading-relaxed text-[#4A525A]">
          Step-by-step walkthrough mapping all five TripMate AI objectives to live interactive tools, automated validation checks, and exportable Python, FastAPI, LangGraph, PostgreSQL, and Docker reference files.
        </p>
      </div>

      {/* 5 Objectives Roadmap */}
      <section className="mt-8 divide-y divide-[#E4E2DC] rounded-xl border border-[#E4E2DC] bg-white">
        {OBJECTIVES.map((obj) => (
          <div key={obj.number} className="grid grid-cols-1 gap-3 p-6 md:grid-cols-12 md:gap-6">
            <div className="md:col-span-1">
              <span className="font-mono text-sm font-medium text-[#0F4C5C] tabular-nums">
                {obj.number}
              </span>
            </div>
            <div className="md:col-span-4">
              <h2 className="font-display text-lg font-medium text-[#14181C]">{obj.title}</h2>
            </div>
            <div className="md:col-span-7">
              <p className="text-sm leading-relaxed text-[#4A525A]">{obj.summary}</p>
              <p className="mt-2 text-xs text-[#6C737A]">{obj.skills}</p>
            </div>
          </div>
        ))}
      </section>

      {/* Interactive Prompt Lab (Objective 2) */}
      <section className="mt-10 rounded-xl border border-[#E4E2DC] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E2DC] pb-4">
          <div>
            <p className="text-xs font-medium text-[#0F4C5C]">Objective 02 · Interactive Sandbox</p>
            <h2 className="mt-1 font-display text-2xl font-medium text-[#14181C]">
              Prompt Engineering Lab
            </h2>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-[#F3F2EE] p-1">
            <button
              type="button"
              onClick={() => setLabMode('structured_json')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                labMode === 'structured_json'
                  ? 'bg-white text-[#14181C] shadow-sm'
                  : 'text-[#4A525A] hover:text-[#14181C]'
              }`}
            >
              Structured JSON
            </button>
            <button
              type="button"
              onClick={() => setLabMode('freeform')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                labMode === 'freeform'
                  ? 'bg-white text-[#14181C] shadow-sm'
                  : 'text-[#4A525A] hover:text-[#14181C]'
              }`}
            >
              Freeform Response
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            <label className="block">
              <span className="text-xs font-semibold text-[#14181C]">System instruction</span>
              <textarea
                rows={4}
                value={labSystem}
                onChange={(e) => setLabSystem(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] px-3 py-2.5 text-xs leading-relaxed text-[#14181C] focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[#14181C]">Sample user request</span>
              <textarea
                rows={3}
                value={labUser}
                onChange={(e) => setLabUser(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] px-3 py-2.5 text-xs leading-relaxed text-[#14181C] focus:border-[#0F4C5C] focus:bg-white focus:outline-none"
              />
            </label>
            <button
              type="button"
              onClick={runPromptLab}
              disabled={labLoading}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F4C5C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0B3A47] disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5" />
              {labLoading ? 'Running prompt…' : 'Run Prompt Test'}
            </button>
            {labError ? <p className="text-xs text-[#B91C1C]">{labError}</p> : null}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-semibold text-[#14181C]">Model output</span>
              {labDuration !== null ? (
                <span className="font-mono text-[11px] text-[#6C737A] tabular-nums">
                  {labDuration}ms
                </span>
              ) : null}
            </div>
            <pre className="h-[260px] overflow-auto rounded-lg border border-[#E4E2DC] bg-[#FAF9F7] p-4 font-mono text-xs leading-relaxed text-[#14181C] whitespace-pre-wrap">
              {labOutput || (labLoading ? 'Awaiting response…' : 'Run the prompt test to inspect structured vs. freeform output.')}
            </pre>
          </div>
        </div>
      </section>

      {/* Automated Evaluation & Testing Suite (Objective 5) */}
      <section className="mt-10 rounded-xl border border-[#E4E2DC] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E2DC] pb-4">
          <div>
            <p className="text-xs font-medium text-[#0F4C5C]">Objective 05 · Live Verification</p>
            <h2 className="mt-1 font-display text-2xl font-medium text-[#14181C]">
              Validation & Reliability Suite
            </h2>
          </div>
          <button
            type="button"
            onClick={runEvaluationSuite}
            disabled={testsRunning}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F4C5C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0B3A47] disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5" />
            {testsRunning ? 'Running checks…' : 'Run Validation Checks'}
          </button>
        </div>

        {testResults.length === 0 ? (
          <p className="mt-4 text-sm text-[#6C737A]">
            Execute live assertions against the server health, input validation, and error-handling endpoints.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-[#E4E2DC]">
            {testResults.map((t) => (
              <div key={t.name} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-medium text-[#14181C]">{t.name}</p>
                  <p className="text-xs text-[#6C737A]">{t.detail}</p>
                </div>
                <span
                  className={`font-mono text-xs font-medium ${
                    t.passed ? 'text-[#15803D]' : 'text-[#B91C1C]'
                  }`}
                >
                  {t.passed ? 'PASS' : 'FAIL'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Reference Blueprints (Python/FastAPI/LangGraph/Postgres/Docker) */}
      <section className="mt-10 rounded-xl border border-[#E4E2DC] bg-white p-6">
        <div className="border-b border-[#E4E2DC] pb-4">
          <p className="text-xs font-medium text-[#0F4C5C]">Downloadable Course Deliverables</p>
          <h2 className="mt-1 font-display text-2xl font-medium text-[#14181C]">
            FastAPI, LangGraph & Docker Reference Code
          </h2>
          <p className="mt-1 text-xs text-[#4A525A]">
            Pair this live web application with the complete Python / FastAPI / PostgreSQL checkpointing blueprint for local Docker evaluation.
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-1 lg:col-span-4">
            {blueprints.map((file) => {
              const isSelected = file.id === selectedFile?.id;
              return (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => setSelectedFileId(file.id)}
                  className={`w-full rounded-lg px-3.5 py-2.5 text-left transition-colors ${
                    isSelected ? 'bg-[#EEF5F7] text-[#14181C]' : 'hover:bg-[#FAF9F7] text-[#4A525A]'
                  }`}
                >
                  <p className="font-mono text-xs font-medium text-[#0F4C5C]">{file.filename}</p>
                  <p className="mt-0.5 text-xs text-[#4A525A]">{file.title}</p>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8">
            {selectedFile ? (
              <div>
                <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#14181C]">{selectedFile.title}</h3>
                    <p className="mt-0.5 text-xs text-[#4A525A]">{selectedFile.description}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopy(selectedFile)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E2DC] bg-white px-3 py-1.5 text-xs font-medium text-[#14181C] hover:bg-[#F3F2EE]"
                    >
                      {copiedId === selectedFile.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#15803D]" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" /> Copy
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(selectedFile)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E2DC] bg-white px-3 py-1.5 text-xs font-medium text-[#14181C] hover:bg-[#F3F2EE]"
                    >
                      <Download className="h-3.5 w-3.5" /> Download
                    </button>
                  </div>
                </div>
                <pre className="max-h-[420px] overflow-auto rounded-lg border border-[#E4E2DC] bg-[#14181C] p-4 font-mono text-xs leading-relaxed text-[#E9EEF1]">
                  {selectedFile.code}
                </pre>
              </div>
            ) : (
              <p className="text-sm text-[#6C737A]">Loading blueprint files…</p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
