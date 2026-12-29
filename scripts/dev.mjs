import "dotenv/config";
import "./ocr.mjs";
import { randomBytes } from "node:crypto";
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { setTimeout as pause } from "node:timers/promises";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
const env = process.env;
const url = "http://127.0.0.1:5173/";
const running = await fetch(url + "api/session", {
  signal: AbortSignal.timeout(3000),
  redirect: "error",
})
  .then((r) => (r.ok ? r.json() : null))
  .catch(() => null);
if (typeof running?.signed === "boolean") {
  console.log("DocSift is already running. Open " + url);
} else {
  await start();
}
async function start() {
  const { default: EmbeddedPostgres } = await import("embedded-postgres");
  const secret = () => randomBytes(32).toString("hex");
  env.PROCESSOR_TOKEN ||= secret();
  const home = (env.DOCSIFT_HOME = resolve(
    env.DOCSIFT_HOME || join(env.LOCALAPPDATA || homedir(), "DocSift"),
  ));
  mkdirSync(home, { recursive: true, mode: 0o700 });
  let pg,
    stopping = false,
    windowsCluster;
  const children = new Set();
  async function stop(code) {
    if (stopping) return;
    stopping = true;
    for (const child of children) child.kill();
    if (windowsCluster) windowsCluster("stop");
    else await pg?.stop();
    process.exit(code);
  }
  for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => stop(0));
  function launch(program, args, once = false) {
    const child = spawn(program, args, { stdio: "inherit", windowsHide: true });
    children.add(child);
    return new Promise((ok, fail) => {
      child.on("error", fail);
      child.on("exit", (code) => {
        children.delete(child);
        if (!once) void stop(code ?? 1);
        else if (code === 0) ok();
        else fail(new Error(program + " failed (" + code + ")"));
      });
    });
  }
  try {
    if (!env.DATABASE_URL) {
      const pass = join(home, "pg.secret");
      if (!existsSync(pass))
        writeFileSync(pass, secret(), { flag: "wx", mode: 0o600 });
      const password = readFileSync(pass, "utf8");
      const databaseDir = join(home, "postgres");
      pg = new EmbeddedPostgres({
        databaseDir,
        user: "docsift",
        password,
        port: 55439,
        persistent: true,
        authMethod: "scram-sha-256",
        initdbFlags: ["--encoding=UTF8", "--locale=C"],
        postgresFlags: ["-h", "127.0.0.1"],
      });
      if (!existsSync(join(databaseDir, "PG_VERSION"))) await pg.initialise();
      if (process.platform === "win32") {
        // pg_ctl requests a checkpoint and a clean shutdown on Windows.
        const { pg_ctl } = await import("@embedded-postgres/windows-x64");
        const control = (command) =>
          execFileSync(
            pg_ctl,
            [
              "-D",
              databaseDir,
              "-w",
              ...(command === "start"
                ? [
                    "-o",
                    "-h 127.0.0.1 -p 55439",
                    "-l",
                    join(home, "postgres.log"),
                  ]
                : ["-m", "fast"]),
              command,
            ],
            { windowsHide: true, stdio: "inherit" },
          );
        const status = spawnSync(pg_ctl, ["-D", databaseDir, "status"], {
          windowsHide: true,
          stdio: "ignore",
        });
        if (status.status === 0) {
          console.log("Reusing the running DocSift database.");
        } else if (status.status === 3) {
          control("start");
          windowsCluster = control;
        } else {
          throw (
            status.error || Error("Unable to check the local database status.")
          );
        }
      } else await pg.start();
      env.DATABASE_URL =
        "postgresql://docsift:" + password + "@127.0.0.1:55439/postgres";
    }
    await launch(
      process.execPath,
      ["node_modules/prisma/build/index.js", "migrate", "deploy"],
      true,
    );
    void launch(
      process.platform === "win32"
        ? ".venv/Scripts/python.exe"
        : ".venv/bin/python",
      [
        "-m",
        "uvicorn",
        "processor.api:app",
        "--host",
        "127.0.0.1",
        "--port",
        "8211",
      ],
    );
    void launch(process.execPath, ["--import", "tsx", "server/index.ts"]);
    for (let i = 0; i < 80; i++) {
      const ready = await fetch("http://127.0.0.1:8211/health", {
        headers: { authorization: env.PROCESSOR_TOKEN },
      }).catch(() => null);
      if (
        ready?.ok &&
        (await fetch("http://127.0.0.1:4100/api/session").catch(() => null))
      )
        break;
      if (i === 79) throw Error("Local services failed to start");
      await pause(250);
    }
    await launch(process.execPath, ["node_modules/vite/bin/vite.js", "client"]);
  } catch (e) {
    console.error(e);
    await stop(1);
  }
}
