# SourceLens tech stack

| Layer | Choice | Purpose |
| --- | --- | --- |
| App | Next.js App Router, TypeScript, plain CSS | One project for the UI and server-side API. |
| Runtime | Node.js 24 and npm | Match local and Vercel runtimes and commit the npm lockfile. |
| Ingestion | Node HTTP/HTTPS, Cheerio, `unpdf`, `TextDecoder` | Bounded webpage requests, HTML text extraction, page-level PDF text, and UTF-8 TXT decoding. |
| Retrieval | In-memory BM25 | Rank passages for the current question without an embedding service or vector database. |
| Evidence selection | Groq `openai/gpt-oss-20b` | Free-tier model with strict JSON schema support for selecting a quote or abstaining. |
| Persistence | Browser `localStorage` | Restore the latest workspace on the same browser without backend infrastructure. |
| Deployment | GitHub repository and Vercel | Import the repository into Vercel and deploy the Next.js app. Add a Deploy button after the repository URL is known. |

## Setup inputs

- Set `GROQ_API_KEY` in the ignored `.env` file for local runs and in Vercel Environment Variables for the deployed environment. `.env.example` lists the variable name. Enter the real key directly in the local file and Vercel.
- Use an authorized GitHub repository and a Vercel scope allowed to import it. Repository access and account sign-in can be set up while the core app is built.
- Groq is the only application API key. Webpage ingestion, PDF/TXT extraction, BM25, and browser storage require no separate service credentials.

References [Groq Structured Outputs](https://console.groq.com/docs/structured-outputs) · [Groq free-tier limits](https://console.groq.com/docs/rate-limits) · [Vercel Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) · [Vercel Deploy Button](https://vercel.com/docs/deploy-button).
