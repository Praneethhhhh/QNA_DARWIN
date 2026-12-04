import { stemmer } from "stemmer";
import type { Section, Source } from "./source.ts";

const CHUNK_SIZE = 900;
const MAX_CHUNK = 1200;
const OVERLAP = 225;
const TOP_K = 6;
const STOP = new Set("a an and are as at be by can did do does for from had has have how i in is it of on or that the their this to was were what whats when where which who why will with would you".split(" "));
const BIRTH_TERMS = new Set(["birth", "birthdate", "birthday", "born", "dob"]);
const HOURS_TERMS = new Set(["available", "availability", "open", "opens", "opening", "hours"]);
const REFERENCE_HEADING = /^(?:references|notes|citations|bibliography|works cited|external links|further reading)$/i;
const REFERENCE_QUESTION = /\b(?:references?|citations?|cite[ds]?|bibliography|sources?|footnotes?|external links|further reading)\b/i;
const OVERVIEW = /^(?:who (?:is|was|are|were) (?:he|she|they|this(?: person)?)|what (?:is|was) (?:it|this(?: page| document| article)?)(?: about)?|(?:summarize|describe) (?:it|this(?: page| document| article)?))\s*[?!.]*$/i;
const NAMED_OVERVIEW = /^(?:who (?:is|was|are|were)|tell me about|describe)\s+(.+?)\s*[?!.]*$/i;
const sentences = new Intl.Segmenter("en", { granularity: "sentence" });

export type Candidate = { id: string; section: Section; start: number; text: string };

function nameWords(text: string) {
  return text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").match(/[\p{L}]+/gu) ?? [];
}

export function overviewSubject(source: Source, question: string): string | undefined {
  const title = source.title.replace(/\.(?:pdf|txt)$/i, "").split(/\s+[-–—|]\s+/, 1)[0].trim();
  if (OVERVIEW.test(question.trim())) return title;
  const requested = question.trim().match(NAMED_OVERVIEW)?.[1];
  if (!requested) return;
  const actual = nameWords(title);
  const asked = nameWords(requested);
  if (actual.length < 2 || asked.length !== actual.length || asked.slice(0, -1).some((word, i) => word !== actual[i])) return;
  const surname = actual.at(-1) ?? "";
  const variant = asked.at(-1) ?? "";
  if (surname === variant) return title;
  if (Math.min(surname.length, variant.length) < 5 || Math.abs(surname.length - variant.length) !== 1) return;
  const [short, long] = surname.length < variant.length ? [surname, variant] : [variant, surname];
  if ([...long].some((_, i) => long.slice(0, i) + long.slice(i + 1) === short)) return title;
}

function tokenize(text: string): string[] {
  const normalized = text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[’']s\b/g, "")
    .replace(/\b(?:customer\s+(?:service|support)|(?:support|help)\s+desk)\b/g, "support")
    .replace(/\b(?:servicing|maintenance)\b/g, "maintenance")
    .replace(/\b(?:lengthy|duration|lasts|long)\b/g, "duration")
    .replace(/\b(?:routine|standard)\b/g, "standard");
  return (normalized.match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((token) => !STOP.has(token))
    .map((token) => {
      if (BIRTH_TERMS.has(token)) return "birth";
      if (HOURS_TERMS.has(token)) return "hours";
      return /^[a-z]+$/.test(token) ? stemmer(token) : token;
    });
}

export function chunkSource(source: Source): Candidate[] {
  const chunks: Candidate[] = [];
  for (const section of source.sections) {
    const boundaries = [...sentences.segment(section.text)].map(({ index }) => index);
    let start = 0;
    while (start < section.text.length) {
      const limit = Math.min(start + CHUNK_SIZE, section.text.length);
      const previousSentence = boundaries.findLast((boundary) => boundary <= limit && boundary >= start + CHUNK_SIZE / 2);
      const nextSentence = boundaries.find((boundary) => boundary > limit && boundary <= start + MAX_CHUNK);
      const space = section.text.lastIndexOf(" ", limit - 1);
      const end = section.text.length - start <= MAX_CHUNK ? section.text.length
        : previousSentence ?? nextSentence ?? (space > start + CHUNK_SIZE / 2 ? space : limit);
      const raw = section.text.slice(start, end);
      const text = raw.trim();
      if (text) chunks.push({ id: `c${chunks.length + 1}`, section, start: start + raw.indexOf(text), text });
      if (end === section.text.length) break;
      start = boundaries.findLast((boundary) => boundary < end && boundary >= end - OVERLAP && boundary > start) ?? end - OVERLAP;
      while (start < end && /\S/.test(section.text[start - 1]) && /\S/.test(section.text[start])) start++;
    }
  }
  return chunks;
}

export function retrieve(source: Source, question: string): Candidate[] {
  const chunks = chunkSource(source);
  const subject = overviewSubject(source, question);
  const productQuestion = /\b(?:what (?:do|does) .+ (?:sell|offer|provide|do)|what is (?:this|the) company about|what (?:products?|services?))\b/i.test(question);
  const lead = subject || productQuestion ? chunks.slice(0, 2) : [];
  if (subject && chunks.length > 2) {
    for (const fraction of [0.35, 0.65, 0.95]) lead.push(chunks[Math.floor((chunks.length - 1) * fraction)]);
  }
  const query = [...new Set(tokenize(subject ?? question))];
  if (/\b(?:birthplace|place of birth|where\b.*\bborn)\b/i.test(question)) query.push("birth");
  if (productQuestion) query.push(...tokenize("product platform software services solutions offers provides"));
  if (!query.length) return lead;
  const prioritizeBody = source.kind === "web" && !REFERENCE_QUESTION.test(question);
  const index = chunks.map((candidate) => {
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
  const ranked = index.map(({ candidate, length, frequency }) => {
    const lengthFactor = 1.2 * (0.25 + 0.75 * length / average);
    const score = weights.reduce((sum, { term, idf }) => {
      const count = frequency.get(term) ?? 0;
      return sum + idf * count * 2.2 / (count + lengthFactor);
    }, 0);
    const isReference = prioritizeBody && REFERENCE_HEADING.test(candidate.section.heading ?? "");
    return { candidate, score: isReference ? score * 0.25 : score };
  }).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score).map(({ candidate }) => candidate);
  const selected = [...new Set([...lead, ...ranked])].slice(0, TOP_K);
  // Small documents fit in a single request even when the paraphrase shares no words.
  return selected.length ? selected : chunks.length <= TOP_K ? chunks : [];
}
