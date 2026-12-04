import { randomUUID } from "node:crypto";
import { load } from "cheerio";
import { AppError } from "./http.ts";
import { MAX_FILE, MAX_PAGES, MAX_TEXT, type Section, type Source } from "./source.ts";

function source(fields: Omit<Source, "id">): Source {
  if (!fields.sections.length) throw new AppError(422, "SOURCE_UNREADABLE", "No readable text was found in this source.");
  if (fields.sections.reduce((size, section) => size + section.text.length, 0) > MAX_TEXT) {
    throw new AppError(413, "SOURCE_TOO_LARGE", "The extracted text exceeds 150,000 characters.");
  }
  return { id: randomUUID(), ...fields };
}

const clean = (text: string) => text.replace(/\s+/g, " ").trim();

export function extractHtml(html: string, url: string): Source {
  const $ = load(html);
  const title = (clean($("title").first().text()) || new URL(url).hostname).slice(0, 300);
  $("script,style,header,nav,footer,aside,noscript,svg,form,[role=navigation],[aria-hidden=true],.mw-editsection,.mw-jump-link").remove();
  const primary = $("main,[role=main]").first();
  const article = $("article").first();
  const root = primary.length ? primary : article.length ? article : $("body");
  const sections: Section[] = [];
  let heading: string | undefined;
  let paragraphs: string[] = [];
  const finishSection = () => {
    if (paragraphs.length) sections.push({ id: `web-${sections.length + 1}`, heading, text: paragraphs.join("\n\n") });
    paragraphs = [];
  };
  root.find("h1,h2,h3,h4,p,li,blockquote,pre,dt,dd").each((_, element) => {
    const block = $(element);
    const text = clean(block.text());
    if (!text) return;
    if (/^h[1-4]$/.test(element.tagName) && sections.length < MAX_PAGES - 1) {
      finishSection();
      heading = text.slice(0, 300);
      return;
    }
    if (!block.parentsUntil(root, "p,li,blockquote,pre,dt,dd").length) paragraphs.push(text);
  });
  finishSection();
  const plain = clean(root.text());
  if (!sections.length && plain.length >= 30) sections.push({ id: "web-1", text: plain });
  if (!sections.length) throw new AppError(422, "SOURCE_UNREADABLE", "No readable page text was found. Try another URL or upload a document.");
  return source({ kind: "web", title, url, sections });
}

function extractText(bytes: Uint8Array, title: string): Source {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/\r\n?/g, "\n");
  } catch {
    throw new AppError(422, "SOURCE_UNREADABLE", "Save the text file as UTF-8 and try again.");
  }
  if (text.includes("\0")) throw new AppError(422, "SOURCE_UNREADABLE", "The file does not contain readable UTF-8 text.");
  const sections = text.trim() ? [{ id: "txt-1", text, startLine: 1 }] : [];
  return source({ kind: "txt", title, sections });
}

async function extractPdf(bytes: Uint8Array, title: string): Promise<Source> {
  const { getDocumentProxy, extractText: extractPdfText } = await import("unpdf");
  try {
    const pdf = await getDocumentProxy(bytes);
    try {
      if (pdf.numPages > MAX_PAGES) throw new AppError(413, "SOURCE_TOO_LARGE", "PDFs can contain up to 100 pages.");
      const { text } = await extractPdfText(pdf, { mergePages: false });
      const sections = text.flatMap((value, index): Section[] => value.trim()
        ? [{ id: `pdf-${index + 1}`, text: value.trim(), page: index + 1 }]
        : []);
      if (!sections.length) throw new AppError(422, "SOURCE_UNREADABLE", "This PDF has no selectable text. Upload a text-based PDF or a TXT file.");
      return source({ kind: "pdf", title, sections });
    } finally {
      await pdf.loadingTask.destroy();
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(422, "SOURCE_UNREADABLE", "This PDF could not be read. Check whether it is damaged or password-protected.");
  }
}

export async function extractFile(file: File): Promise<Source> {
  if (file.size > MAX_FILE) throw new AppError(413, "SOURCE_TOO_LARGE", "Upload a file of 4 MB or less.");
  if (!file.size) throw new AppError(422, "SOURCE_UNREADABLE", "The uploaded file is empty.");
  const title = file.name.slice(0, 300);
  const name = file.name.toLowerCase();
  if (!name.endsWith(".txt") && !name.endsWith(".pdf")) {
    throw new AppError(400, "UNSUPPORTED_FILE", "Choose a TXT or PDF file.");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  return name.endsWith(".pdf") ? extractPdf(bytes, title) : extractText(bytes, title);
}
