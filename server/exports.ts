import { Router } from "express";
import Excel from "exceljs";
import { z } from "zod";
import { fields, kinds, financial } from "../shared/schema";
import { db, Problem } from "./core";

const exportsApi = Router();
exportsApi.get("/", async (req, res) => {
  res.json(
    await db.export.findMany({
      where: { userId: req.account.id },
      orderBy: { created: "desc" },
      take: 100,
      omit: { userId: true },
    }),
  );
});
const safe = (value: string) =>
  /^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
const quote = (v: string) => '"' + safe(v).replaceAll('"', '""') + '"';
exportsApi.post("/", async (req, res) => {
  const { format, ids, kind, columns } = z
    .object({
      format: z.enum(["csv", "xlsx", "json"]),
      ids: z.array(z.uuid()).min(1).max(2000).optional(),
      kind: z.enum(kinds).optional(),
      columns: z.array(z.string().max(55)).min(1).max(120).optional(),
    })
    .parse(req.body);
  const userId = req.account.id;
  const docs = await db.document.findMany({
    where: {
      userId,
      state: "REVIEWED",
      kind,
      id: ids ? { in: ids } : undefined,
    },
    orderBy: { created: "asc" },
    select: {
      id: true,
      updated: true,
      name: true,
      kind: true,
      draft: true,
      tags: true,
      notes: true,
    },
  });
  if (!docs.length || (ids && docs.length !== new Set(ids).size))
    throw new Problem(409, "Select reviewed documents of the chosen type.");
  const data = docs.map((d) => {
    const { values, items } = fields.parse(d.draft);
    return {
      file: d.name,
      type: d.kind,
      tags: d.tags,
      notes: d.notes,
      items: items.map(({ description, qty, price, amount }) => ({
        description,
        qty,
        price,
        amount,
      })),
      values,
    };
  });
  const all = [...new Set(data.flatMap((d) => Object.keys(d.values)))];
  const keys = columns || all;
  if (keys.some((k) => !all.includes(k)))
    throw new Problem(422, "Choose existing fields.");
  const name =
    "docsift-" + new Date().toISOString().replace(/[:.]/g, "-") + "." + format;
  let body;
  if (format === "json") {
    body = JSON.stringify(
      data.map((d) => ({
        ...d,
        values: Object.fromEntries(
          keys
            .filter((k) => Object.hasOwn(d.values, k))
            .map((k) => [k, d.values[k]]),
        ),
      })),
      null,
      2,
    );
  } else {
    const header = ["File", "Type", ...keys, "Tags", "Notes", "Line items"];
    const rows = data.map((d) => [
      d.file,
      d.type,
      ...keys.map((k) => (Object.hasOwn(d.values, k) ? d.values[k] : "")),
      d.tags.join(", "),
      d.notes,
      d.items.length ? JSON.stringify(d.items) : "",
    ]);
    if (format === "csv")
      body =
        "\ufeff" +
        [header, ...rows].map((r) => r.map(quote).join(",")).join("\r\n");
    else {
      const book = new Excel.Workbook();
      const sheet = book.addWorksheet("Reviewed", {
        views: [{ state: "frozen", ySplit: 1 }],
      });
      sheet.addRow(header.map(safe)).font = { bold: true };
      sheet.columns.forEach((c) => (c.width = 24));
      rows.forEach((row, n) =>
        sheet.addRow(
          row.map((s, i) =>
            financial(data[n].type) &&
            ["Subtotal", "Tax", "Total"].includes(keys[i - 2]) &&
            s
              ? Number(s)
              : safe(s),
          ),
        ),
      );
      body = Buffer.from(await book.xlsx.writeBuffer());
    }
  }
  await db.$transaction(async (tx) => {
    const result = await tx.document.updateMany({
      where: {
        userId,
        state: "REVIEWED",
        OR: docs.map(({ id, updated }) => ({ id, updated })),
      },
      data: { exported: true },
    });
    if (result.count !== docs.length)
      throw new Problem(409, "Selection changed. Refresh and retry.");
    await tx.export.create({ data: { name, userId, count: docs.length } });
  });
  res.attachment(name).send(body);
});
export default exportsApi;
