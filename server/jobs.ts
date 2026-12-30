import { randomUUID } from "node:crypto";
import { db, Problem, processFile } from "./core";
import { read } from "./storage";
import { extraction } from "../shared/schema";

const attempts = 3;
export async function tick() {
  const lease = randomUUID();
  const job = await db.$transaction(async (tx) => {
    const pending = await tx.job.findFirst({
      where: { available: { lte: new Date() } },
      orderBy: { available: "asc" },
      include: { document: true },
    });
    if (!pending) return;
    // Compare-and-set also fences off a delayed worker after its lease expires.
    const won = await tx.job.updateMany({
      where: {
        id: pending.id,
        lease: pending.lease,
        available: pending.available,
      },
      data: {
        lease,
        available: new Date(Date.now() + 130000),
        attempts: { increment: 1 },
        message: "",
      },
    });
    if (!won.count) return;
    await tx.document.update({
      where: { id: pending.documentId },
      data: { state: "PROCESSING" },
    });
    return pending;
  });
  if (!job) return false;
  const d = job.document;
  try {
    if (job.attempts >= attempts)
      throw new Problem(
        422,
        "Processing was interrupted repeatedly. Retry manually.",
      );
    const result = extraction.parse(
      await processFile("extract", await read(d.id), d.ext, 1, d.config),
    );
    if (!result.texts.some((t) => t.trim()))
      throw new Problem(
        422,
        result.warnings.join(" ") || "No readable text. Try a clearer image.",
      );
    await db.job.update({
      where: { id: job.id, lease },
      data: {
        lease: null,
        available: null,
        document: {
          update: {
            state: "REVIEW",
            kind: result.kind,
            method: [...new Set(result.methods)].join(" + "),
            extraction: result,
            draft: { values: result.values, items: result.items },
          },
        },
      },
    });
  } catch (e) {
    const retry =
      job.attempts + 1 < attempts &&
      (!(e instanceof Problem) || e.status >= 500);
    const message =
      e instanceof Problem
        ? e.message
        : "Could not read the stored original or processor output.";
    await db.job.update({
      where: { id: job.id, lease },
      data: {
        message,
        available: retry
          ? new Date(Date.now() + 3000 * (job.attempts + 1))
          : null,
        lease: null,
        document: { update: { state: retry ? "QUEUED" : "FAILED" } },
      },
    });
  }
  return true;
}
export function workers() {
  async function work() {
    let busy = false;
    try {
      busy = !!(await tick());
    } catch {
      console.error("Job interrupted. Checking leases again.");
    }
    setTimeout(
      work,
      busy ? 10 : process.env.NODE_ENV === "production" ? 5000 : 850,
    );
  }
  for (
    let i = 0;
    i < Math.min(3, Math.max(1, Number(process.env.WORKERS) || 2));
    i++
  )
    void work();
}
