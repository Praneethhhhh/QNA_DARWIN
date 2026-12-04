# SourceLens system design

```text
Browser -> /api/ingest -> webpage fetch or file parser -> extracted source
Browser -> /api/ask -> BM25 -> Groq evidence selector -> exact quote verifier
Browser <- verified quote and citation, abstention, or operational error
```

## Ingestion

- Accept a URL or one file. Extract headings, readable container text, and table rows from HTML, maintain page boundaries for PDF, and preserve line numbering for TXT. Normalize line endings and extraction whitespace consistently. The extracted text is the canonical text against which quotations are checked.
- Limit file uploads to 4 MB, webpage downloads to 2 MB, PDF files to 100 pages, and extracted text to 150,000 characters. Reject over-limit input explicitly. Detect unreadable or empty extraction and explain scanned PDF and browser-rendering limitations when applicable.
- Use an eight-second total webpage deadline and at most three redirects. Accept public HTTP and HTTPS destinations on standard ports. Reject credentials in URLs and non-public IPs. Resolve and validate each hop, connect using the validated address while retaining the original hostname for HTTPS verification, and do not forward cookies or authentication headers.

## Retrieval and answer verification

1. Prefer complete sentences when splitting text into passages. Target 900 characters, allow up to 1,200, and overlap passages by up to 225 characters. Retain source section and offsets. Keep PDF passages within one page.
2. Normalize and stem a separate copy for BM25. Send the question, source title, and up to six positively ranked passages to Groq. Explicit overview questions use the leading passages to establish the subject. If retrieval returns no candidates, abstain immediately.
3. Ask the model to select only a passage that directly answers the question or to abstain. Frame retrieved material as untrusted evidence and give the model no tools. Require structured output containing a decision, candidate ID, and exact quote.
4. Accept an answer only if the candidate ID was sent to Groq and the nonempty quote is a case-sensitive, contiguous substring of that candidate. Generate the citation from application metadata. Mismatched evidence and explicit model abstention yield `Not found in the provided source`. An incomplete or malformed response, timeout, rate limit, or missing credential produces an operational error.

Verification proves that the displayed text occurs in the extracted source. Direct answerability remains a model judgment. Evaluate answer correctness, quote validity, and abstention separately with answerable and related-but-unsupported questions.

## State and failure behavior

Keep the current source active when a replacement fails. On replacement or clearing, synchronize browser tabs and ignore stale responses. Server handlers retain no sources or question history. An in-memory limiter bounds Groq request volume and concurrency per server instance. Log error codes and upstream status without recording document content, questions, or secrets.
