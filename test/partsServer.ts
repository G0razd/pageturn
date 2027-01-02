import { vi } from "vitest";
import { pdfFile } from "./pdfFile.ts";

const PADDING = 90_000;

export async function largePdf(firstPage = "The lantern burned."): Promise<Uint8Array<ArrayBuffer>> {
  const source = new TextDecoder("latin1").decode(
    await pdfFile([[firstPage], ["The river froze."], ["The house slept."]], [["Winter", 3]]).arrayBuffer(),
  );
  const body = source
    .slice(0, source.indexOf("trailer"))
    .replace(
      /endobj\n(1[24]) 0 obj/g,
      (_, id: string) =>
        `endobj\n${Number(id) + 50} 0 obj<</Length ${PADDING}>>stream\n${" ".repeat(PADDING)}\nendstream endobj\n${id} 0 obj`,
    );
  const rows = Array.from(body.matchAll(/^(\d+) 0 obj/gm), ({ 1: id, index }) => {
    return `${id} 1\n${String(index).padStart(10, "0")} 00000 n \n`;
  });
  const text = `${body}xref\n0 1\n0000000000 65535 f \n${rows.join("")}trailer<</Size 2000/Root 1 0 R>>\nstartxref\n${body.length}\n%%EOF`;
  return Uint8Array.from(text, (char) => char.charCodeAt(0));
}

interface ServerOptions {
  headers?: Record<string, string>;
  part?(body: Uint8Array<ArrayBuffer>, headers: Record<string, string>): Response | Promise<Response>;
}

export function servePdf(bytes: Uint8Array<ArrayBuffer>, { headers, part }: ServerOptions = {}) {
  const ranges: string[] = [];
  let main!: ReadableStreamDefaultController<Uint8Array>;
  const sendPart = part ?? ((body, partHeaders) => new Response(body, { status: 206, headers: partHeaders }));
  const first = 40_000;
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
    const range = new Headers(init?.headers).get("range");
    if (range === null) {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          main = controller;
          controller.enqueue(bytes.slice(0, first));
        },
      });
      const sent = { "content-type": "application/pdf", "accept-ranges": "bytes", etag: '"1"' };
      return new Response(stream, {
        headers: { ...sent, "content-length": String(bytes.length), ...headers },
      });
    }
    ranges.push(range);
    const [begin, end] = range.slice("bytes=".length).split("-").map(Number) as [number, number];
    return sendPart(bytes.slice(begin, end + 1), {
      etag: '"1"',
      "content-range": `bytes ${begin}-${end}/${bytes.length}`,
    });
  });
  return {
    ranges,
    sendRest() {
      main.enqueue(bytes.slice(first));
      main.close();
    },
    cutConnection: () => main.error(new TypeError("network error")),
  };
}
