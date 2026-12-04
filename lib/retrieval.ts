import type { Section, Source } from "./source.ts";

const CHUNK_SIZE = 900;
const OVERLAP = 150;
const TOP_K = 6;
const STOP = new Set("a an and are as at be by can did do does for from had has have how i in is it of on or that the their this to was were what whats when where which who why will with would you".split(" "));
const BIRTH_TERMS = new Set(["birth", "birthdate", "birthday", "born", "dob"]);
const REFERENCE_HEADING = /^(?:references|notes|citations|bibliography|works cited|external links|further reading)$/i;
const REFERENCE_QUESTION = /\b(?:references?|citations?|cite[ds]?|bibliography|sources?|footnotes?|external links|further reading)\b/i;

export type Candidate = { id: string; section: Section; start: number; text: string };

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((token) => !STOP.has(token))
    .map((token) => BIRTH_TERMS.has(token) ? "birth" : token);
}

export function chunkSource(source: Source): Candidate[] {
  const chunks: Candidate[] = [];
  for (const section of source.sections) {
    let start = 0;
    while (start < section.text.length) {
      const limit = Math.min(start + CHUNK_SIZE, section.text.length);
      const paragraph = section.text.lastIndexOf("\n\n", limit - 2);
      const space = section.text.lastIndexOf(" ", limit - 1);
      const end = limit === section.text.length ? limit
        : paragraph > start + CHUNK_SIZE / 2 ? paragraph
        : space > start + CHUNK_SIZE / 2 ? space : limit;
      const raw = section.text.slice(start, end);
      const text = raw.trim();
      if (text) chunks.push({ id: `c${chunks.length + 1}`, section, start: start + raw.indexOf(text), text });
      if (end === section.text.length) break;
      start = end - OVERLAP;
      while (start < end && /\S/.test(section.text[start - 1]) && /\S/.test(section.text[start])) start++;
    }
  }
  return chunks;
}

export function retrieve(source: Source, question: string): Candidate[] {
  const query = [...new Set(tokenize(question))];
  if (!query.length) return [];
  const prioritizeBody = source.kind === "web" && !REFERENCE_QUESTION.test(question);
  const index = chunkSource(source).map((candidate) => {
    const tokens = tokenize(`${candidate.section.heading ?? ""} ${candidate.text}`);
    const frequency = new Map<string, number>();
    for (const token of tokens) frequency.set(token, (frequency.get(token) ?? 0) + 1);
    return { candidate, length: tokens.length, frequency };
  });
  if (!index.length) return [];
  const average = index.reduce((sum, item) => sum + item.length, 0) / index.length || 1;
  const weights = query.map((term) => {
    const count = index.filter(({ frequency }) => frequency.has(term)).length;
    return { term, idf: Math.log(1 + (index.length - count + 0.5) / (count + 0.5)) };
  });
  return index.map(({ candidate, length, frequency }) => {
    const lengthFactor = 1.2 * (0.25 + 0.75 * length / average);
    const score = weights.reduce((sum, { term, idf }) => {
      const count = frequency.get(term) ?? 0;
      return sum + idf * count * 2.2 / (count + lengthFactor);
    }, 0);
    const isReference = prioritizeBody && REFERENCE_HEADING.test(candidate.section.heading ?? "");
    return { candidate, score: isReference ? score * 0.25 : score };
  }).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score).slice(0, TOP_K).map(({ candidate }) => candidate);
}
