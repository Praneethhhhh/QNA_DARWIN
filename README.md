# SourceLens

[Open the live demo](https://qna-darwin.vercel.app/)

SourceLens answers questions about a public webpage or an uploaded TXT or PDF. Each answer quotes the source and cites the webpage, PDF page, or TXT lines. If the source lacks an answer, SourceLens says `Not found in the provided source`.

## Try it

1. Select **Use an example URL**, then **Load source**.
2. Ask “Which RFCs describe the example domains?” The answer should cite RFC 2606 and RFC 6761.
3. To try an upload, use the [sample TXT](examples/northstar-support.txt) or [sample PDF](examples/northstar-handbook.pdf).

SourceLens uses one source at a time. Documents can be up to 4 MB and 150,000 extracted characters. PDFs must contain selectable text and can have up to 100 pages. SourceLens sends your question, the source title, and relevant excerpts to Groq. **Clear saved session** removes the source and question history from your browser.

## Run locally

1. Install Node.js 24 and run `npm ci`.
2. Copy `.env.example` to `.env` and set `GROQ_API_KEY`. Get a key from the [Groq console](https://console.groq.com/keys).
3. Run `npm run dev` and open [localhost:3000](http://localhost:3000).

## Checks

```sh
npm test
npm run typecheck
npm run build
```

[System design](docs/SYSTEM_DESIGN.md) · [API reference](docs/API_DESIGN.md)
