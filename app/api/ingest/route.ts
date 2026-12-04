import { extractFile, extractHtml } from "../../../lib/ingestion.ts";
import { AppError, errorResponse, json, readJson } from "../../../lib/http.ts";
import { fetchPublicWebpage } from "../../../lib/public-web.ts";
import { MAX_FILE, record } from "../../../lib/source.ts";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.startsWith("application/json")) {
      const input = await readJson(request, 8192);
      const { html, url } = await fetchPublicWebpage(record(input) ? input.url : undefined);
      return json({ source: extractHtml(html, url) });
    }
    if (contentType.startsWith("multipart/form-data")) {
      if (Number(request.headers.get("content-length")) > MAX_FILE + 32_000) {
        throw new AppError(413, "SOURCE_TOO_LARGE", "Upload a file of 4 MB or less.");
      }
      const form = await request.formData().catch(() => null);
      const files = form?.getAll("file");
      if (files?.length === 1 && files[0] instanceof File) return json({ source: await extractFile(files[0]) });
    }
    throw new AppError(400, "INVALID_INPUT", "Enter a webpage URL or choose one document.");
  } catch (error) {
    return errorResponse(error);
  }
}
