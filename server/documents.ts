import express, { Router, type Request } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db, digest, id, Problem, processFile } from "./core";
import {
  prefs,
  fields,
  template,
  extraction,
  issues,
  financial,
} from "../shared/schema";
import { store, read, erase, mode } from "./storage";
import { rateLimit } from "express-rate-limit";

const routes = Router();
const where = (req: Request) => ({
  userId: req.account.id,
  id: id(req.params.id),
});
const job = { select: { message: true, attempts: true } };
const omit = { hash: true, userId: true, config: true } as const;
const filename = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .regex(/^[^\\/\x00-\x1f]+$/);
routes.get("/status", async (req, res) => {
  const usage = await db.document.aggregate({
    where: { userId: req.account.id },
    _sum: { size: true },
  });
  const status = await processFile("health").catch(() => null);
  res.json({
    mode,
    bytes: usage._sum.size || 0,
    online: !!status,
    ocr: !!status?.ocr,
  });
});
routes.get("/templates", async (req, res) => {
  res.json(
    await db.template.findMany({
      where: { userId: req.account.id },
      omit: { userId: true },
    }),
  );
});
routes.post("/templates", async (req, res) => {
  res.status(201).json(
    await db.template.create({
      data: { ...template.parse(req.body), userId: req.account.id },
      omit: { userId: true },
    }),
  );
});
routes.delete("/templates/:id", async (req, res) => {
  await db.template.delete({ where: where(req) });
  res.json({});
});
routes.get("/documents", async (req, res) => {
  res.json(
    await db.document.findMany({
      where: { userId: req.account.id },
      orderBy: { created: "desc" },
      omit: { ...omit, extraction: true },
      include: { job },
    }),
  );
});
routes.post(
  "/documents",
  rateLimit({ limit: 100, windowMs: 60000 }),
  express.raw({
    type: "application/octet-stream",
    limit: "10mb",
    inflate: false,
  }),
  async (req, res) => {
    const name = filename.parse(req.query.name);
    const ext = name.split(".").pop()!.toLowerCase();
    const userId = req.account.id;
    const settings = prefs.parse(req.account.settings);
    if (!name.includes(".") || !["png", "jpg", "jpeg", "pdf"].includes(ext))
      throw new Problem(415, "Choose a PDF, PNG or JPEG.");
    const data = req.body;
    if (
      !Buffer.isBuffer(data) ||
      !data.length ||
      data.length > settings.limit * 1024 ** 2
    )
      throw new Problem(
        413,
        "Use a non-empty file up to " + settings.limit + " MB.",
      );
    const hash = digest(data);
    const duplicate = async () =>
      db.document.findUnique({
        where: { userId_hash: { userId, hash } },
        select: { id: true },
      });
    const match = await duplicate();
    if (match) throw new Problem(409, "Already in your workspace.", match.id);
    const chosen = req.query.template
      ? await db.template.findUniqueOrThrow({
          where: { userId, id: id(req.query.template) },
          omit: { userId: true },
        })
      : null;
    const { pages } = z
      .object({ pages: z.number().int().min(1).max(12) })
      .parse(await processFile("inspect", data, ext));
    const key = randomUUID();
    await store(key, data);
    try {
      await db.$transaction(async (tx) => {
        if (process.env.NODE_ENV === "production") {
          await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${userId})::bigint)`;
          const used = await tx.document.aggregate({
            where: { userId },
            _count: true,
            _sum: { size: true },
          });
          if (
            used._count >= 20 ||
            (used._sum.size || 0) + data.length > 25 * 1024 * 1024
          )
            throw new Problem(
              429,
              "Demo limit: 20 documents or 25 MB. Delete an old document first.",
            );
        }
        await tx.document.create({
          data: {
            id: key,
            userId,
            name,
            hash,
            ext,
            pages,
            size: data.length,
            config: { ocr: settings.ocr, template: chosen },
            job: { create: {} },
          },
        });
      });
    } catch (e) {
      await erase(key);
      const other = await duplicate();
      if (other) throw new Problem(409, "Already in your workspace.", other.id);
      throw e;
    }
    res.status(201).json({ id: key });
  },
);
routes.get("/documents/:id", async (req, res) => {
  res.json(
    await db.document.findUniqueOrThrow({
      where: where(req),
      omit,
      include: { job },
    }),
  );
});
routes.get("/documents/:id/extraction", async (req, res) => {
  res.json(
    await db.document.findUniqueOrThrow({
      where: where(req),
      select: { extraction: true },
    }),
  );
});
routes.get("/documents/:id/job", async (req, res) => {
  res.json(
    await db.document.findUniqueOrThrow({
      where: where(req),
      select: { state: true, job },
    }),
  );
});
routes.get("/documents/:id/preview", async (req, res) => {
  const { id, ext, pages } = await db.document.findUniqueOrThrow({
    where: where(req),
    select: { id: true, ext: true, pages: true },
  });
  const page = z.coerce
    .number()
    .int()
    .min(1)
    .max(pages)
    .parse(req.query.page ?? 1);
  res.type("png").send(await processFile("preview", await read(id), ext, page));
});
routes.post("/documents/:id/retry", async (req, res) => {
  const d = await db.document.findUniqueOrThrow({
    where: { ...where(req), state: "FAILED" },
  });
  const config = {
    ...(d.config as object),
    ocr: prefs.parse(req.account.settings).ocr,
  };
  await db.document.update({
    where: { ...where(req), state: "FAILED" },
    data: {
      state: "QUEUED",
      config,
      job: {
        update: {
          available: new Date(),
          attempts: 0,
          message: "",
          lease: null,
        },
      },
    },
  });
  res.json({});
});
routes.put("/documents/:id/review", async (req, res) => {
  const input = z
    .object({
      draft: fields,
      name: filename,
      notes: z.string().max(5000),
      tags: z.array(z.string().trim().min(1).max(50)).max(25),
      reviewed: z.boolean(),
      updated: z.iso.datetime(),
    })
    .parse(req.body);
  const doc = await db.document.findUniqueOrThrow({ where: where(req) });
  if (
    !["REVIEW", "REVIEWED"].includes(doc.state) ||
    input.updated !== doc.updated.toISOString()
  )
    throw new Problem(409, "Document changed. Refresh before saving.");
  const original = extraction.parse(doc.extraction);
  const { draft, name, notes, tags, reviewed } = input;
  if (
    Object.keys(draft.values).sort().join("\n") !==
      Object.keys(original.values).sort().join("\n") ||
    original.items.length !== draft.items.length
  )
    throw new Problem(422, "Field set differs from the original.");
  draft.items.forEach((row, i) => {
    row.page = original.items[i].page;
    row.line = original.items[i].line;
    row.bbox = original.items[i].bbox;
    row.labelBox = original.items[i].labelBox;
  });
  for (const key in draft.values) draft.values[key] = draft.values[key].trim();
  if (reviewed && Object.keys(issues(doc.kind, draft)).length)
    throw new Problem(
      422,
      "Complete required fields and resolve validation errors.",
    );
  if (reviewed && financial(doc.kind)) {
    for (const key of ["Subtotal", "Tax", "Total"]) {
      const [whole, fraction = ""] = draft.values[key].split(".");
      draft.values[key] = whole + "." + fraction.padEnd(2, "0");
    }
  }
  res.json(
    await db.document.update({
      where: { ...where(req), updated: doc.updated },
      data: {
        name,
        notes,
        tags,
        draft,
        state: reviewed ? "REVIEWED" : "REVIEW",
      },
      omit,
      include: { job },
    }),
  );
});
routes.delete("/documents/:id", async (req, res) => {
  await db.$transaction(
    async (tx) => {
      await tx.document.delete({ where: where(req) });
      await erase(id(req.params.id));
    },
    { timeout: 20000 },
  );
  res.json({});
});
export default routes;
