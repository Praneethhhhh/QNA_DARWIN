# SourceLens

Ask questions about a public webpage or a TXT or PDF document. Every answer is an exact passage from the active source with a citation. When the available evidence does not answer the question, SourceLens says `Not found in the provided source`.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FPraneethhhhh%2FQNA_DARWIN&env=GROQ_API_KEY&envDescription=Groq%20API%20key%20for%20source-grounded%20answers&project-name=sourcelens)

## Run locally

1. Install Node.js 24 and run `npm ci`.
2. Copy `.env.example` to `.env` and set `GROQ_API_KEY` using your [Groq console](https://console.groq.com/keys). The key is used on the server.
3. Run `npm run dev` and open `http://localhost:3000`.

To deploy the existing repository directly, import it from GitHub into Vercel, set `GROQ_API_KEY`, and select **Deploy**. The deploy button above creates a new project from this repository.

## How it works

1. A server route fetches readable content from a public webpage or extracts text from an uploaded document. The browser holds the active source.
2. BM25 ranks short passages for the current question. Groq receives the question and up to six candidate passages and selects an exact quote or abstains.
3. The app checks that each selected quote appears verbatim in the identified candidate, then renders it with its own citation. Broader questions may include up to two additional verified excerpts. Provider failures appear as errors. Quote checking verifies that text exists in the source. The model still judges whether it answers the question.

The app restores the last source and up to 20 completed questions from the same browser. Reloading the same webpage or an identical upload keeps its history. **Clear saved session** clears the source and history across open tabs. Asking a question sends the question, source title, and relevant excerpts to Groq, which uses the title to resolve questions such as “Who is he?” when the excerpts identify the subject.

## Verify and demo

```sh
npm test
npm run typecheck
npm run build
```

| Source | Question | Expected result |
| --- | --- | --- |
| [IANA reserved domains](https://www.iana.org/domains/reserved) | Which RFCs describe the example domains? | Exact excerpt naming RFC 2606 and RFC 6761 with the webpage citation. |
| Same IANA page | In what year was example.com first registered? | `Not found in the provided source` |
| [Warren Buffett biography](https://en.wikipedia.org/wiki/Warren_Buffett) | Who is he? | A verbatim introduction identifying Buffett and citing the article. |
| [Northstar Support Guide](examples/northstar-support.txt) | When is the Northstar support desk open? | Monday through Friday, 09:00 to 17:00 UTC, cited to line 3. |
| [Northstar Operations Handbook](examples/northstar-handbook.pdf) | How long does the standard Northstar maintenance window last? | 45 minutes, cited to page 2. |

The automated suite covers HTML and file extraction, unsafe destinations, streamed upload limits, citation verification, provider errors, request limits, instruction-like source text, source isolation, and Wikipedia retrieval regressions.

For a two-minute walkthrough, load the IANA page, ask the RFC question, and show its exact quote and citation. Ask the registration-year question to show abstention. If time remains, upload the PDF and show the page 2 citation. Explain that retrieval narrows the evidence and quote validation grounds the displayed text.

## Limits and next steps

The app supports public HTML and text-based PDFs and TXT files up to 4 MB and 150,000 extracted characters. JavaScript-only pages, scanned PDFs, authentication, and multi-document Q&A are outside this version. The app bounds Groq request rate and concurrency per server instance. A deployment-wide budget across serverless instances would require a shared limiter. A next iteration would also measure retrieval recall and answerability on a broader evaluation set and add OCR for scanned documents.

[PRD](docs/PRD.md) · [Tech stack](docs/TECH_STACK.md) · [System design](docs/SYSTEM_DESIGN.md) · [API design](docs/API_DESIGN.md) · [Data design](docs/DB_DESIGN.md)
