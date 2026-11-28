import React from "react";
import { RotateCcw } from "lucide-react";
import { SELECTOR_PRESETS } from "../lib/scriptTemplates.ts";
import type { SelectorConfig, SelectorPresetId } from "../types/poll.ts";

interface SelectorEditorProps {
  selectors: SelectorConfig;
  onChangeSelectors: (next: SelectorConfig) => void;
}

export function SelectorEditor({ selectors, onChangeSelectors }: SelectorEditorProps) {
  const handlePresetChange = (presetId: SelectorPresetId) => {
    onChangeSelectors({ ...SELECTOR_PRESETS[presetId] });
  };

  const updateField = <K extends keyof SelectorConfig>(key: K, value: SelectorConfig[K]) => {
    onChangeSelectors({
      ...selectors,
      presetId: key === "presetId" ? (value as SelectorPresetId) : "custom",
      [key]: value,
    });
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 text-balance">
            DOM Selectors & Timing Rules
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Match the poll container and option buttons in your browser tab. Updates apply automatically to all generated scripts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => handlePresetChange("pw-live")}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap self-start shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset to PW Live</span>
        </button>
      </section>

      {/* Preset Tabs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {(Object.keys(SELECTOR_PRESETS) as SelectorPresetId[]).map((presetKey) => {
          const preset = SELECTOR_PRESETS[presetKey];
          const active = selectors.presetId === presetKey;
          return (
            <button
              key={presetKey}
              type="button"
              onClick={() => handlePresetChange(presetKey)}
              className={`text-left p-4 rounded-xl border transition-colors ${
                active
                  ? "bg-sky-50 border-sky-600 text-slate-900"
                  : "bg-white border-slate-200 text-slate-700 hover:border-slate-300"
              }`}
            >
              <div className="text-sm font-semibold text-slate-900">{preset.name}</div>
              <div className="text-xs font-mono text-slate-500 truncate mt-1">
                {preset.optionSelector}
              </div>
            </button>
          );
        })}
      </section>

      {/* Selector Fields */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="sel-container"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Poll Container Selector
            </label>
            <input
              id="sel-container"
              type="text"
              value={selectors.pollContainerSelector}
              onChange={(e) => updateField("pollContainerSelector", e.target.value)}
              className="w-full px-3 py-2 font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Watched by MutationObserver to trigger instant detection when a poll mounts.
            </p>
          </div>

          <div>
            <label
              htmlFor="sel-question"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Question Text Selector
            </label>
            <input
              id="sel-question"
              type="text"
              value={selectors.questionSelector}
              onChange={(e) => updateField("questionSelector", e.target.value)}
              className="w-full px-3 py-2 font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              If empty or short at runtime, slide screenshot vision is used automatically.
            </p>
          </div>

          <div>
            <label
              htmlFor="sel-option"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Clickable Option Buttons Selector
            </label>
            <input
              id="sel-option"
              type="text"
              value={selectors.optionSelector}
              onChange={(e) => updateField("optionSelector", e.target.value)}
              className="w-full px-3 py-2 font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Matched in DOM order (0 = A, 1 = B, 2 = C, 3 = D) for instant click dispatch.
            </p>
          </div>

          <div>
            <label
              htmlFor="sel-submit"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Submit Button Selector (Optional)
            </label>
            <input
              id="sel-submit"
              type="text"
              value={selectors.submitButtonSelector}
              onChange={(e) => updateField("submitButtonSelector", e.target.value)}
              className="w-full px-3 py-2 font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Clicked immediately after selecting the option if visible on screen.
            </p>
          </div>

          <div>
            <label
              htmlFor="sel-video"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Live Video / Slide Area Selector
            </label>
            <input
              id="sel-video"
              type="text"
              value={selectors.videoAreaSelector}
              onChange={(e) => updateField("videoAreaSelector", e.target.value)}
              className="w-full px-3 py-2 font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Cropped target captured when reading questions shown on the teacher&apos;s slide.
            </p>
          </div>

          <div>
            <label
              htmlFor="click-delay"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Pre-Click Delay (ms)
            </label>
            <input
              id="click-delay"
              type="number"
              min={0}
              max={5000}
              step={50}
              value={selectors.clickDelayMs}
              onChange={(e) =>
                updateField("clickDelayMs", Math.max(0, Number(e.target.value) || 0))
              }
              className="w-full px-3 py-2 font-mono text-xs tabular-nums bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Keep at 0 ms for fastest leaderboard submission during live sessions.
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center gap-6">
          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={selectors.autoClickEnabled}
              onChange={(e) => updateField("autoClickEnabled", e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-sky-600"
            />
            <span className="text-sm font-medium text-slate-800">
              Auto-click winning option immediately
            </span>
          </label>

          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={selectors.captureScreenshotFallback}
              onChange={(e) => updateField("captureScreenshotFallback", e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-sky-600"
            />
            <span className="text-sm font-medium text-slate-800">
              Capture video slide screenshot when poll text is blank
            </span>
          </label>
        </div>
      </section>
    </div>
  );
}
