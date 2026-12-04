"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { isSource, MAX_FILE, MAX_QUESTION, MAX_WEB_URL, NOT_FOUND, record, webUrl, type Answer, type Citation, type Evidence, type Source } from "../lib/source.ts";

const example = "https://www.iana.org/domains/reserved";
const storageKey = "sourcelens.workspace.v1";
type Turn = { id: string; sourceId: string; question: string; result: Answer };
type Workspace = { source: Source; turns: Turn[] };

function isEvidence(value: unknown, source: Source): value is Evidence {
  return record(value) && typeof value.quote === "string" && record(value.citation)
    && value.citation.kind === source.kind && typeof value.citation.title === "string"
    && (source.kind !== "web" || value.citation.url === source.url);
}

function sameSource(previous: Source, next: Source) {
  if (previous.kind !== next.kind) return false;
  if (next.kind === "web") return previous.url === next.url;
  return previous.title === next.title && previous.sections.length === next.sections.length &&
    previous.sections.every((section, i) => section.page === next.sections[i].page && section.startLine === next.sections[i].startLine && section.text === next.sections[i].text);
}

function readWorkspace(): Workspace | null | undefined {
  let raw: string | null;
  try { raw = localStorage.getItem(storageKey); } catch { return undefined; }
  let data: unknown;
  try { data = raw ? JSON.parse(raw) : null; } catch { return null; }
  if (!record(data) || data.version !== 1 || !isSource(data.source)) return null;
  const source = data.source;
  const turns = Array.isArray(data.turns) ? data.turns.filter((turn): turn is Turn => {
    if (!record(turn) || typeof turn.id !== "string" || typeof turn.question !== "string" || turn.sourceId !== source.id || !record(turn.result)) return false;
    if (turn.result.status === "not_found") return turn.result.message === NOT_FOUND;
    const details = turn.result.details;
    return turn.result.status === "answered" && (turn.result.answer === undefined || typeof turn.result.answer === "string") && isEvidence(turn.result, source)
      && (details === undefined || (Array.isArray(details) && details.every((detail) => isEvidence(detail, source))));
  }).slice(-20) : [];
  return { source, turns };
}

function withWorkspaceLock<T>(action: () => T): Promise<T> {
  return navigator.locks ? navigator.locks.request(storageKey, action) : Promise.resolve(action());
}

async function post<T>(path: string, body: FormData | object): Promise<T> {
  const multipart = body instanceof FormData;
  const response = await fetch(path, {
    method: "POST",
    headers: multipart ? undefined : { "Content-Type": "application/json" },
    body: multipart ? body : JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(data?.error?.message ?? (response.status === 413 ? "The source exceeds the supported size." : "Request failed. Try again."));
  }
  return data as T;
}

function CitationLabel({ citation }: { citation: Citation }) {
  const url = citation.kind === "web" ? webUrl(citation.url) : null;
  const location = citation.kind === "pdf" ? `Page ${citation.page}`
    : citation.kind === "txt" ? citation.startLine === citation.endLine ? `Line ${citation.startLine}` : `Lines ${citation.startLine}–${citation.endLine}`
    : citation.heading;
  return <figcaption>
    {url ? <a href={url.href} target="_blank" rel="noreferrer">{citation.title}</a> : <span>{citation.title}</span>}
    {location && <span className="location">{location}</span>}
  </figcaption>;
}

function EvidenceQuote({ evidence }: { evidence: Evidence }) {
  return <figure><blockquote>{evidence.quote}</blockquote><CitationLabel citation={evidence.citation} /></figure>;
}

export default function Home() {
  const [mode, setMode] = useState<"url" | "file">("url");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const workspaceRef = useRef<Workspace | null>(null);
  const storageUnavailable = useRef(false);
  const sourceRevision = useRef(0);
  const source = workspace?.source ?? null;
  const turns = workspace?.turns ?? [];
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState<"source" | "answer" | null>(null);
  const [sourceError, setSourceError] = useState("");
  const [sourceNotice, setSourceNotice] = useState("");
  const [answerError, setAnswerError] = useState("");
  const questionField = useRef<HTMLTextAreaElement>(null);
  const restoreQuestionFocus = useRef(false);
  const questionTooLong = question.length > MAX_QUESTION;
  useEffect(() => {
    const initial = readWorkspace();
    workspaceRef.current = initial ?? null;
    setWorkspace(initial ?? null);
    setUrl(initial?.source.url ?? "");

    function syncWorkspace(event: StorageEvent) {
      if (event.storageArea !== localStorage || (event.key !== null && event.key !== storageKey)) return;
      const next = readWorkspace();
      if (next === undefined) return;
      if (workspaceRef.current?.source.id !== next?.source.id) {
        sourceRevision.current++;
        setMode("url");
        setUrl(next?.source.url ?? "");
        setFile(null);
        setAnswerError("");
        setSourceError("");
        setSourceNotice("The active source changed in another tab. Review your draft before sending.");
      }
      storageUnavailable.current = false;
      workspaceRef.current = next;
      setWorkspace(next);
    }
    window.addEventListener("storage", syncWorkspace);
    return () => window.removeEventListener("storage", syncWorkspace);
  }, []);

  useEffect(() => {
    if (!loading && restoreQuestionFocus.current) {
      restoreQuestionFocus.current = false;
      questionField.current?.focus();
    }
  }, [loading]);

  function latestWorkspace() {
    const saved = storageUnavailable.current ? undefined : readWorkspace();
    return saved === undefined ? workspaceRef.current : saved;
  }

  function saveWorkspace(next: Workspace | null) {
    workspaceRef.current = next;
    setWorkspace(next);
    try {
      if (next) localStorage.setItem(storageKey, JSON.stringify({ version: 1, ...next }));
      else localStorage.removeItem(storageKey);
      storageUnavailable.current = false;
    } catch {
      storageUnavailable.current = true;
    }
  }

  async function ingest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setSourceError("");
    setSourceNotice("");
    if (mode === "file" && (!file || file.size > MAX_FILE)) {
      setSourceError(file ? "Choose a file of 4 MB or less." : "Choose a TXT or PDF file.");
      return;
    }
    const body = new FormData();
    if (file) body.set("file", file);
    const revision = sourceRevision.current;
    const previousId = workspaceRef.current?.source.id;
    setLoading("source");
    try {
      const result = await post<{ source: Source }>("/api/ingest", mode === "file" ? body : { url });
      await withWorkspaceLock(() => {
        const latest = latestWorkspace();
        if (sourceRevision.current !== revision || latest?.source.id !== previousId) return;
        if (latest && sameSource(latest.source, result.source)) {
          saveWorkspace({ source: { ...result.source, id: latest.source.id }, turns: latest.turns });
          setSourceNotice("Source refreshed. Your question history was kept.");
          return;
        }
        sourceRevision.current++;
        saveWorkspace({ source: result.source, turns: [] });
        setQuestion("");
        setAnswerError("");
      });
    } catch (error) {
      if (sourceRevision.current === revision) setSourceError(error instanceof Error ? error.message : "Could not load the source.");
    } finally {
      setLoading(null);
    }
  }

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = question.trim();
    if (!source || !query || questionTooLong || loading) return;
    const revision = sourceRevision.current;
    setLoading("answer");
    setAnswerError("");
    try {
      const result = await post<Answer>("/api/ask", { source, question: query });
      await withWorkspaceLock(() => {
        const latest = latestWorkspace();
        if (sourceRevision.current !== revision || latest?.source.id !== source.id) return;
        const turn = { id: crypto.randomUUID(), sourceId: source.id, question: query, result };
        if (JSON.stringify(latest.source.sections) !== JSON.stringify(source.sections)) {
          setAnswerError("The source was refreshed while answering. Submit your question again.");
          return;
        }
        saveWorkspace({ source: latest.source, turns: [...latest.turns, turn].slice(-20) });
        setQuestion("");
      });
    } catch (error) {
      if (sourceRevision.current === revision) setAnswerError(error instanceof Error ? error.message : "Could not answer the question.");
    } finally {
      if (sourceRevision.current === revision) restoreQuestionFocus.current = true;
      setLoading(null);
    }
  }

  async function clear() {
    sourceRevision.current++;
    await withWorkspaceLock(() => saveWorkspace(null));
    setMode("url");
    setQuestion("");
    setUrl("");
    setFile(null);
    setSourceError("");
    setSourceNotice("");
    setAnswerError("");
  }

  return (
    <main className="shell">
      <header className="brand"><span className="brand-mark" aria-hidden="true">▤</span><span>SourceLens</span></header>
      <section className="intro">
        <h1>Ask your source.</h1>
        <p>Load a webpage or document and get answers backed by exact quotes.</p>
      </section>

      <div className="workspace">
        <section className="panel source-panel" aria-labelledby="source-heading">
          <h2 id="source-heading">Source</h2>
          <div className="switcher" aria-label="Source type">
            <button type="button" aria-pressed={mode === "url"} onClick={() => { setMode("url"); setSourceError(""); }} disabled={Boolean(loading)}>Webpage</button>
            <button type="button" aria-pressed={mode === "file"} onClick={() => { if (mode !== "file") setFile(null); setMode("file"); setSourceError(""); }} disabled={Boolean(loading)}>Document</button>
          </div>
          <form onSubmit={ingest}>
            {mode === "url" ? <>
              <label htmlFor="url">Public webpage URL</label>
              <input id="url" type="url" placeholder="https://example.com/article" value={url} onChange={(event) => { setUrl(event.target.value); setSourceError(""); setSourceNotice(""); }} required maxLength={MAX_WEB_URL} disabled={loading === "source"} />
              <button type="button" className="quiet example" onClick={() => { setUrl(example); setSourceError(""); setSourceNotice(""); }} disabled={Boolean(loading)}>Use an example URL</button>
            </> : <>
              <label htmlFor="file">Upload a document</label>
              <input id="file" type="file" accept=".txt,.pdf,text/plain,application/pdf" onChange={(event) => { setFile(event.target.files?.[0] ?? null); setSourceError(""); setSourceNotice(""); }} required disabled={loading === "source"} />
              <p className="hint">TXT or text-based PDF, up to 4 MB and 150,000 extracted characters. PDFs can have up to 100 pages.</p>
            </>}
            {sourceError && <p role="alert" className="error">{sourceError}</p>}
            {sourceNotice && <p role="status" className="hint">{sourceNotice}</p>}
            <button className="primary load" disabled={Boolean(loading)} type="submit">{loading === "source" ? "Loading source…" : "Load source"}</button>
          </form>
          {source && <div className="active-source">
            <span className="active-label"><span aria-hidden="true" /> Source loaded</span>
            <strong>{source.title}</strong>
            <button type="button" className="quiet" onClick={clear} disabled={Boolean(loading)}>Clear saved session</button>
          </div>}
        </section>

        <section className="panel question-panel" aria-labelledby="question-heading">
          <h2 id="question-heading">Ask a question</h2>
          <form onSubmit={ask}>
            <label className="sr-only" htmlFor="question">Your question</label>
            <textarea id="question" ref={questionField} rows={3} aria-describedby="question-limit" aria-invalid={questionTooLong} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder={source ? "What would you like to know?" : "Load a source to start asking questions."} disabled={!source || Boolean(loading)} required />
            <div className="ask-actions">
              <div>
                <p className="hint">Relevant excerpts are sent to Groq.</p>
                <p id="question-limit" className={questionTooLong ? "error" : "hint"}>{question.length}/{MAX_QUESTION} characters{questionTooLong ? " · Shorten your question to submit." : ""}</p>
              </div>
              <button type="submit" className="primary" disabled={!source || !question.trim() || questionTooLong || Boolean(loading)}>{loading === "answer" ? "Checking source…" : "Ask question"}</button>
            </div>
            {answerError && <p role="alert" className="error">{answerError}</p>}
          </form>
          <div aria-live="polite" className="results">
            {turns.length === 0 && <p className="empty">{loading === "answer" ? "Looking for a supporting passage…" : "Your answers and citations will appear here."}</p>}
            {[...turns].reverse().map(({ id, question: asked, result }) => <article key={id} className="turn">
              <h3>{asked}</h3>
              {result.status === "answered" ? <>
                {result.answer && <p>{result.answer}</p>}
                <h4>Supporting evidence</h4>
                <EvidenceQuote evidence={result} />
                {result.details?.length ? <div className="evidence-details">
                  <h4>More from the source</h4>
                  {result.details.map((detail) => <EvidenceQuote key={detail.quote} evidence={detail} />)}
                </div> : null}
              </>
                : <p className="abstain">{result.message}</p>}
            </article>)}
          </div>
        </section>
      </div>
    </main>
  );
}
