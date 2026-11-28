import type { SelectorConfig, SelectorPresetId, SpeedProfile } from "../types/poll.ts";

export const SELECTOR_PRESETS: Record<SelectorPresetId, SelectorConfig> = {
  "pw-live": {
    presetId: "pw-live",
    name: "PW Live (pw.live)",
    pollContainerSelector: '[class*="poll"], [data-testid*="poll"], .poll-container, .live-poll-wrapper',
    questionSelector: '[class*="poll"] h1, [class*="poll"] h2, [class*="poll"] p, [class*="question"]',
    optionSelector: '[class*="poll"] button, [class*="poll-option"], [data-testid*="poll-option"], [class*="option-item"]',
    submitButtonSelector: '[class*="poll"] button[type="submit"], button[class*="submit-poll"]',
    videoAreaSelector: 'video, [class*="video-player"], [class*="player-container"]',
    captureScreenshotFallback: true,
    autoClickEnabled: true,
    clickDelayMs: 0,
  },
  "pw-app-web": {
    presetId: "pw-app-web",
    name: "PW Study Web (study.pw.live)",
    pollContainerSelector: '.poll-modal, .quiz-popup, [class*="LivePoll"], [class*="PollCard"]',
    questionSelector: '.poll-question, [class*="PollQuestion"], [class*="question-text"]',
    optionSelector: '.poll-option, [class*="PollOption"], [class*="option-btn"]',
    submitButtonSelector: '.poll-submit, [class*="SubmitPoll"]',
    videoAreaSelector: 'video, .vjs-tech, [class*="StreamPlayer"]',
    captureScreenshotFallback: true,
    autoClickEnabled: true,
    clickDelayMs: 0,
  },
  "generic-quiz": {
    presetId: "generic-quiz",
    name: "Generic Live Quiz / Classroom",
    pollContainerSelector: '[role="dialog"], .quiz-container, .poll-box',
    questionSelector: '.question, h2, h3',
    optionSelector: 'button.option, input[type="radio"] + label, [role="radio"], .answer-choice',
    submitButtonSelector: 'button[type="submit"], .submit-btn',
    videoAreaSelector: 'video, main',
    captureScreenshotFallback: true,
    autoClickEnabled: true,
    clickDelayMs: 0,
  },
  custom: {
    presetId: "custom",
    name: "Custom Selectors",
    pollContainerSelector: '[class*="poll"]',
    questionSelector: '[class*="question"]',
    optionSelector: '[class*="option"]',
    submitButtonSelector: 'button[type="submit"]',
    videoAreaSelector: 'video',
    captureScreenshotFallback: true,
    autoClickEnabled: true,
    clickDelayMs: 0,
  },
};

export interface ScriptGenerationOptions {
  apiOrigin: string;
  sessionId: string;
  speedProfile: SpeedProfile;
  selectors: SelectorConfig;
}

export function generatePlaywrightAgentScript(opts: ScriptGenerationOptions): string {
  const cleanOrigin = opts.apiOrigin.replace(/\/+$/, "");
  return `#!/usr/bin/env node
/**
 * PW Pulse — Laptop Playwright / Chrome CDP Live Poll Agent
 * Session ID: ${opts.sessionId}
 *
 * Connects directly to your running laptop browser (via Chrome CDP on port 9222)
 * or launches a persistent Playwright Chromium profile, watches for live polls
 * with a zero-delay MutationObserver, solves via PW Pulse API, and clicks instantly.
 *
 * Quick Start:
 *   1. npm install playwright
 *   2. Start Chrome with remote debugging OR let this script launch Playwright:
 *      - Windows: chrome.exe --remote-debugging-port=9222
 *      - macOS:   /Applications/Google\\ Chrome.app/Contents/MacOS/Google\\ Chrome --remote-debugging-port=9222
 *      - Linux:   google-chrome --remote-debugging-port=9222
 *   3. node pw-poll-agent.mjs
 */

import { chromium } from "playwright";

const API_ORIGIN = ${JSON.stringify(cleanOrigin)};
const SESSION_ID = ${JSON.stringify(opts.sessionId)};
const SPEED_PROFILE = ${JSON.stringify(opts.speedProfile)};
const CDP_ENDPOINT = process.env.CDP_URL || "http://127.0.0.1:9222";
const TARGET_URL_HINT = process.env.TARGET_URL || "pw.live";

const SELECTORS = ${JSON.stringify(
    {
      pollContainer: opts.selectors.pollContainerSelector,
      question: opts.selectors.questionSelector,
      option: opts.selectors.optionSelector,
      submitButton: opts.selectors.submitButtonSelector,
      videoArea: opts.selectors.videoAreaSelector,
      captureScreenshotFallback: opts.selectors.captureScreenshotFallback,
      autoClickEnabled: opts.selectors.autoClickEnabled,
      clickDelayMs: opts.selectors.clickDelayMs,
    },
    null,
    2
  )};

let lastPollFingerprint = "";
let solvingInFlight = false;

async function sendHeartbeat(page) {
  try {
    const title = await page.title().catch(() => "Browser Tab");
    const url = page.url();
    await fetch(\`\${API_ORIGIN}/api/sessions/\${SESSION_ID}/heartbeat\`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agentType: "playwright",
        pageTitle: title,
        pageUrl: url,
        browserInfo: "Playwright / CDP Laptop Bridge",
      }),
    });
  } catch {
    // Silent retry on next heartbeat
  }
}

async function connectToLaptopBrowser() {
  try {
    console.log(\`[PW Pulse] Attaching to laptop browser at \${CDP_ENDPOINT}...\`);
    const browser = await chromium.connectOverCDP(CDP_ENDPOINT);
    const contexts = browser.contexts();
    const context = contexts[0] || (await browser.newContext());
    return { browser, context, isCDP: true };
  } catch {
    console.log("[PW Pulse] No CDP browser found on :9222. Launching persistent Playwright Chromium...");
    const context = await chromium.launchPersistentContext("./.pw-pulse-profile", {
      headless: false,
      viewport: null,
      args: ["--start-maximized"],
    });
    return { browser: null, context, isCDP: false };
  }
}

async function pickActiveTargetPage(context) {
  const pages = context.pages();
  const matching = pages.find((p) => p.url().includes(TARGET_URL_HINT));
  if (matching) return matching;
  if (pages.length > 0) return pages[0];
  const fresh = await context.newPage();
  await fresh.goto("https://www.pw.live", { waitUntil: "domcontentloaded" });
  return fresh;
}

async function handleDetectedPoll(page, payload) {
  if (solvingInFlight) return;
  const fingerprint = JSON.stringify({ q: payload.question, o: payload.options });
  if (fingerprint === lastPollFingerprint || payload.options.length < 2) return;

  solvingInFlight = true;
  lastPollFingerprint = fingerprint;
  const t0 = performance.now();

  try {
    let imageBase64 = undefined;
    let imageMimeType = undefined;

    if (SELECTORS.captureScreenshotFallback && payload.question.trim().length < 15) {
      const videoLocator = page.locator(SELECTORS.videoArea).first();
      const hasVideo = (await videoLocator.count().catch(() => 0)) > 0;
      const buf = hasVideo
        ? await videoLocator.screenshot({ type: "jpeg", quality: 75 }).catch(() => null)
        : await page.screenshot({ type: "jpeg", quality: 70 }).catch(() => null);
      if (buf) {
        imageBase64 = buf.toString("base64");
        imageMimeType = "image/jpeg";
      }
    }

    const res = await fetch(\`\${API_ORIGIN}/api/solve-poll\`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: payload.question,
        options: payload.options,
        imageBase64,
        imageMimeType,
        speedProfile: SPEED_PROFILE,
        sessionId: SESSION_ID,
        source: "playwright",
        detectMs: Math.round(payload.detectMs || 0),
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      console.error("[PW Pulse] Solver error:", data.error || res.statusText);
      return;
    }

    console.log(
      \`[PW Pulse] Answer -> \${data.optionLabel} (index \${data.optionIndex}) | solve: \${data.solveMs}ms | confidence: \${Math.round(
        data.confidence * 100
      )}%\`
    );

    if (SELECTORS.autoClickEnabled && typeof data.optionIndex === "number") {
      if (SELECTORS.clickDelayMs > 0) {
        await new Promise((r) => setTimeout(r, SELECTORS.clickDelayMs));
      }
      const optionLocator = page.locator(SELECTORS.option).nth(data.optionIndex);
      await optionLocator.click({ force: true, timeout: 1500 });

      const submitLocator = page.locator(SELECTORS.submitButton).first();
      if ((await submitLocator.count().catch(() => 0)) > 0) {
        const isVisible = await submitLocator.isVisible().catch(() => false);
        if (isVisible) {
          await submitLocator.click({ force: true, timeout: 1000 }).catch(() => {});
        }
      }
      const totalElapsed = Math.round(performance.now() - t0);
      console.log(\`[PW Pulse] Clicked option \${data.optionLabel} in \${totalElapsed}ms total!\`);
    }
  } catch (err) {
    console.error("[PW Pulse] Execution error:", err);
  } finally {
    solvingInFlight = false;
  }
}

async function attachObserver(page) {
  await page.exposeFunction("__pwPulsePollDetected", (payload) => {
    void handleDetectedPoll(page, payload);
  });

  await page.evaluate((sel) => {
    if (window.__pwPulseAttached) return;
    window.__pwPulseAttached = true;

    const extractAndNotify = (detectStart) => {
      const container = document.querySelector(sel.pollContainer);
      if (!container) return;

      const optionEls = Array.from(document.querySelectorAll(sel.option)).filter(
        (el) => el.offsetParent !== null
      );
      if (optionEls.length < 2) return;

      const qEl = document.querySelector(sel.question);
      const question = qEl ? (qEl.innerText || qEl.textContent || "").trim() : "";
      const options = optionEls.map((el) => (el.innerText || el.textContent || "").trim()).filter(Boolean);

      if (options.length >= 2) {
        window.__pwPulsePollDetected({
          question,
          options,
          detectMs: performance.now() - detectStart,
        });
      }
    };

    const observer = new MutationObserver(() => {
      const detectStart = performance.now();
      extractAndNotify(detectStart);
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
    });

    extractAndNotify(performance.now());
  }, SELECTORS);
}

async function main() {
  const { context } = await connectToLaptopBrowser();
  const page = await pickActiveTargetPage(context);

  console.log(\`[PW Pulse] Attached to page: \${page.url()}\`);
  await attachObserver(page);
  await sendHeartbeat(page);

  page.on("framenavigated", async (frame) => {
    if (frame === page.mainFrame()) {
      lastPollFingerprint = "";
      await attachObserver(page).catch(() => {});
      await sendHeartbeat(page);
    }
  });

  setInterval(() => {
    void sendHeartbeat(page);
  }, 15000);

  console.log("[PW Pulse] Live poll listener active (0ms MutationObserver). Keep this terminal open.");
}

main().catch((err) => {
  console.error("[PW Pulse] Fatal error:", err);
  process.exit(1);
});
`;
}

export function generateUserscript(opts: ScriptGenerationOptions): string {
  const cleanOrigin = opts.apiOrigin.replace(/\/+$/, "");
  return `// ==UserScript==
// @name         PW Pulse — Instant Live Poll Auto-Solver
// @namespace    ${cleanOrigin}
// @version      1.1.0
// @description  Detects live polls instantly via MutationObserver and submits the right answer in minimum time.
// @match        https://www.pw.live/*
// @match        https://pw.live/*
// @match        https://*.pw.live/*
// @grant        GM_xmlhttpRequest
// @connect      *
// @run-at       document-idle
// ==/UserScript==

(function () {
  "use strict";

  const API_ORIGIN = ${JSON.stringify(cleanOrigin)};
  const SESSION_ID = ${JSON.stringify(opts.sessionId)};
  const SPEED_PROFILE = ${JSON.stringify(opts.speedProfile)};
  const SELECTORS = ${JSON.stringify(
    {
      pollContainer: opts.selectors.pollContainerSelector,
      question: opts.selectors.questionSelector,
      option: opts.selectors.optionSelector,
      submitButton: opts.selectors.submitButtonSelector,
      videoArea: opts.selectors.videoAreaSelector,
      captureScreenshotFallback: opts.selectors.captureScreenshotFallback,
      autoClickEnabled: opts.selectors.autoClickEnabled,
      clickDelayMs: opts.selectors.clickDelayMs,
    },
    null,
    2
  )};

  let lastFingerprint = "";
  let inFlight = false;
  let authWarned = false;

  function postJson(url, payload) {
    return new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest === "function") {
        GM_xmlhttpRequest({
          method: "POST",
          url,
          headers: { "Content-Type": "application/json" },
          data: JSON.stringify(payload),
          onload(res) {
            if (res.finalUrl && res.finalUrl.includes("__cookie_check")) {
              reject(new Error("AUTH_REDIRECT"));
              return;
            }
            try {
              const parsed = JSON.parse(res.responseText);
              resolve({ ok: res.status >= 200 && res.status < 300, status: res.status, data: parsed });
            } catch {
              if ((res.responseText || "").includes("<!doctype") || (res.responseText || "").includes("<html")) {
                reject(new Error("AUTH_REDIRECT"));
              } else {
                reject(new Error("Invalid JSON response (" + res.status + ")"));
              }
            }
          },
          onerror(err) {
            reject(new Error(err?.error || "Network error"));
          },
        });
        return;
      }

      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
        .then(async (r) => ({ ok: r.ok, status: r.status, data: await r.json() }))
        .then(resolve)
        .catch(reject);
    });
  }

  function captureVideoFrameBase64() {
    try {
      const video = document.querySelector("video");
      if (!video || video.readyState < 2 || !video.videoWidth) return null;
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 960 / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
      return dataUrl.split(",")[1] || null;
    } catch {
      return null;
    }
  }

  function triggerTrustedClick(el) {
    if (!el) return;
    ["pointerdown", "mousedown", "pointerup", "mouseup", "click"].forEach((evtType) => {
      el.dispatchEvent(
        new MouseEvent(evtType, { bubbles: true, cancelable: true, view: window })
      );
    });
  }

  async function sendHeartbeat() {
    try {
      await postJson(\`\${API_ORIGIN}/api/sessions/\${SESSION_ID}/heartbeat\`, {
        agentType: "userscript",
        pageTitle: document.title,
        pageUrl: location.href,
        browserInfo: navigator.userAgent.slice(0, 80),
      });
    } catch (err) {
      if (err && err.message === "AUTH_REDIRECT" && !authWarned) {
        authWarned = true;
        console.warn(
          "[PW Pulse] Open " + API_ORIGIN + " once in a new Brave tab so your browser can authenticate with the solver."
        );
      }
    }
  }

  async function solveAndClick(detectStart) {
    if (inFlight) return;
    const container = document.querySelector(SELECTORS.pollContainer);
    if (!container) return;

    const optionEls = Array.from(document.querySelectorAll(SELECTORS.option)).filter(
      (el) => el.offsetParent !== null
    );
    if (optionEls.length < 2) return;

    const qEl = document.querySelector(SELECTORS.question);
    const question = qEl ? (qEl.innerText || qEl.textContent || "").trim() : "";
    const options = optionEls.map((el) => (el.innerText || el.textContent || "").trim()).filter(Boolean);
    if (options.length < 2) return;

    const fp = JSON.stringify({ question, options });
    if (fp === lastFingerprint) return;

    lastFingerprint = fp;
    inFlight = true;
    const detectMs = Math.round(performance.now() - detectStart);

    try {
      let imageBase64 = undefined;
      let imageMimeType = undefined;
      if (SELECTORS.captureScreenshotFallback && question.length < 15) {
        const frame = captureVideoFrameBase64();
        if (frame) {
          imageBase64 = frame;
          imageMimeType = "image/jpeg";
        }
      }

      const res = await postJson(\`\${API_ORIGIN}/api/solve-poll\`, {
        question,
        options,
        imageBase64,
        imageMimeType,
        speedProfile: SPEED_PROFILE,
        sessionId: SESSION_ID,
        source: "userscript",
        detectMs,
      });

      if (!res.ok) {
        console.warn("[PW Pulse] Solve failed:", res.data?.error);
        return;
      }

      const data = res.data;
      if (SELECTORS.autoClickEnabled && optionEls[data.optionIndex]) {
        if (SELECTORS.clickDelayMs > 0) {
          await new Promise((r) => setTimeout(r, SELECTORS.clickDelayMs));
        }
        triggerTrustedClick(optionEls[data.optionIndex]);
        const submitBtn = document.querySelector(SELECTORS.submitButton);
        if (submitBtn && submitBtn.offsetParent !== null) {
          triggerTrustedClick(submitBtn);
        }
        console.info(\`[PW Pulse] Auto-selected \${data.optionLabel} in \${data.solveMs}ms\`);
      }
    } catch (err) {
      console.error("[PW Pulse] Error:", err);
    } finally {
      inFlight = false;
    }
  }

  const observer = new MutationObserver(() => {
    void solveAndClick(performance.now());
  });
  observer.observe(document.body, { childList: true, subtree: true, attributes: true });

  void sendHeartbeat();
  setInterval(sendHeartbeat, 15000);
  void solveAndClick(performance.now());
  console.info("[PW Pulse] Userscript active for session:", SESSION_ID);
})();
`;
}

export function generateConsoleSnippet(opts: ScriptGenerationOptions): string {
  const cleanOrigin = opts.apiOrigin.replace(/\/+$/, "");
  const selJson = JSON.stringify({
    pollContainer: opts.selectors.pollContainerSelector,
    question: opts.selectors.questionSelector,
    option: opts.selectors.optionSelector,
    submitButton: opts.selectors.submitButtonSelector,
    captureScreenshotFallback: opts.selectors.captureScreenshotFallback,
    autoClickEnabled: opts.selectors.autoClickEnabled,
    clickDelayMs: opts.selectors.clickDelayMs,
  });

  return `(() => {
  if (window.__pwPulseConsoleActive) return console.log("[PW Pulse] Already attached.");
  window.__pwPulseConsoleActive = true;
  const API = ${JSON.stringify(cleanOrigin)};
  const SID = ${JSON.stringify(opts.sessionId)};
  const PROFILE = ${JSON.stringify(opts.speedProfile)};
  const SEL = ${selJson};
  let lastFp = "", busy = false;
  const grabFrame = () => {
    try {
      const v = document.querySelector("video");
      if (!v || v.readyState < 2) return null;
      const c = document.createElement("canvas");
      const s = Math.min(1, 960 / v.videoWidth);
      c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s);
      c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", 0.72).split(",")[1];
    } catch { return null; }
  };
  const ping = () => fetch(\`\${API}/api/sessions/\${SID}/heartbeat\`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agentType: "console", pageTitle: document.title, pageUrl: location.href, browserInfo: "DevTools Console" })
  }).catch(() => {});
  const run = async (t0) => {
    if (busy || !document.querySelector(SEL.pollContainer)) return;
    const els = [...document.querySelectorAll(SEL.option)].filter(e => e.offsetParent !== null);
    if (els.length < 2) return;
    const qEl = document.querySelector(SEL.question);
    const question = qEl ? (qEl.innerText || "").trim() : "";
    const options = els.map(e => (e.innerText || "").trim()).filter(Boolean);
    const fp = JSON.stringify({ question, options });
    if (options.length < 2 || fp === lastFp) return;
    lastFp = fp; busy = true;
    try {
      const img = SEL.captureScreenshotFallback && question.length < 15 ? grabFrame() : null;
      const r = await fetch(\`\${API}/api/solve-poll\`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, options, imageBase64: img || undefined, imageMimeType: img ? "image/jpeg" : undefined, speedProfile: PROFILE, sessionId: SID, source: "console", detectMs: Math.round(performance.now() - t0) })
      });
      const d = await r.json();
      if (r.ok && SEL.autoClickEnabled && els[d.optionIndex]) {
        if (SEL.clickDelayMs > 0) await new Promise(w => setTimeout(w, SEL.clickDelayMs));
        els[d.optionIndex].click();
        const sub = document.querySelector(SEL.submitButton);
        if (sub && sub.offsetParent !== null) sub.click();
        console.log("[PW Pulse] Answered:", d.optionLabel, d.solveMs + "ms");
      }
    } finally { busy = false; }
  };
  new MutationObserver(() => run(performance.now())).observe(document.body, { childList: true, subtree: true, attributes: true });
  ping(); setInterval(ping, 15000); run(performance.now());
  console.log("[PW Pulse] Console listener active -> Session", SID);
})();`;
}
