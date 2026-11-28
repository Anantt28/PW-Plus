import React from "react";
import { Search, Trash2, ChevronDown, ChevronRight, Terminal, Play } from "lucide-react";
import type { AgentHeartbeat, BridgeSource, SolvePollResponse } from "../types/poll.ts";

interface BridgeOverviewProps {
  loading: boolean;
  error: string | null;
  heartbeat: AgentHeartbeat | null;
  history: SolvePollResponse[];
  onClearHistory: () => void;
  onNavigateScripts: () => void;
  onNavigateSimulator: () => void;
}

export function BridgeOverview({
  loading,
  error,
  heartbeat,
  history,
  onClearHistory,
  onNavigateScripts,
  onNavigateSimulator,
}: BridgeOverviewProps) {
  const [search, setSearch] = React.useState("");
  const [sourceFilter, setSourceFilter] = React.useState<"all" | BridgeSource>("all");
  const [expandedId, setExpandedId] = React.useState<string | null>(null);

  const isAgentOnline = React.useMemo(() => {
    if (!heartbeat) return false;
    return Date.now() - new Date(heartbeat.lastSeenAt).getTime() < 35000;
  }, [heartbeat]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return history.filter((item) => {
      if (sourceFilter !== "all" && item.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.optionLabel.toLowerCase().includes(q) ||
        item.reasoning.toLowerCase().includes(q)
      );
    });
  }, [history, search, sourceFilter]);

  const metrics = React.useMemo(() => {
    if (history.length === 0) {
      return {
        total: 0,
        medianSolveMs: null as number | null,
        avgConfidence: null as number | null,
      };
    }
    const sorted = [...history].map((h) => h.solveMs).sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const medianSolveMs =
      sorted.length % 2 === 0
        ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
        : sorted[mid];
    const avgConfidence = Math.round(
      (history.reduce((acc, h) => acc + h.confidence, 0) / history.length) * 100
    );
    return {
      total: history.length,
      medianSolveMs,
      avgConfidence,
    };
  }, [history]);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 text-balance">
            Live Laptop Bridge & Solve Feed
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Monitor polls detected by your laptop browser script in real time and inspect answer accuracy and response latency.
          </p>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm"
        >
          {error}
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Polls Answered</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {metrics.total}
          </div>
          <div className="mt-1 text-xs text-slate-500">Current session count</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Median Solve Time</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {metrics.medianSolveMs !== null ? `${metrics.medianSolveMs} ms` : "—"}
          </div>
          <div className="mt-1 text-xs text-slate-500">Server inference latency</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Mean Confidence</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {metrics.avgConfidence !== null ? `${metrics.avgConfidence}%` : "—"}
          </div>
          <div className="mt-1 text-xs text-slate-500">Verified choice certainty</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Laptop Browser Status</div>
          <div
            className={`mt-2 text-lg font-semibold ${
              isAgentOnline ? "text-emerald-700" : "text-slate-800"
            }`}
          >
            {isAgentOnline ? "Connected" : "Awaiting Script"}
          </div>
          <div className="mt-1 text-xs text-slate-500 truncate">
            {heartbeat
              ? `${heartbeat.agentType} · ${heartbeat.pageTitle || heartbeat.pageUrl}`
              : "Run agent or userscript on laptop"}
          </div>
        </div>
      </section>

      {/* Solve History Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "playwright", label: "Playwright" },
                  { id: "userscript", label: "Userscript" },
                  { id: "console", label: "Console" },
                  { id: "simulator", label: "Simulator" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSourceFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    sourceFilter === tab.id
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter questions or answers..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600"
              />
            </div>

            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 border border-slate-200 rounded-lg hover:bg-red-50 hover:border-red-200 transition-colors whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="divide-y divide-slate-100">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="px-4 py-3 flex items-center justify-between gap-4 animate-pulse">
                <div className="h-4 bg-slate-100 rounded w-1/2" />
                <div className="h-4 bg-slate-100 rounded w-16" />
                <div className="h-4 bg-slate-100 rounded w-20" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-14 text-center max-w-md mx-auto">
            <h2 className="font-display text-base font-semibold text-slate-900">
              {history.length === 0 ? "No polls recorded yet" : "No matching polls found"}
            </h2>
            <p className="text-sm text-slate-500 mt-1.5">
              {history.length === 0
                ? "Connect your laptop browser using the Playwright CDP agent or Tampermonkey userscript, or run a live poll test in the simulator."
                : "Adjust your search query or source filter to inspect previous poll responses."}
            </p>
            {history.length === 0 && (
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onNavigateScripts}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <Terminal className="w-3.5 h-3.5" />
                  <span>Get Laptop Script</span>
                </button>
                <button
                  type="button"
                  onClick={onNavigateSimulator}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Run Poll Simulator</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 pl-4 pr-2 w-8" aria-label="Expand" />
                  <th className="py-2.5 px-3">Question</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Source</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Answer</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Confidence</th>
                  <th className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap">Solve Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((item) => {
                  const isOpen = expandedId === item.id;
                  const timeStr = new Date(item.timestamp).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  });
                  return (
                    <React.Fragment key={item.id}>
                      <tr
                        onClick={() => setExpandedId(isOpen ? null : item.id)}
                        className="hover:bg-slate-50 cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 pl-4 pr-2 text-slate-400">
                          {isOpen ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </td>
                        <td className="py-2.5 px-3 max-w-md">
                          <div className="font-medium text-slate-900 truncate">
                            {item.question}
                          </div>
                          <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                            {timeStr} · {item.modelUsed}
                            {item.hadImage ? " · slide vision" : ""}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-600 capitalize whitespace-nowrap">
                          {item.source}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="font-mono font-semibold text-emerald-700">
                            Option {item.optionLabel}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {Math.round(item.confidence * 100)}%
                        </td>
                        <td className="py-2.5 pl-3 pr-4 text-right font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                          {item.solveMs} ms
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-slate-50/70">
                          <td colSpan={6} className="px-10 py-4 text-xs text-slate-700 space-y-3">
                            <div>
                              <span className="font-semibold text-slate-900">Full Question: </span>
                              <span>{item.question}</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {item.options.map((opt, idx) => {
                                const isChosen = idx === item.optionIndex;
                                return (
                                  <div
                                    key={idx}
                                    className={`px-3 py-2 rounded-lg border ${
                                      isChosen
                                        ? "bg-emerald-50 border-emerald-300 text-emerald-950 font-medium"
                                        : "bg-white border-slate-200 text-slate-600"
                                    }`}
                                  >
                                    <span className="font-mono mr-2">
                                      {String.fromCharCode(65 + idx)}.
                                    </span>
                                    <span>{opt}</span>
                                  </div>
                                );
                              })}
                            </div>
                            <div className="text-slate-600">
                              <span className="font-semibold text-slate-900">Reasoning: </span>
                              <span>{item.reasoning}</span>
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                              DOM detect: {item.detectMs} ms · API solve: {item.solveMs} ms · End-to-end: {item.totalMs} ms
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
