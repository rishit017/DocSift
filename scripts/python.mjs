import { spawnSync } from "node:child_process";
const py =
  process.platform === "win32"
    ? ".venv/Scripts/python.exe"
    : ".venv/bin/python";
process.exit(
  spawnSync(py, process.argv.slice(2), { stdio: "inherit" }).status ?? 1,
);
