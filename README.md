# SourceLens

[WebPage Fetching Demo](https://drive.google.com/file/d/161MU0D1q0D8NNr8mDvkcrf42N3rlAZHN/view?usp=sharing)
<br>
<br>
[Doc Fetching Demo](https://drive.google.com/file/d/1rY9Cr5k-VC1h0e_zvRHYXtwrUFB8137E/view?usp=drive_link)

SourceLens answers questions about a public webpage or an uploaded TXT or PDF. Each answer quotes the source and cites the webpage, PDF page, or TXT lines. If the source lacks an answer, SourceLens says `Not found in the provided source`.

## Try it

1. Select **Use an example URL**, then **Load source**.
2. Ask “Which RFCs describe the example domains?” The answer should cite RFC 2606 and RFC 6761.
3. To try a document, select **Document**, upload the [sample TXT](examples/northstar-support.txt), and choose **Load source**. Ask “When is the support desk open?” The answer should quote the weekday hours and cite line 3.

## Supported sources

| Source | Citation | Input requirements |
| --- | --- | --- |
| Webpage | Page link and section heading when available | Public HTML page |
| TXT | Line number or range | UTF-8 text |
| PDF | Page number | Selectable text, up to 100 pages. Try the [sample PDF](examples/northstar-handbook.pdf). |

Uploads support up to 4 MB per file and 150,000 extracted characters. SourceLens works with one source at a time and sends your question, the source title, and relevant excerpts to Groq. Use **Clear saved session** to remove the saved source and question history from your browser.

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

## Project documentation

- [Product requirements](docs/PRD.md)
- [Technology stack](docs/TECH_STACK.md)
- [System design](docs/SYSTEM_DESIGN.md)
- [API reference](docs/API_DESIGN.md)
- [Data storage design](docs/DB_DESIGN.md)
