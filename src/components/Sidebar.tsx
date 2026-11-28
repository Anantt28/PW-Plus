import React from "react";
import {
  Activity,
  Terminal,
  SlidersHorizontal,
  Play,
  RefreshCw,
  Copy,
  Check,
  X,
} from "lucide-react";
import type { AgentHeartbeat, SpeedProfile } from "../types/poll.ts";

export type NavSection = "overview" | "scripts" | "selectors" | "simulator";

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  sessionId: string;
  onRegenerateSession: () => void;
  speedProfile: SpeedProfile;
  onChangeSpeedProfile: (profile: SpeedProfile) => void;
  sseConnected: boolean;
  heartbeat: AgentHeartbeat | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "overview", label: "Bridge Overview", icon: Activity },
  { id: "scripts", label: "Laptop Scripts", icon: Terminal },
  { id: "selectors", label: "DOM Selectors", icon: SlidersHorizontal },
  { id: "simulator", label: "Poll Simulator", icon: Play },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  sessionId,
  onRegenerateSession,
  speedProfile,
  onChangeSpeedProfile,
  sseConnected,
  heartbeat,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [copiedSid, setCopiedSid] = React.useState(false);

  const isAgentOnline = React.useMemo(() => {
    if (!heartbeat) return false;
    const ageMs = Date.now() - new Date(heartbeat.lastSeenAt).getTime();
    return ageMs < 35000;
  }, [heartbeat]);

  const handleCopySession = async () => {
    await navigator.clipboard.writeText(sessionId).catch(() => {});
    setCopiedSid(true);
    setTimeout(() => setCopiedSid(false), 1500);
  };

  const content = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200 px-4 py-5">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            PW Pulse
          </span>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav aria-label="Workspace Navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectSection(item.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-slate-200 space-y-3 px-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Solver Speed</span>
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {(
              [
                { id: "ultra-fast", label: "Ultra-Fast", sub: "Flash Lite · Minimal" },
                { id: "balanced", label: "Balanced", sub: "Hydrogen · Low Think" },
                { id: "accurate", label: "Deep STEM", sub: "Hydrogen · High Think" },
              ] as const
            ).map((mode) => {
              const selected = speedProfile === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onChangeSpeedProfile(mode.id)}
                  className={`text-left px-3 py-2 rounded-lg border transition-colors ${
                    selected
                      ? "bg-sky-50 border-sky-600 text-slate-900"
                      : "bg-white border-slate-200 text-slate-600 hover:border-slate-300"
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900 whitespace-nowrap">
                    {mode.label}
                  </div>
                  <div className="text-[11px] text-slate-500 whitespace-nowrap truncate">
                    {mode.sub}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="pt-4 border-t border-slate-200 space-y-3 px-2">
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-medium text-slate-500">Bridge Session</span>
            <button
              type="button"
              onClick={onRegenerateSession}
              title="Generate new session ID"
              className="text-xs text-slate-500 hover:text-slate-900 flex items-center gap-1 whitespace-nowrap"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Rotate</span>
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
            <code className="font-mono text-xs text-slate-800 truncate">{sessionId}</code>
            <button
              type="button"
              onClick={handleCopySession}
              aria-label="Copy session ID"
              className="text-slate-500 hover:text-slate-900 shrink-0"
            >
              {copiedSid ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        <div className="space-y-1 text-xs">
          <div className="flex items-center justify-between text-slate-600">
            <span>Stream</span>
            <span className={sseConnected ? "font-medium text-emerald-700" : "font-medium text-amber-700"}>
              {sseConnected ? "Listening" : "Reconnecting"}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-600">
            <span>Laptop Agent</span>
            <span className={isAgentOnline ? "font-medium text-emerald-700" : "text-slate-500"}>
              {isAgentOnline ? "Attached" : "Awaiting Script"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {content}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10">{content}</aside>
        </div>
      )}
    </>
  );
}
