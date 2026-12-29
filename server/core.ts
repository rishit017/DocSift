import { PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";
import { z } from "zod";
export const db = new PrismaClient();
export const digest = (s: string | Buffer) =>
  createHash("sha256").update(s).digest("hex");
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
    public existing?: string,
  ) {
    super(message);
  }
}
export const id = (v: unknown) => z.uuid().parse(v);
export const origin = process.env.APP_ORIGIN || "http://127.0.0.1:5173";
export async function processFile(
  op: string,
  data?: Buffer,
  ext = "",
  page = 1,
  config: unknown = {},
) {
  const authorization = process.env.PROCESSOR_TOKEN;
  if (!authorization) throw new Problem(503, "Processor not configured.");
  const res = await fetch(
    "http://127.0.0.1:8211/" +
      op +
      "?" +
      new URLSearchParams({ ext, page: String(page) }),
    {
      method: data ? "POST" : "GET",
      headers: {
        authorization,
        "Content-Type": "application/octet-stream",
        "x-config": JSON.stringify(config).replace(
          /[^ -~]/g,
          (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"),
        ),
      },
      body: data ? new Uint8Array(data) : undefined,
      signal: AbortSignal.timeout(op === "extract" ? 90000 : 23000),
    },
  ).catch(() => {
    throw new Problem(
      503,
      "Processor unavailable. Start the local service and retry.",
    );
  });
  if (!res.ok) {
    const msg = (await res.json().catch(() => ({}))).detail;
    throw new Problem(
      res.status,
      typeof msg === "string" ? msg : "Could not process document.",
    );
  }
  return op === "preview" ? Buffer.from(await res.arrayBuffer()) : res.json();
}
