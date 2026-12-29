import "dotenv/config";
import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { Problem, origin } from "./core";
import auth from "./auth";
import documents from "./documents";
import exportsApi from "./exports";
import { workers } from "./jobs";
const app = express();
app.use(helmet(), (req, res, next) => {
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
app.listen(4100, "127.0.0.1", workers);
