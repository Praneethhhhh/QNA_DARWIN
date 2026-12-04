# SourceLens data and persistence design

The MVP keeps a single versioned workspace in browser `localStorage` under `sourcelens.workspace.v1`. Vercel functions process each request independently. A relational database, user accounts, and server-side document storage are unnecessary for the single-browser workflow.

| Record | Fields |
| --- | --- |
| `Workspace` | `version: 1`, `source`, `turns` |
| `Source` | `id`, `kind: web \| pdf \| txt`, `title`, optional `url`, ordered `sections` |
| `Section` | `id`, `text`, and `location` with a web heading when available, a one-based PDF page, or a one-based TXT starting line |
| `Turn` | `id`, `sourceId`, `question`, and an answered result or `not_found` result |
| `AnsweredResult` | `status`, `quote`, `citation` |

Derive retrieval passages and the BM25 index from the current source on demand. Keep up to 20 completed turns for that source, dropping the oldest first. Exclude raw uploads, provider responses, credentials, and transient operational errors from storage.

## Lifecycle

- Restore a valid version 1 workspace on page load. Start fresh if the saved state is invalid or incompatible. If storage is blocked or full, keep the current workspace in memory for the tab session.
- Replace the persisted source and its question history together after successful ingestion. On failure, retain the previous source. Synchronize the active workspace across tabs on storage changes. Use Web Locks where supported to serialize writes. Clearing removes both saved and active state, and late answers cannot recreate the cleared session.
- Data stays available in the same browser and origin until the user clears it or browser storage is removed. Asking a question sends the query and selected passages to Groq. The app has no server-side history to recover or synchronize across browsers.
