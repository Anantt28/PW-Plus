import React from "react";
import { Copy, Check, Download, ExternalLink } from "lucide-react";
import {
  generateConsoleSnippet,
  generatePlaywrightAgentScript,
  generateUserscript,
} from "../lib/scriptTemplates.ts";
import type { SelectorConfig, SpeedProfile } from "../types/poll.ts";

type ScriptMethod = "playwright" | "userscript" | "console";
type OsType = "windows" | "macos" | "linux";
type BrowserType = "brave" | "chrome" | "edge";

interface ScriptStudioProps {
  apiOrigin: string;
  sessionId: string;
  speedProfile: SpeedProfile;
  selectors: SelectorConfig;
}

const BROWSER_LAUNCH_COMMANDS: Record<BrowserType, Record<OsType, string>> = {
  brave: {
    windows:
      '"C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe" --remote-debugging-port=9222 --user-data-dir="%TEMP%\\pw-brave"',
    macos:
      '/Applications/Brave\\ Browser.app/Contents/MacOS/Brave\\ Browser --remote-debugging-port=9222 --user-data-dir="/tmp/pw-brave"',
    linux:
      'brave-browser --remote-debugging-port=9222 --user-data-dir="/tmp/pw-brave"',
  },
  chrome: {
    windows:
      '"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --remote-debugging-port=9222 --user-data-dir="%TEMP%\\pw-chrome"',
    macos:
      '/Applications/Google\\ Chrome.app/Contents/MacOS/Google\\ Chrome --remote-debugging-port=9222 --user-data-dir="/tmp/pw-chrome"',
    linux:
      'google-chrome --remote-debugging-port=9222 --user-data-dir="/tmp/pw-chrome"',
  },
  edge: {
    windows:
      '"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe" --remote-debugging-port=9222 --user-data-dir="%TEMP%\\pw-edge"',
    macos:
      '/Applications/Microsoft\\ Edge.app/Contents/MacOS/Microsoft\\ Edge --remote-debugging-port=9222 --user-data-dir="/tmp/pw-edge"',
    linux:
      'microsoft-edge --remote-debugging-port=9222 --user-data-dir="/tmp/pw-edge"',
  },
};

export function ScriptStudio({
  apiOrigin,
  sessionId,
  speedProfile,
  selectors,
}: ScriptStudioProps) {
  const [method, setMethod] = React.useState<ScriptMethod>("playwright");
  const [browser, setBrowser] = React.useState<BrowserType>("brave");
  const [os, setOs] = React.useState<OsType>("windows");
  const [copiedCode, setCopiedCode] = React.useState(false);
  const [copiedCmd, setCopiedCmd] = React.useState(false);

  const generatedCode = React.useMemo(() => {
    const opts = { apiOrigin, sessionId, speedProfile, selectors };
    if (method === "playwright") return generatePlaywrightAgentScript(opts);
    if (method === "userscript") return generateUserscript(opts);
    return generateConsoleSnippet(opts);
  }, [apiOrigin, sessionId, speedProfile, selectors, method]);

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(generatedCode).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1600);
  };

  const handleCopyLaunchCmd = async () => {
    await navigator.clipboard.writeText(BROWSER_LAUNCH_COMMANDS[browser][os]).catch(() => {});
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 1600);
  };

  const handleDownloadFile = () => {
    const filename =
      method === "playwright"
        ? "pw-poll-agent.mjs"
        : method === "userscript"
          ? "pw-pulse-autosolver.user.js"
          : "pw-pulse-console.js";
    const blob = new Blob([generatedCode], { type: "application/javascript;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 text-balance">
            Laptop Browser Automation Scripts
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Attach directly to Brave, Chrome, or Edge on your laptop to watch for live polls with zero polling delay and click the right option immediately.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {(
            [
              { id: "playwright", label: "Playwright / CDP" },
              { id: "userscript", label: "Tampermonkey" },
              { id: "console", label: "Console Injector" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMethod(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                method === tab.id
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {method === "playwright" && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                01. Connect Your Laptop Browser via CDP
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Start Brave, Chrome, or Edge with remote debugging enabled (bypasses browser shields), or let Playwright launch a persistent window.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: "brave", label: "Brave" },
                    { id: "chrome", label: "Chrome" },
                    { id: "edge", label: "Edge" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setBrowser(item.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      browser === item.id
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: "windows", label: "Windows" },
                    { id: "macos", label: "macOS" },
                    { id: "linux", label: "Linux" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setOs(item.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      os === item.id
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 bg-slate-950 text-slate-100 rounded-lg px-4 py-3">
            <code className="font-mono text-xs overflow-x-auto whitespace-nowrap">
              {BROWSER_LAUNCH_COMMANDS[browser][os]}
            </code>
            <button
              type="button"
              onClick={handleCopyLaunchCmd}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {copiedCmd ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCmd ? "Copied" : "Copy"}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1 text-xs text-slate-600">
            <div>
              <div className="font-semibold text-slate-900">Step 1 · Install Playwright</div>
              <div className="mt-1 font-mono text-[11px] bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-800">
                npm install playwright
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-900">Step 2 · Save Agent Script</div>
              <p className="mt-1">
                Download <span className="font-mono text-slate-900">pw-poll-agent.mjs</span> below into the same folder.
              </p>
            </div>
            <div>
              <div className="font-semibold text-slate-900">Step 3 · Run Agent</div>
              <div className="mt-1 font-mono text-[11px] bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-800">
                node pw-poll-agent.mjs
              </div>
            </div>
          </div>
        </section>
      )}

      {method === "userscript" && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Tampermonkey Auto-Attachment (Brave, Chrome, Edge)
            </h2>
            <a
              href={apiOrigin}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap self-start shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open PW Pulse in New Tab</span>
            </a>
          </div>
          <p className="text-sm text-slate-600">
            Copy the updated script below into Tampermonkey (it uses <span className="font-mono text-xs text-slate-900">GM_xmlhttpRequest</span> to bypass page security limits). Then click <strong>Open PW Pulse in New Tab</strong> above once so Brave saves your login cookie directly for this address, and refresh your <span className="font-mono text-xs text-slate-900">pw.live</span> tab.
          </p>
        </section>
      )}

      {method === "console" && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Instant DevTools Console Injector (Brave, Chrome, Edge)
          </h2>
          <p className="text-sm text-slate-600">
            Open DevTools on your active Brave tab (<span className="font-mono text-xs">Ctrl+Shift+J</span> on Windows/Linux or{" "}
            <span className="font-mono text-xs">Cmd+Option+J</span> on macOS), paste the snippet below, and press Enter. Note: If Brave prompts you to type <span className="font-mono text-xs">allow pasting</span> first, type it once and then paste.
          </p>
        </section>
      )}

      {/* Script Code Preview */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <div className="text-xs text-slate-600 font-mono">
            <span>
              {method === "playwright"
                ? "pw-poll-agent.mjs"
                : method === "userscript"
                  ? "pw-pulse-autosolver.user.js"
                  : "devtools-console-injector.js"}
            </span>
            <span className="mx-2 text-slate-400">·</span>
            <span>Session {sessionId}</span>
            <span className="mx-2 text-slate-400">·</span>
            <span>{selectors.name}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCode ? "Copied Script" : "Copy Script"}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadFile}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
          </div>
        </div>

        <pre className="p-4 bg-slate-950 text-slate-100 font-mono text-xs leading-relaxed overflow-x-auto max-h-[520px]">
          <code>{generatedCode}</code>
        </pre>
      </section>
    </div>
  );
}
