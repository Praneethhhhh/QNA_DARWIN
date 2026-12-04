# SourceLens product requirements

## Goal

Build a single-page app for the Darwinbox FDE panel. A user can load one source, ask questions about it, and inspect the exact text that answers each question. The one-hour target is a verified Vercel demo with a locally runnable project as a submission fallback.

## MVP features

| Feature | User experience |
| --- | --- |
| Load a webpage | Paste a public HTTP or HTTPS URL and load readable page text. Show the loaded source and a helpful message for an invalid link, blocked response, timeout, or unreadable page. |
| Upload a document | Load a UTF-8 TXT file or a text-based PDF. Show a helpful message for oversized, empty, corrupt, encrypted, or scanned files. |
| Ask a question | Ask a standalone question about the active source. Show a loading state while processing. Each question uses the current source independently. |
| Inspect evidence | Display the exact extracted passage as the answer with a webpage link, PDF page number, or TXT line range. |
| Abstain | Display `Not found in the provided source` when the system cannot establish a directly supported answer. Display a retryable error when Groq is unavailable. |
| Resume or clear | Restore the last source and up to 20 results in the same browser. Allow the user to clear the saved session. |

The first release supports one active source at a time. OCR, browser-rendered webpages, accounts, cross-device history, and multi-source answers are outside v1. The UI explains that selected excerpts are sent to Groq when a question is asked.

## Demo acceptance

- Load the [IANA reserved domains page](https://www.iana.org/domains/reserved). Ask which RFCs describe example domains and verify that the displayed quote names RFC 2606 and RFC 6761. Ask in what year `example.com` was first registered and verify the exact abstention message.
- Load self-authored TXT and PDF fixtures. Confirm the expected answer, exact extracted quote, and correct location for each.
- Verify rejection of a fabricated quote, use of a source containing instruction-like text, and source isolation after a successful switch. Check invalid URL, blocked or timed-out fetch, and unreadable PDF handling.
- Verify the production build and smoke-test the deployed URL. Deliver a README with setup, test data and observed results, and known limitations. Record the two-minute normal and edge-case demo after the smoke test. The assessment accepts a runnable app folder or hosted link with the submission materials.

## One-hour priorities

Spend roughly five minutes on docs and scaffolding, 20 on ingestion and UI, 15 on retrieval and QA, and 15 on deployment and verification. Use the remaining time for the recording if the live checks pass. Defer session persistence and visual polish first if time is tight.
