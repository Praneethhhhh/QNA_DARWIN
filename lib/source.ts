export const MAX_TEXT = 150_000;
export const MAX_FILE = 4_000_000;
export const MAX_PAGES = 100;
export const MAX_QUESTION = 500;
export const MAX_WEB_URL = 2048;
export const NOT_FOUND = "Not found in the provided source";

export type SourceKind = "web" | "pdf" | "txt";
export type Section = { id: string; text: string; page?: number; startLine?: number; heading?: string };
export type Source = { id: string; title: string; kind: SourceKind; url?: string; headline?: string; sections: Section[] };
export type Citation = { kind: SourceKind; title: string; url?: string; page?: number; heading?: string; startLine?: number; endLine?: number };
export type Evidence = { quote: string; citation: Citation };
export type Answer = ({ status: "answered"; answer?: string; details?: Evidence[] } & Evidence) | { status: "not_found"; message: typeof NOT_FOUND };

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function webUrl(value: unknown): URL | null {
  if (typeof value !== "string" || value.trim().length > MAX_WEB_URL) return null;
  try {
    const url = new URL(value.trim());
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port) return null;
    url.hash = "";
    return url.href.length <= MAX_WEB_URL ? url : null;
  } catch {
    return null;
  }
}

const bounded = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.length <= max && value.trim().length > 0;
const positive = (value: unknown, max: number) =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= max;

export function isSource(value: unknown): value is Source {
  if (!record(value) || !bounded(value.id, 80) || !bounded(value.title, 300)) return false;
  if (value.kind !== "web" && value.kind !== "pdf" && value.kind !== "txt") return false;
  if (value.kind === "web" ? !webUrl(value.url) : value.url !== undefined) return false;
  if (value.headline !== undefined && (value.kind !== "web" || !bounded(value.headline, 300))) return false;
  if (!Array.isArray(value.sections) || !value.sections.length || value.sections.length > MAX_PAGES) return false;
  let size = 0;
  const ids = new Set<string>();
  for (const section of value.sections) {
    if (!record(section) || !bounded(section.id, 80) || ids.has(section.id) || !bounded(section.text, MAX_TEXT)) return false;
    if (value.kind === "pdf" && !positive(section.page, MAX_PAGES)) return false;
    if (value.kind === "txt" && !positive(section.startLine, MAX_TEXT)) return false;
    if (section.heading !== undefined && !bounded(section.heading, 300)) return false;
    size += section.text.length;
    if (size > MAX_TEXT) return false;
    ids.add(section.id);
  }
  return true;
}
