import React from "react";
import { Play, Upload, CheckCircle2, RotateCcw, Image as ImageIcon } from "lucide-react";
import type { SolvePollResponse, SpeedProfile } from "../types/poll.ts";

interface SamplePoll {
  id: string;
  subject: string;
  question: string;
  options: string[];
}

const SAMPLE_POLLS: SamplePoll[] = [
  {
    id: "physics-kinematics",
    subject: "Physics · Projectile Motion",
    question:
      "A ball is projected horizontally from the top of a 45 m high tower with speed 20 m/s. Taking g = 10 m/s², find the horizontal range when it hits the ground.",
    options: ["30 m", "45 m", "60 m", "90 m"],
  },
  {
    id: "chemistry-goc",
    subject: "Organic Chemistry · Acidity",
    question:
      "Which of the following substituted phenols has the lowest pKa value (strongest acid) in aqueous medium?",
    options: [
      "p-Methylphenol",
      "Phenol",
      "p-Methoxyphenol",
      "p-Nitrophenol",
    ],
  },
  {
    id: "math-calculus",
    subject: "Mathematics · Definite Integrals",
    question:
      "Evaluate the definite integral of sin²(x) from x = 0 to x = π/2.",
    options: ["π/8", "π/4", "π/2", "1/2"],
  },
];

interface PollSimulatorProps {
  sessionId: string;
  speedProfile: SpeedProfile;
}

export function PollSimulator({ sessionId, speedProfile }: PollSimulatorProps) {
  const [selectedSampleId, setSelectedSampleId] = React.useState<string>(SAMPLE_POLLS[0].id);
  const [question, setQuestion] = React.useState(SAMPLE_POLLS[0].question);
  const [options, setOptions] = React.useState<string[]>(SAMPLE_POLLS[0].options);
  const [imagePreview, setImagePreview] = React.useState<string | null>(null);
  const [imageBase64, setImageBase64] = React.useState<string | undefined>(undefined);
  const [imageMimeType, setImageMimeType] = React.useState<string>("image/jpeg");

  const [pollOpen, setPollOpen] = React.useState(false);
  const [solving, setSolving] = React.useState(false);
  const [result, setResult] = React.useState<SolvePollResponse | null>(null);
  const [clickedIndex, setClickedIndex] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [roundTripMs, setRoundTripMs] = React.useState<number | null>(null);

  const pollContainerRef = React.useRef<HTMLDivElement | null>(null);
  const triggeredAtRef = React.useRef<number>(0);

  const handleLoadSample = (sample: SamplePoll) => {
    setSelectedSampleId(sample.id);
    setQuestion(sample.question);
    setOptions([...sample.options]);
    setImagePreview(null);
    setImageBase64(undefined);
    setPollOpen(false);
    setResult(null);
    setClickedIndex(null);
    setError(null);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      setImagePreview(dataUrl);
      const base64Part = dataUrl.split(",")[1] || "";
      setImageBase64(base64Part);
      setImageMimeType(file.type || "image/jpeg");
    };
    reader.readAsDataURL(file);
  };

  const runObserverSolve = React.useCallback(
    async (detectMs: number) => {
      setSolving(true);
      setError(null);
      const reqStart = performance.now();
      try {
        const res = await fetch("/api/solve-poll", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question,
            options: options.filter((o) => o.trim().length > 0),
            imageBase64,
            imageMimeType,
            speedProfile,
            sessionId,
            source: "simulator",
            detectMs,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to solve poll");
        }
        const total = Math.round(performance.now() - reqStart);
        setRoundTripMs(total);
        setResult(data as SolvePollResponse);
        setClickedIndex(data.optionIndex);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Poll solve request failed");
      } finally {
        setSolving(false);
      }
    },
    [question, options, imageBase64, imageMimeType, speedProfile, sessionId]
  );

  // Real MutationObserver watching the simulated poll mount just like the laptop browser script
  React.useEffect(() => {
    if (!pollOpen || !pollContainerRef.current) return;
    const container = pollContainerRef.current;
    let solvedOnce = false;

    const observer = new MutationObserver(() => {
      if (solvedOnce) return;
      const buttons = container.querySelectorAll("[data-sim-option]");
      if (buttons.length >= 2) {
        solvedOnce = true;
        const detectMs = Math.max(0, Math.round(performance.now() - triggeredAtRef.current));
        void runObserverSolve(detectMs);
      }
    });

    observer.observe(container, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [pollOpen, runObserverSolve]);

  const handleTriggerPoll = () => {
    setResult(null);
    setClickedIndex(null);
    setError(null);
    setRoundTripMs(null);
    setPollOpen(false);
    // Defer one tick so MutationObserver observes fresh DOM mount
    requestAnimationFrame(() => {
      triggeredAtRef.current = performance.now();
      setPollOpen(true);
    });
  };

  const handleReset = () => {
    setPollOpen(false);
    setResult(null);
    setClickedIndex(null);
    setError(null);
    setRoundTripMs(null);
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 text-balance">
            Live Poll Simulator & Latency Benchmarker
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Test the exact MutationObserver detection and Gemini solver pipeline on sample questions or slide screenshots before joining class.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {pollOpen && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
          <button
            type="button"
            disabled={solving}
            onClick={handleTriggerPoll}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{solving ? "Solving Poll..." : "Trigger Live Poll"}</span>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Poll Input Configurator */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <div className="text-xs font-semibold text-slate-700 mb-2">Sample Class Polls</div>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_POLLS.map((sample) => {
                const active = selectedSampleId === sample.id && !imagePreview;
                return (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => handleLoadSample(sample)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      active
                        ? "bg-sky-50 border-sky-600 text-slate-900"
                        : "bg-white border-slate-200 text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    {sample.subject}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="sim-question" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Poll Question Text
            </label>
            <textarea
              id="sim-question"
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Leave blank if testing a slide screenshot with A/B/C/D options..."
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
            />
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700">Options (A–D)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {options.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-500 w-5 shrink-0">
                    {String.fromCharCode(65 + idx)}
                  </span>
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) => {
                      const next = [...options];
                      next[idx] = e.target.value;
                      setOptions(next);
                    }}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-700">
                Optional Slide / Whiteboard Screenshot
              </span>
              {imagePreview && (
                <button
                  type="button"
                  onClick={() => {
                    setImagePreview(null);
                    setImageBase64(undefined);
                  }}
                  className="text-xs text-slate-500 hover:text-red-700"
                >
                  Remove image
                </button>
              )}
            </div>
            <label className="flex items-center justify-center gap-2 px-4 py-3 border border-dashed border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer transition-colors text-xs font-medium text-slate-700">
              <Upload className="w-4 h-4 text-slate-500" />
              <span>{imagePreview ? "Replace slide screenshot" : "Upload slide screenshot (PNG / JPG)"}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImageUpload}
                className="sr-only"
              />
            </label>
            {imagePreview && (
              <div className="mt-3 rounded-lg border border-slate-200 overflow-hidden bg-slate-950">
                <img
                  src={imagePreview}
                  alt="Uploaded slide preview"
                  className="max-h-44 w-full object-contain"
                />
              </div>
            )}
          </div>
        </section>

        {/* Right: Simulated PW Browser Poll Stage */}
        <section className="lg:col-span-6 space-y-4">
          <div
            ref={pollContainerRef}
            className="bg-slate-950 text-white border border-slate-800 rounded-xl p-6 min-h-[340px] flex flex-col justify-between"
          >
            <div className="flex items-center justify-between text-xs text-slate-400 border-b border-slate-800 pb-3">
              <span className="font-mono">Simulated PW Live Classroom Viewport</span>
              <span className="font-mono">{speedProfile}</span>
            </div>

            {!pollOpen ? (
              <div className="py-12 text-center space-y-2">
                <ImageIcon className="w-8 h-8 text-slate-600 mx-auto" />
                <div className="text-sm font-medium text-slate-200">
                  Ready to simulate live poll mount
                </div>
                <p className="text-xs text-slate-400 max-w-xs mx-auto">
                  Click &ldquo;Trigger Live Poll&rdquo; to mount the poll widget and watch MutationObserver + Gemini auto-click the answer.
                </p>
              </div>
            ) : (
              <div className="my-4 bg-slate-900 border border-slate-700 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-sky-400">Live Poll Active</span>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {solving
                      ? "Inferring..."
                      : result
                        ? `Auto-clicked in ${roundTripMs ?? result.solveMs} ms`
                        : "Mounted"}
                  </span>
                </div>

                {question && (
                  <p className="text-sm text-slate-100 leading-relaxed">{question}</p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {options.map((opt, idx) => {
                    const isWinner = clickedIndex === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        data-sim-option={idx}
                        onClick={() => setClickedIndex(idx)}
                        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg border text-left text-xs font-medium transition-colors ${
                          isWinner
                            ? "bg-emerald-600/20 border-emerald-500 text-emerald-200"
                            : "bg-slate-800/80 border-slate-700 text-slate-200 hover:border-slate-500"
                        }`}
                      >
                        <span className="truncate">
                          <span className="font-mono font-semibold mr-2">
                            {String.fromCharCode(65 + idx)}.
                          </span>
                          {opt}
                        </span>
                        {isWinner && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="text-xs text-slate-400 border-t border-slate-800 pt-3 flex items-center justify-between font-mono tabular-nums">
              <span>Session: {sessionId}</span>
              <span>
                {result ? `Server: ${result.solveMs} ms` : "Awaiting trigger"}
              </span>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm"
            >
              {error}
            </div>
          )}

          {result && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-semibold text-slate-900">
                  Selected Option {result.optionLabel}
                </div>
                <div className="text-xs font-mono text-slate-600 tabular-nums">
                  {result.solveMs} ms server · {Math.round(result.confidence * 100)}% confidence · {result.modelUsed}
                </div>
              </div>
              <p className="text-sm text-slate-600">{result.reasoning}</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
