"use client";

import { useEffect, useState, type FormEvent } from "react";
import { isSource, MAX_FILE, MAX_QUESTION, NOT_FOUND, record, webUrl, type Answer, type Citation, type Source } from "../lib/source.ts";

const example = "https://www.iana.org/domains/reserved";
const storageKey = "sourcelens.workspace.v1";
type Turn = { id: string; sourceId: string; question: string; result: Answer };

function loadWorkspace(): { source: Source; turns: Turn[] } | null {
  const raw = localStorage.getItem(storageKey);
  const data: unknown = raw ? JSON.parse(raw) : null;
  if (!record(data) || data.version !== 1 || !isSource(data.source)) return null;
  const source = data.source;
  const turns = Array.isArray(data.turns) ? data.turns.filter((turn): turn is Turn => {
    if (!record(turn) || typeof turn.id !== "string" || typeof turn.question !== "string" || turn.sourceId !== source.id || !record(turn.result)) return false;
    if (turn.result.status === "not_found") return turn.result.message === NOT_FOUND;
    return turn.result.status === "answered" && typeof turn.result.quote === "string" && record(turn.result.citation)
      && turn.result.citation.kind === source.kind && turn.result.citation.title === source.title;
  }).slice(-20) : [];
  return { source, turns };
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

export default function Home() {
  const [mode, setMode] = useState<"url" | "file">("url");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState<"source" | "answer" | null>(null);
  const [sourceError, setSourceError] = useState("");
  const [answerError, setAnswerError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = loadWorkspace();
      if (saved) {
        setSource(saved.source);
        setTurns(saved.turns);
      }
    } catch {
      // A restricted or invalid browser store leaves the session in memory.
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      if (source) localStorage.setItem(storageKey, JSON.stringify({ version: 1, source, turns }));
      else localStorage.removeItem(storageKey);
    } catch {
      // Storage can be unavailable or full.
    }
  }, [ready, source, turns]);

  async function ingest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setSourceError("");
    if (mode === "file" && (!file || file.size > MAX_FILE)) {
      setSourceError(file ? "Choose a file of 4 MB or less." : "Choose a TXT or PDF file.");
      return;
    }
    const body = new FormData();
    if (file) body.set("file", file);
    setLoading("source");
    try {
      const result = await post<{ source: Source }>("/api/ingest", mode === "file" ? body : { url });
      setSource(result.source);
      setTurns([]);
      setQuestion("");
      setAnswerError("");
    } catch (error) {
      setSourceError(error instanceof Error ? error.message : "Could not load the source.");
    } finally {
      setLoading(null);
    }
  }

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = question.trim();
    if (!source || !query || loading) return;
    setLoading("answer");
    setAnswerError("");
    try {
      const result = await post<Answer>("/api/ask", { source, question: query });
      setTurns((previous) => [...previous, { id: crypto.randomUUID(), sourceId: source.id, question: query, result }].slice(-20));
      setQuestion("");
    } catch (error) {
      setAnswerError(error instanceof Error ? error.message : "Could not answer the question.");
    } finally {
      setLoading(null);
    }
  }

  function clear() {
    setMode("url");
    setSource(null);
    setTurns([]);
    setQuestion("");
    setUrl("");
    setFile(null);
    setSourceError("");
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
              <input id="url" type="url" placeholder="https://example.com/article" value={url} onChange={(event) => setUrl(event.target.value)} required maxLength={2048} />
              <button type="button" className="quiet example" onClick={() => setUrl(example)} disabled={Boolean(loading)}>Use an example URL</button>
            </> : <>
              <label htmlFor="file">Upload a document</label>
              <input id="file" type="file" accept=".txt,.pdf,text/plain,application/pdf" onChange={(event) => setFile(event.target.files?.[0] ?? null)} required />
              <p className="hint">TXT or text-based PDF, up to 4 MB.</p>
            </>}
            {sourceError && <p role="alert" className="error">{sourceError}</p>}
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
            <textarea id="question" rows={3} maxLength={MAX_QUESTION} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder={source ? "What would you like to know?" : "Load a source to start asking questions."} disabled={!source || Boolean(loading)} required />
            <div className="ask-actions">
              <p className="hint">Relevant excerpts are sent to Groq.</p>
              <button type="submit" className="primary" disabled={!source || !question.trim() || Boolean(loading)}>{loading === "answer" ? "Checking source…" : "Ask question"}</button>
            </div>
            {answerError && <p role="alert" className="error">{answerError}</p>}
          </form>
          <div aria-live="polite" className="results">
            {turns.length === 0 && <p className="empty">{loading === "answer" ? "Looking for a supporting passage…" : "Your answers and citations will appear here."}</p>}
            {[...turns].reverse().map(({ id, question: asked, result }) => <article key={id} className="turn">
              <h3>{asked}</h3>
              {result.status === "answered" ? <figure><blockquote>{result.quote}</blockquote><CitationLabel citation={result.citation} /></figure>
                : <p className="abstain">{result.message}</p>}
            </article>)}
          </div>
        </section>
      </div>
    </main>
  );
}
