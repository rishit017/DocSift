import { z } from "zod";
export const kinds = [
  "Invoice",
  "Receipt",
  "Contract",
  "Report",
  "Form",
  "Unknown",
] as const;
export const states = {
  QUEUED: "Queued",
  PROCESSING: "Processing",
  REVIEW: "Needs review",
  REVIEWED: "Reviewed",
  FAILED: "Failed",
};
export const prefs = z.object({
  limit: z.number().int().min(1).max(10).default(10),
  ocr: z.boolean().default(true),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .default("USD"),
});
export const template = z.object({
  type: z.enum(["Form", "Report"]),
  name: z.string().trim().min(1).max(70),
  labels: z
    .array(
      z
        .string()
        .trim()
        .regex(/^[A-Za-z][\w ()#./-]{0,54}$/),
    )
    .min(1)
    .max(25)
    .refine((v) => new Set(v.map((x) => x.toLowerCase())).size === v.length),
});
const fraction = z.number().min(0).max(1);
const box = z.tuple([fraction, fraction, fraction, fraction]);
const source = z.object({
  bbox: box.optional(),
  labelBox: box.optional(),
  line: z.string(),
  page: z.number().int().positive(),
});
export const item = source.extend({
  description: z.string().max(500),
  qty: z.string(),
  price: z.string(),
  amount: z.string(),
});
export const fields = z.object({
  values: z.record(z.string(), z.string().max(500)),
  items: z.array(item).max(50),
});
export const extraction = fields.extend({
  kind: z.enum(kinds),
  reason: z.string(),
  flags: z.record(z.string(), z.string()),
  evidence: z.record(z.string(), z.array(source)),
  texts: z.array(z.string()),
  methods: z.array(z.string()),
  warnings: z.array(z.string()),
});
export type Draft = z.infer<typeof fields>;
export type Template = z.infer<typeof template> & { id: string };
export type Profile = {
  name: string;
  email: string;
  settings: z.infer<typeof prefs>;
};
export type Doc = {
  id: string;
  name: string;
  size: number;
  pages: number;
  created: string;
  updated: string;
  kind: string;
  method: string;
  state: keyof typeof states;
  tags: string[];
  notes: string;
  exported: boolean;
  job: { message: string; attempts: number };
  draft: Draft | null;
};
export type Detail = Doc & { extraction: z.infer<typeof extraction> | null };
export const financial = (kind: string) =>
  kind === "Invoice" || kind === "Receipt";
const money = /^-?\d{1,12}(?:\.\d{1,2})?$/;
const cents = (s: string) =>
  BigInt(s.split(".")[0]) * 100n +
  BigInt((s.split(".")[1] || "").padEnd(2, "0")) *
    (s.startsWith("-") ? -1n : 1n);
export function issues(kind: string, { values: v, items }: Draft) {
  const errors: Record<string, string> = {};
  for (const [key, s] of Object.entries(v)) {
    if (!s.trim()) errors[key] = "Missing";
    else if (
      (financial(kind) || kind === "Contract") &&
      /date$/i.test(key) &&
      (!/^\d{4}-\d\d-\d\d$/.test(s) ||
        isNaN(Date.parse(s)) ||
        new Date(s).toISOString().slice(0, 10) !== s)
    )
      errors[key] = "Use a valid YYYY-MM-DD date";
    else if (financial(kind)) {
      if (key === "Currency" && !/^[A-Z]{3}$/.test(s))
        errors[key] = "Use a three-letter currency code";
      if (["Subtotal", "Tax", "Total"].includes(key) && !money.test(s))
        errors[key] = "Use a plain amount with up to two decimals";
    }
  }
  if (financial(kind)) {
    if (
      [v.Subtotal, v.Tax, v.Total].every((s) => money.test(s)) &&
      cents(v.Subtotal) + cents(v.Tax) !== cents(v.Total)
    )
      errors.Total = "Subtotal plus tax differs from total";
    if (
      items.length &&
      (items.some(
        (r) =>
          !r.description.trim() ||
          !/^[1-9]\d{0,5}$/.test(r.qty) ||
          !money.test(r.price) ||
          !money.test(r.amount) ||
          BigInt(r.qty) * cents(r.price) !== cents(r.amount),
      ) ||
        !money.test(v.Subtotal) ||
        items.reduce((n, r) => n + cents(r.amount), 0n) !== cents(v.Subtotal))
    )
      errors.items = "Check quantities, row amounts and subtotal";
  }
  return errors;
}
