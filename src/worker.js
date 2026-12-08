import { normalizePair } from "./values.js";
import { googleSheets } from "./google-sheets.js";
import { lookupProgress } from "./progress.js";

const noMatch = { status: "noMatch" };
const json = (body, status = 200, headers = {}) => Response.json(body, {
  status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers }
});

async function readInput(request) {
  if (!request.body) throw new Error("Missing body.");
  const read = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let text = "";
  for (;;) {
    const { done, value } = await read.read();
    if (done) return JSON.parse(text + decoder.decode());
    size += value.byteLength;
    if (size > 4096) {
      await read.cancel();
      throw new Error("Request body is too large.");
    }
    text += decoder.decode(value, { stream: true });
  }
}

export function createWorker(sheetsForRequest) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
      if (url.pathname !== "/api/progress") return json({ status: "notFound" }, 404);
      if (request.method !== "POST") return json({ status: "methodNotAllowed" }, 405, { Allow: "POST" });
      const origin = request.headers.get("Origin");
      if (origin && origin !== url.origin) return json({ status: "forbidden" }, 403);
      if (request.headers.get("Content-Type")?.split(";")[0].trim() !== "application/json") {
        return json({ status: "invalidRequest" }, 415);
      }

      let stage = "rate limiting";
      try {
        const key = request.headers.get("CF-Connecting-IP") || "local";
        const rate = await env.LOOKUP_LIMIT.limit({ key });
        if (!rate.success) return json({ status: "rateLimited" }, 429, { "Retry-After": "60" });

        stage = "reading the request";
        let input;
        try {
          input = await readInput(request);
        } catch {
          return json({ status: "invalidRequest" }, 400);
        }
        const pair = normalizePair(input?.affiliateId, input?.email);
        if (!pair) return json(noMatch);
        stage = "reading Google Sheets";
        return json(await lookupProgress(sheetsForRequest(env), pair));
      } catch (error) {
        const knownErrors = [
          "Google Sheets access is not configured.",
          "Google authentication failed.",
          "Google Sheets request failed.",
          "Invalid Google token response.",
          "Tracker columns have changed.",
          "Tracker row is incomplete."
        ];
        console.error("Progress lookup failed", {
          stage,
          errorType: error instanceof Error ? error.name : "unknown",
          reason: knownErrors.includes(error?.message) ? error.message : "See error type",
          googleSecretPresent: Boolean(env.GOOGLE_SERVICE_ACCOUNT),
          trackerSheetIdPresent: Boolean(env.TRACKER_SHEET_ID),
          rateLimiterPresent: Boolean(env.LOOKUP_LIMIT)
        });
        return json({ status: "unavailable" }, 503);
      }
    }
  };
}

export default createWorker(googleSheets);
