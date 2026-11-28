import "dotenv/config";
import express from "express";
import type { Request, Response, NextFunction } from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import {
  SELECTOR_PRESETS,
  generatePlaywrightAgentScript,
  generateUserscript,
} from "./src/lib/scriptTemplates.ts";
import type {
  AgentHeartbeat,
  BridgeSource,
  SelectorPresetId,
  SessionSnapshot,
  SolvePollResponse,
  SpeedProfile,
} from "./src/types/poll.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const MAX_HISTORY_PER_SESSION = 50;
const SESSION_ID_REGEX = /^[a-zA-Z0-9_-]{4,64}$/;

interface SessionBucket {
  heartbeat: AgentHeartbeat | null;
  history: SolvePollResponse[];
  listeners: Set<Response>;
}

const sessions = new Map<string, SessionBucket>();

function getOrCreateSession(sessionId: string): SessionBucket {
  let bucket = sessions.get(sessionId);
  if (!bucket) {
    bucket = {
      heartbeat: null,
      history: [],
      listeners: new Set(),
    };
    sessions.set(sessionId, bucket);
  }
  return bucket;
}

function broadcastEvent(sessionId: string, eventName: string, payload: unknown): void {
  const bucket = sessions.get(sessionId);
  if (!bucket || bucket.listeners.size === 0) return;
  const serialized = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of bucket.listeners) {
    try {
      res.write(serialized);
    } catch {
      bucket.listeners.delete(res);
    }
  }
}

function sanitizeSessionId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return SESSION_ID_REGEX.test(trimmed) ? trimmed : null;
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function resolveModelConfig(profile: SpeedProfile): {
  model: string;
  thinkingLevel: ThinkingLevel;
} {
  if (profile === "ultra-fast") {
    return {
      model: "gemini-3.1-flash-lite",
      thinkingLevel: ThinkingLevel.MINIMAL,
    };
  }
  if (profile === "accurate") {
    return {
      model: "gemini-4-hydrogen",
      thinkingLevel: ThinkingLevel.HIGH,
    };
  }
  return {
    model: "gemini-4-hydrogen",
    thinkingLevel: ThinkingLevel.LOW,
  };
}

function deriveOptionLabel(index: number, optionText: string): string {
  const trimmed = optionText.trim();
  const match = trimmed.match(/^([A-Fa-f])[\s).:-]/);
  if (match) return match[1].toUpperCase();
  if (trimmed.length === 1 && /^[A-Fa-f]$/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return String.fromCharCode(65 + index);
}

async function startServer(): Promise<void> {
  const app = express();

  app.use(express.json({ limit: "6mb" }));

  // Enable CORS on /api/* for browser userscripts & console injectors running on pw.live
  app.use("/api", (req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
      ok: true,
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
      appUrl: process.env.APP_URL || "",
    });
  });

  app.get("/api/sessions/:sessionId/history", (req: Request, res: Response) => {
    const sessionId = sanitizeSessionId(req.params.sessionId);
    if (!sessionId) {
      res.status(400).json({ error: "Invalid sessionId format." });
      return;
    }
    const bucket = getOrCreateSession(sessionId);
    const snapshot: SessionSnapshot = {
      sessionId,
      heartbeat: bucket.heartbeat,
      history: bucket.history,
    };
    res.json(snapshot);
  });

  app.delete("/api/sessions/:sessionId/history", (req: Request, res: Response) => {
    const sessionId = sanitizeSessionId(req.params.sessionId);
    if (!sessionId) {
      res.status(400).json({ error: "Invalid sessionId format." });
      return;
    }
    const bucket = getOrCreateSession(sessionId);
    bucket.history = [];
    broadcastEvent(sessionId, "cleared", { sessionId });
    res.json({ ok: true });
  });

  app.post("/api/sessions/:sessionId/heartbeat", (req: Request, res: Response) => {
    const sessionId = sanitizeSessionId(req.params.sessionId);
    if (!sessionId) {
      res.status(400).json({ error: "Invalid sessionId format." });
      return;
    }
    const body = req.body ?? {};
    const validSources: BridgeSource[] = ["playwright", "userscript", "console", "simulator"];
    const agentType: BridgeSource = validSources.includes(body.agentType)
      ? body.agentType
      : "playwright";

    const heartbeat: AgentHeartbeat = {
      sessionId,
      agentType,
      pageTitle: typeof body.pageTitle === "string" ? body.pageTitle.slice(0, 200) : "Live Tab",
      pageUrl: typeof body.pageUrl === "string" ? body.pageUrl.slice(0, 500) : "",
      browserInfo:
        typeof body.browserInfo === "string" ? body.browserInfo.slice(0, 140) : "Laptop Browser",
      lastSeenAt: new Date().toISOString(),
    };

    const bucket = getOrCreateSession(sessionId);
    bucket.heartbeat = heartbeat;
    broadcastEvent(sessionId, "heartbeat", heartbeat);
    res.json({ ok: true, heartbeat });
  });

  app.get("/api/sessions/:sessionId/stream", (req: Request, res: Response) => {
    const sessionId = sanitizeSessionId(req.params.sessionId);
    if (!sessionId) {
      res.status(400).json({ error: "Invalid sessionId format." });
      return;
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    const bucket = getOrCreateSession(sessionId);
    bucket.listeners.add(res);

    const snapshot: SessionSnapshot = {
      sessionId,
      heartbeat: bucket.heartbeat,
      history: bucket.history,
    };
    res.write(`event: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(": ping\n\n");
      } catch {
        clearInterval(keepAlive);
      }
    }, 20000);

    req.on("close", () => {
      clearInterval(keepAlive);
      bucket.listeners.delete(res);
    });
  });

  app.post("/api/solve-poll", async (req: Request, res: Response) => {
    const startMs = performance.now();
    try {
      const body = req.body ?? {};
      const question = typeof body.question === "string" ? body.question.trim() : "";
      const rawOptions: unknown[] = Array.isArray(body.options) ? body.options : [];
      const options: string[] = rawOptions
        .filter((o: unknown): o is string => typeof o === "string" && o.trim().length > 0)
        .map((o: string) => o.trim())
        .slice(0, 6);

      if (options.length < 2) {
        res.status(400).json({ error: "At least 2 poll options are required." });
        return;
      }

      const imageBase64Raw =
        typeof body.imageBase64 === "string" ? body.imageBase64.trim() : "";
      const imageBase64 = imageBase64Raw.replace(/^data:image\/\w+;base64,/, "");
      const imageMimeType =
        typeof body.imageMimeType === "string" &&
        ["image/jpeg", "image/png", "image/webp"].includes(body.imageMimeType)
          ? body.imageMimeType
          : "image/jpeg";

      if (!question && !imageBase64) {
        res.status(400).json({
          error: "Provide either a poll question text or a slide/question screenshot.",
        });
        return;
      }

      const speedProfile: SpeedProfile =
        body.speedProfile === "ultra-fast" ||
        body.speedProfile === "balanced" ||
        body.speedProfile === "accurate"
          ? body.speedProfile
          : "balanced";

      const validSources: BridgeSource[] = ["playwright", "userscript", "console", "simulator"];
      const source: BridgeSource = validSources.includes(body.source)
        ? body.source
        : "simulator";
      const detectMs =
        typeof body.detectMs === "number" && Number.isFinite(body.detectMs) && body.detectMs >= 0
          ? Math.round(body.detectMs)
          : 0;
      const sessionId = sanitizeSessionId(body.sessionId);

      const ai = createGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable poll solving.",
        });
        return;
      }

      const { model, thinkingLevel } = resolveModelConfig(speedProfile);

      const formattedOptions = options
        .map((opt, idx) => `[${idx}] (${deriveOptionLabel(idx, opt)}) ${opt}`)
        .join("\n");

      const promptText = [
        "Solve this live class multiple-choice poll accurately and immediately.",
        question ? `Question:\n${question}` : "Question is shown in the attached slide image.",
        `Available clickable options (0-based index):\n${formattedOptions}`,
        "Return the exact 0-based optionIndex of the single best answer, its optionLabel (e.g. A, B, C, D), confidence (0.0 to 1.0), and a concise 1-sentence reasoning.",
      ].join("\n\n");

      const parts: Array<
        | { text: string }
        | { inlineData: { mimeType: string; data: string } }
      > = [];

      if (imageBase64) {
        parts.push({
          inlineData: {
            mimeType: imageMimeType,
            data: imageBase64,
          },
        });
      }
      parts.push({ text: promptText });

      const response = await ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          systemInstruction:
            "You are a high-speed STEM and competitive exam (JEE, NEET, Physics, Chemistry, Math, Biology, CS) poll solver. Carefully verify units, signs, and formulas, then output the exact 0-based optionIndex in JSON.",
          thinkingConfig: { thinkingLevel },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              optionIndex: {
                type: Type.INTEGER,
                description: "0-based index into the provided options array.",
              },
              optionLabel: {
                type: Type.STRING,
                description: "Short letter or label of the chosen option, e.g. A, B, C, D.",
              },
              confidence: {
                type: Type.NUMBER,
                description: "Confidence between 0 and 1.",
              },
              reasoning: {
                type: Type.STRING,
                description: "Concise 1-sentence justification.",
              },
            },
            required: ["optionIndex", "optionLabel", "confidence", "reasoning"],
          },
        },
      });

      const rawText = (response.text ?? "").trim();
      if (!rawText) {
        res.status(502).json({ error: "Empty response returned from Gemini API." });
        return;
      }

      let parsed: {
        optionIndex: number;
        optionLabel: string;
        confidence: number;
        reasoning: string;
      };
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({ error: "Model returned malformed JSON output." });
        return;
      }

      const clampedIndex = Math.max(
        0,
        Math.min(options.length - 1, Number.isInteger(parsed.optionIndex) ? parsed.optionIndex : 0)
      );
      const solveMs = Math.round(performance.now() - startMs);
      const label =
        typeof parsed.optionLabel === "string" && parsed.optionLabel.trim()
          ? parsed.optionLabel.trim().slice(0, 12)
          : deriveOptionLabel(clampedIndex, options[clampedIndex]);

      const result: SolvePollResponse = {
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        question: question || "[Slide Image Poll]",
        options,
        optionIndex: clampedIndex,
        optionLabel: label,
        confidence:
          typeof parsed.confidence === "number"
            ? Math.max(0, Math.min(1, parsed.confidence))
            : 0.9,
        reasoning:
          typeof parsed.reasoning === "string" ? parsed.reasoning.trim() : "Verified solution.",
        solveMs,
        detectMs,
        totalMs: solveMs + detectMs,
        modelUsed: model,
        source,
        hadImage: Boolean(imageBase64),
      };

      if (sessionId) {
        const bucket = getOrCreateSession(sessionId);
        bucket.history.unshift(result);
        if (bucket.history.length > MAX_HISTORY_PER_SESSION) {
          bucket.history.length = MAX_HISTORY_PER_SESSION;
        }
        broadcastEvent(sessionId, "solve", result);
      }

      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to solve poll.";
      const status =
        typeof err === "object" && err !== null && "status" in err && typeof (err as { status: unknown }).status === "number"
          ? (err as { status: number }).status
          : 500;
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  });

  app.get("/api/scripts/playwright-agent.mjs", (req: Request, res: Response) => {
    const sessionId = sanitizeSessionId(req.query.sessionId) || "pw-live-session";
    const presetRaw = typeof req.query.preset === "string" ? req.query.preset : "pw-live";
    const presetId: SelectorPresetId =
      presetRaw in SELECTOR_PRESETS ? (presetRaw as SelectorPresetId) : "pw-live";
    const profileRaw = typeof req.query.speedProfile === "string" ? req.query.speedProfile : "balanced";
    const speedProfile: SpeedProfile =
      profileRaw === "ultra-fast" || profileRaw === "balanced" || profileRaw === "accurate"
        ? profileRaw
        : "balanced";
    const origin =
      typeof req.query.origin === "string" && req.query.origin.startsWith("http")
        ? req.query.origin
        : process.env.APP_URL || `${req.protocol}://${req.get("host")}`;

    const script = generatePlaywrightAgentScript({
      apiOrigin: origin,
      sessionId,
      speedProfile,
      selectors: SELECTOR_PRESETS[presetId],
    });
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="pw-poll-agent.mjs"');
    res.send(script);
  });

  app.get("/api/scripts/userscript.user.js", (req: Request, res: Response) => {
    const sessionId = sanitizeSessionId(req.query.sessionId) || "pw-live-session";
    const presetRaw = typeof req.query.preset === "string" ? req.query.preset : "pw-live";
    const presetId: SelectorPresetId =
      presetRaw in SELECTOR_PRESETS ? (presetRaw as SelectorPresetId) : "pw-live";
    const profileRaw = typeof req.query.speedProfile === "string" ? req.query.speedProfile : "balanced";
    const speedProfile: SpeedProfile =
      profileRaw === "ultra-fast" || profileRaw === "balanced" || profileRaw === "accurate"
        ? profileRaw
        : "balanced";
    const origin =
      typeof req.query.origin === "string" && req.query.origin.startsWith("http")
        ? req.query.origin
        : process.env.APP_URL || `${req.protocol}://${req.get("host")}`;

    const script = generateUserscript({
      apiOrigin: origin,
      sessionId,
      speedProfile,
      selectors: SELECTOR_PRESETS[presetId],
    });
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="pw-pulse-autosolver.user.js"');
    res.send(script);
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build artifacts not found.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`PW Pulse server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
