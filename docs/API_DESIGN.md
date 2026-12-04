# SourceLens API design

The Next.js Node.js route handlers accept same-origin requests. Both routes return JSON and set `Cache-Control: no-store`.

## `POST /api/ingest`

| Request content type | Body |
| --- | --- |
| `application/json` | `{ "url": "https://www.iana.org/domains/reserved" }` |
| `multipart/form-data` | One field named `file` containing a `.txt` or `.pdf` file |

Return `200` with `{ source }`. The source contains a generated ID, kind, display title, final public URL for web sources, and ordered sections with extracted text and location metadata. Validate type and size before parsing when the request metadata permits it, and enforce the actual file and extraction limits during processing.

## `POST /api/ask`

Accept JSON `{ source, question }`. Validate the source structure, text and location bounds, and a trimmed question of 1–500 characters. The request contains the current extracted source because the server has no persistent session. This endpoint treats source metadata as display data and never fetches a supplied URL.

Return one of the following `200` results.

```json
{"status":"answered","quote":"Exact text from the candidate passage.","citation":{"kind":"pdf","title":"guide.pdf","page":2}}
```

```json
{"status":"not_found","message":"Not found in the provided source"}
```

An answered citation includes `kind` and `title`, plus `url` for a webpage, `page` for a PDF, or `startLine` and `endLine` for TXT. A webpage citation may include a section heading. The application derives these fields from the matched candidate and source location.

## Error responses

Return `{ "error": { "code": "...", "message": "..." } }` for operational and input failures.

| Status | Representative codes |
| --- | --- |
| `400` | `INVALID_INPUT`, `INVALID_URL`, `UNSAFE_URL`, `UNSUPPORTED_FILE` |
| `413` | `SOURCE_TOO_LARGE` |
| `422` | `SOURCE_BLOCKED`, `SOURCE_UNAVAILABLE`, `SOURCE_UNREADABLE` |
| `503` | `QA_UNAVAILABLE`, `QA_RATE_LIMITED` |
| `504` | `SOURCE_TIMEOUT`, `QA_TIMEOUT` |

Map unexpected internal errors to a generic `500` message. Translate platform-level `413` responses into actionable upload feedback in the UI. Browser responses never include the API key or raw provider output.
