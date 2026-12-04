import { isIP } from "node:net";
import { AppError } from "./http.ts";

const WINDOW_MS = 60_000;
const PER_CLIENT = 8;
const PER_INSTANCE = 24;
const MAX_IN_FLIGHT = 4;

function busy(retryAfter: number) {
  return new AppError(429, "QA_BUSY", "SourceLens has reached its question limit. Wait a moment and try again.", retryAfter);
}

export function createQaQuota(now = Date.now) {
  let requests = 0;
  let active = 0;
  let windowEnd = 0;
  const clients = new Map<string, number>();

  return function acquire(client: string) {
    const timestamp = now();
    if (timestamp >= windowEnd) {
      windowEnd = timestamp + WINDOW_MS;
      requests = 0;
      clients.clear();
    }
    const count = clients.get(client) ?? 0;
    if (count >= PER_CLIENT || requests >= PER_INSTANCE) {
      throw busy(Math.max(1, Math.ceil((windowEnd - timestamp) / 1000)));
    }
    if (active >= MAX_IN_FLIGHT) throw busy(2);
    clients.set(client, count + 1);
    requests++;
    active++;
    return () => { active--; };
  };
}

const acquire = createQaQuota();

export function acquireQaQuota(request: Request) {
  const ip = process.env.VERCEL === "1" ? request.headers.get("x-forwarded-for")?.split(",")[0].trim() : undefined;
  return acquire(ip && isIP(ip) ? ip : "unknown-client");
}
