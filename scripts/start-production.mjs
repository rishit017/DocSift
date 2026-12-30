// Render starts this supervisor as a non-root user. No services bind publicly except Express.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { access } from "node:fs/promises";
const env = {
  ...process.env,
  NODE_ENV: "production",
  WORKERS: "1",
  PROCESSOR_TOKEN: randomBytes(32).toString("hex"),
};
env.APP_ORIGIN ||= env.RENDER_EXTERNAL_URL;
const required = [
  "APP_ORIGIN",
  "DATABASE_URL",
  "S3_BUCKET",
  "AWS_REGION",
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "DEMO_INVITE_CODE",
];
for (const key of required)
  if (!env[key]) throw Error("Missing configuration: " + key);
if (
  env.STORAGE !== "s3" ||
  (env.S3_ENDPOINT && new URL(env.S3_ENDPOINT).protocol !== "https:")
)
  throw Error("Configure private S3 storage with HTTPS.");
if (
  new URL(env.APP_ORIGIN).protocol !== "https:" ||
  new URL(env.APP_ORIGIN).origin !== env.APP_ORIGIN
)
  throw Error(
    "APP_ORIGIN must be the exact HTTPS origin, without a trailing slash.",
  );
if (env.DEMO_INVITE_CODE.length < 20)
  throw Error("Provide a random DEMO_INVITE_CODE of at least 20 characters.");
await access("client/dist/index.html");
const children = new Set();
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const p of children) p.kill("SIGTERM");
  if (!children.size) process.exit(code);
  const force = setTimeout(() => {
    for (const p of children) p.kill("SIGKILL");
    process.exit(code);
  }, 3500);
  const poll = setInterval(() => {
    if (!children.size) {
      clearTimeout(force);
      clearInterval(poll);
      process.exit(code);
    }
  }, 80);
}
function launch(cmd, args) {
  const p = spawn(cmd, args, { env, stdio: "inherit" });
  children.add(p);
  p.once("close", () => children.delete(p));
  return p;
}
function result(p) {
  return new Promise((resolve, reject) => {
    p.once("error", reject);
    p.once("exit", (code) => resolve(code));
  });
}
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => stop(0));
try {
  const migration = await result(
    launch(process.execPath, [
      "node_modules/prisma/build/index.js",
      "migrate",
      "deploy",
      "--schema",
      "server/prisma/schema.prisma",
    ]),
  );
  if (migration !== 0) throw Error("Migration failed.");
  const proc = launch(env.PYTHON || "python", [
    "-m",
    "uvicorn",
    "processor.api:app",
    "--host",
    "127.0.0.1",
    "--port",
    "8211",
    "--no-access-log",
  ]);
  result(proc).then(
    () => stop(1),
    () => stop(1),
  );
  let ready = false;
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch("http://127.0.0.1:8211/health", {
        headers: { authorization: env.PROCESSOR_TOKEN },
        signal: AbortSignal.timeout(1000),
      });
      if (res.ok && (await res.json()).ocr === true) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 350));
  }
  if (!ready)
    throw Error("Processor failed readiness; verify English OCR assets.");
  const code = await result(
    launch(process.execPath, ["--import", "tsx", "server/index.ts"]),
  );
  stop(code || 1);
} catch (err) {
  console.error(err.message);
  stop(1);
}
