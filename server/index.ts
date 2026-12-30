import "dotenv/config";
import express, { type ErrorRequestHandler } from "express";
import { resolve } from "node:path";
import helmet from "helmet";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { Problem, origin, db, processFile } from "./core";
import auth from "./auth";
import documents from "./documents";
import exportsApi from "./exports";
import { workers } from "./jobs";
const app = express();
const hosted = process.env.NODE_ENV === "production";
app.disable("x-powered-by");
app.use(helmet());
app.get("/healthz", async (_req, res) => {
  try {
    await Promise.all([db.$queryRaw`SELECT 1`, processFile("health")]);
    res.status(200).send("ready");
  } catch {
    res.status(503).send("unavailable");
  }
});
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (
    req.headers.host !== new URL(origin).host ||
    req.headers["sec-fetch-site"] === "cross-site" ||
    (req.method !== "GET" &&
      (req.headers.origin !== origin || req.headers["x-docsift"] !== "1"))
  )
    throw new Problem(403, "Use the configured workspace URL.");
  next();
});
app.use("/api", express.json({ limit: "160kb" }), auth, documents);
app.use("/api/exports", exportsApi);
if (hosted) {
  const dir = resolve("client/dist");
  app.use(express.static(dir, { index: false, dotfiles: "deny" }));
  app.get(/^(?!\/api(?:\/|$))[^.]*$/, (req, res, next) =>
    req.accepts("html")
      ? res
          .set("Cache-Control", "no-cache")
          .sendFile(resolve(dir, "index.html"))
      : next(),
  );
}
app.use((_req, res) => {
  res.status(404).json({ error: "Route not found." });
});
const errors: ErrorRequestHandler = (err, req, res, next) => {
  let issue = new Problem(
    500,
    "Could not complete the request. Check storage and database availability.",
  );
  if (err instanceof Problem) issue = err;
  else if (err instanceof ZodError)
    issue = new Problem(
      422,
      "Check " +
        (err.issues[0].path.join(" · ") || "input") +
        ". " +
        err.issues[0].message,
    );
  else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2025")
      issue = new Problem(404, "Record not found or changed.");
    if (err.code === "P2002")
      issue = new Problem(409, "Email or name already in use.");
  } else if (err.status === 413)
    issue = new Problem(413, "File or payload exceeds the size limit.");
  else if (err.status === 400) issue = new Problem(400, "Invalid request.");
  if (issue.status === 500) console.error(err.name, err.code);
  res
    .status(issue.status)
    .json({ error: issue.message, existing: issue.existing });
};
app.use(errors);
app.listen(
  hosted ? Number(process.env.PORT || 10000) : 4100,
  hosted ? "0.0.0.0" : "127.0.0.1",
  workers,
);
