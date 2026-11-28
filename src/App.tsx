/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Menu, Download } from "lucide-react";
import { Sidebar, type NavSection } from "./components/Sidebar.tsx";
import { BridgeOverview } from "./components/BridgeOverview.tsx";
import { ScriptStudio } from "./components/ScriptStudio.tsx";
import { SelectorEditor } from "./components/SelectorEditor.tsx";
import { PollSimulator } from "./components/PollSimulator.tsx";
import { SELECTOR_PRESETS } from "./lib/scriptTemplates.ts";
import type {
  AgentHeartbeat,
  SelectorConfig,
  SessionSnapshot,
  SolvePollResponse,
  SpeedProfile,
} from "./types/poll.ts";

const STORAGE_SESSION_KEY = "pw_pulse_session_id";
const STORAGE_SPEED_KEY = "pw_pulse_speed_profile";
const STORAGE_SELECTORS_KEY = "pw_pulse_selectors";

function createSessionId(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `pw-${hex}`;
}

function getInitialSessionId(): string {
  try {
    const saved = localStorage.getItem(STORAGE_SESSION_KEY);
    if (saved && /^[a-zA-Z0-9_-]{4,64}$/.test(saved)) return saved;
    const fresh = createSessionId();
    localStorage.setItem(STORAGE_SESSION_KEY, fresh);
    return fresh;
  } catch {
    return createSessionId();
  }
}

function getInitialSpeedProfile(): SpeedProfile {
  try {
    const saved = localStorage.getItem(STORAGE_SPEED_KEY);
    if (saved === "ultra-fast" || saved === "balanced" || saved === "accurate") {
      return saved;
    }
  } catch {}
  return "balanced";
}

function getInitialSelectors(): SelectorConfig {
  try {
    const saved = localStorage.getItem(STORAGE_SELECTORS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<SelectorConfig>;
      if (parsed && typeof parsed.pollContainerSelector === "string") {
        return { ...SELECTOR_PRESETS["pw-live"], ...parsed };
      }
    }
  } catch {}
  return { ...SELECTOR_PRESETS["pw-live"] };
}

const SECTION_TITLES: Record<NavSection, string> = {
  overview: "Bridge Overview",
  scripts: "Laptop Scripts",
  selectors: "DOM Selectors",
  simulator: "Poll Simulator",
};

export default function App() {
  const [activeSection, setActiveSection] = React.useState<NavSection>("overview");
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const [sessionId, setSessionId] = React.useState<string>(getInitialSessionId);
  const [speedProfile, setSpeedProfile] = React.useState<SpeedProfile>(getInitialSpeedProfile);
  const [selectors, setSelectors] = React.useState<SelectorConfig>(getInitialSelectors);

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [sseConnected, setSseConnected] = React.useState(false);
  const [heartbeat, setHeartbeat] = React.useState<AgentHeartbeat | null>(null);
  const [history, setHistory] = React.useState<SolvePollResponse[]>([]);

  const apiOrigin = typeof window !== "undefined" ? window.location.origin : "";

  const handleRegenerateSession = () => {
    const fresh = createSessionId();
    setSessionId(fresh);
    setHeartbeat(null);
    setHistory([]);
    try {
      localStorage.setItem(STORAGE_SESSION_KEY, fresh);
    } catch {}
  };

  const handleChangeSpeedProfile = (profile: SpeedProfile) => {
    setSpeedProfile(profile);
    try {
      localStorage.setItem(STORAGE_SPEED_KEY, profile);
    } catch {}
  };

  const handleChangeSelectors = (next: SelectorConfig) => {
    setSelectors(next);
    try {
      localStorage.setItem(STORAGE_SELECTORS_KEY, JSON.stringify(next));
    } catch {}
  };

  // Subscribe to Server-Sent Events for real-time laptop agent updates
  React.useEffect(() => {
    setLoading(true);
    setError(null);
    const url = `/api/sessions/${encodeURIComponent(sessionId)}/stream`;
    const eventSource = new EventSource(url);

    eventSource.onopen = () => {
      setSseConnected(true);
    };

    eventSource.addEventListener("snapshot", (evt) => {
      try {
        const data = JSON.parse((evt as MessageEvent).data) as SessionSnapshot;
        setHeartbeat(data.heartbeat);
        setHistory(Array.isArray(data.history) ? data.history : []);
        setLoading(false);
      } catch {
        setLoading(false);
      }
    });

    eventSource.addEventListener("heartbeat", (evt) => {
      try {
        const hb = JSON.parse((evt as MessageEvent).data) as AgentHeartbeat;
        setHeartbeat(hb);
      } catch {}
    });

    eventSource.addEventListener("solve", (evt) => {
      try {
        const solve = JSON.parse((evt as MessageEvent).data) as SolvePollResponse;
        setHistory((prev) => {
          if (prev.some((item) => item.id === solve.id)) return prev;
          return [solve, ...prev].slice(0, 50);
        });
      } catch {}
    });

    eventSource.addEventListener("cleared", () => {
      setHistory([]);
    });

    eventSource.onerror = () => {
      setSseConnected(false);
      setLoading(false);
    };

    return () => {
      eventSource.close();
      setSseConnected(false);
    };
  }, [sessionId]);

  const handleClearHistory = async () => {
    try {
      const res = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/history`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Could not clear session history");
      setHistory([]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to clear session history");
    }
  };

  const downloadAgentUrl = `/api/scripts/playwright-agent.mjs?sessionId=${encodeURIComponent(
    sessionId
  )}&preset=${encodeURIComponent(selectors.presetId)}&speedProfile=${encodeURIComponent(
    speedProfile
  )}&origin=${encodeURIComponent(apiOrigin)}`;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        sessionId={sessionId}
        onRegenerateSession={handleRegenerateSession}
        speedProfile={speedProfile}
        onChangeSpeedProfile={handleChangeSpeedProfile}
        sseConnected={sseConnected}
        heartbeat={heartbeat}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb trail left, 1 primary action right */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs sm:text-sm min-w-0 truncate">
              <span className="font-medium text-slate-500 whitespace-nowrap">PW Pulse</span>
              <span className="text-slate-300" aria-hidden="true">/</span>
              <span className="font-mono text-xs text-slate-500 hidden sm:inline whitespace-nowrap">
                {sessionId}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {SECTION_TITLES[activeSection]}
              </span>
            </nav>
          </div>

          <a
            href={downloadAgentUrl}
            download="pw-poll-agent.mjs"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Agent</span>
          </a>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-7">
          {activeSection === "overview" && (
            <BridgeOverview
              loading={loading}
              error={error}
              heartbeat={heartbeat}
              history={history}
              onClearHistory={handleClearHistory}
              onNavigateScripts={() => setActiveSection("scripts")}
              onNavigateSimulator={() => setActiveSection("simulator")}
            />
          )}

          {activeSection === "scripts" && (
            <ScriptStudio
              apiOrigin={apiOrigin}
              sessionId={sessionId}
              speedProfile={speedProfile}
              selectors={selectors}
            />
          )}

          {activeSection === "selectors" && (
            <SelectorEditor
              selectors={selectors}
              onChangeSelectors={handleChangeSelectors}
            />
          )}

          {activeSection === "simulator" && (
            <PollSimulator
              sessionId={sessionId}
              speedProfile={speedProfile}
            />
          )}
        </main>
      </div>
    </div>
  );
}
