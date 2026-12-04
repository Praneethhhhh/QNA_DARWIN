import { lookup } from "node:dns";
import { request as httpRequest, type RequestOptions } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";
import { AppError } from "./http.ts";
import { webUrl } from "./source.ts";

const MAX_DOWNLOAD = 2_000_000;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

export function isPublicAddress(address: string) {
  const ip = ipaddr.process(address);
  if (ip.range() !== "unicast") return false;
  return ip instanceof ipaddr.IPv4 || (ip.parts[0] & 0xe000) === 0x2000;
}

function unsafeUrl() {
  return new AppError(400, "UNSAFE_URL", "Use a public HTTP or HTTPS webpage URL.");
}

function requestPage(url: URL, signal: AbortSignal): Promise<{ location: string } | { html: string }> {
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(hostname) && !isPublicAddress(hostname)) throw unsafeUrl();
  return new Promise((resolve, reject) => {
    const options: RequestOptions & { autoSelectFamily: false } = {
      signal,
      agent: false,
      autoSelectFamily: false,
      headers: { "User-Agent": "SourceLens/1.0", Accept: "text/html,application/xhtml+xml", "Accept-Encoding": "identity" },
      lookup(name, _options, callback) {
        lookup(name, { all: true }, (error, candidates) => {
          if (error) return callback(error, "", 0);
          if (!candidates.length || candidates.some(({ address }) => !isPublicAddress(address))) {
            request.destroy(unsafeUrl());
            return;
          }
          const target = candidates.find((candidate) => candidate.family === 4) ?? candidates[0];
          callback(null, target.address, target.family);
        });
      },
    };
    const request = (url.protocol === "https:" ? httpsRequest : httpRequest)(url, options, (response) => {
      const status = response.statusCode ?? 0;
      const fail = (error: AppError) => { reject(error); response.destroy(); };
      response.on("error", reject);
      if (REDIRECTS.has(status) && response.headers.location) {
        resolve({ location: response.headers.location });
        response.destroy();
        return;
      }
      if (status === 401 || status === 403 || status === 429) {
        return fail(new AppError(422, "SOURCE_BLOCKED", "The website blocked this request. Try a different public URL or upload the text."));
      }
      if (status < 200 || status >= 300) {
        return fail(new AppError(422, "SOURCE_UNAVAILABLE", `The website returned HTTP ${status}. Check the URL and try again.`));
      }
      if (!/^(text\/html|application\/xhtml\+xml)(?:\s*;|$)/i.test(response.headers["content-type"] ?? "")) {
        return fail(new AppError(422, "SOURCE_UNREADABLE", "This URL does not return an HTML webpage."));
      }
      if (Number(response.headers["content-length"]) > MAX_DOWNLOAD) {
        return fail(new AppError(413, "SOURCE_TOO_LARGE", "The webpage exceeds the 2 MB download limit."));
      }
      let size = 0;
      const buffers: Buffer[] = [];
      response.on("data", (buffer: Buffer) => {
        size += buffer.length;
        if (size > MAX_DOWNLOAD) {
          fail(new AppError(413, "SOURCE_TOO_LARGE", "The webpage exceeds the 2 MB download limit."));
          return;
        }
        buffers.push(buffer);
      });
      response.on("end", () => resolve({ html: Buffer.concat(buffers).toString("utf8") }));
    });
    request.on("error", reject);
    request.end();
  });
}

export async function fetchPublicWebpage(input: unknown) {
  let url = webUrl(input);
  if (!url) throw new AppError(400, "INVALID_URL", "Enter a valid public HTTP or HTTPS URL.");
  const signal = AbortSignal.timeout(8000);
  try {
    for (let redirects = 0; redirects <= 3; redirects++) {
      const result = await requestPage(url, signal);
      if ("html" in result) return { html: result.html, url: url.href };
      url = webUrl(new URL(result.location, url).href);
      if (!url) throw unsafeUrl();
    }
    throw new AppError(422, "SOURCE_UNAVAILABLE", "The webpage redirected too many times.");
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (signal.aborted) throw new AppError(504, "SOURCE_TIMEOUT", "The website took too long to respond. Try another URL or upload its text.");
    throw new AppError(422, "SOURCE_UNAVAILABLE", "The website could not be reached. Check the URL and try again.");
  }
}
