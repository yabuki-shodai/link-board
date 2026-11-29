import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
let result = spawnSync("pnpm", ["exec", "tsc", "--project", "tsconfig.test.json"], { stdio: "inherit" });
try {
  if (result.status === 0) result = spawnSync(process.execPath, ["--test", ".test-build/tests/data.test.js"], { stdio: "inherit" });
} finally { rmSync(".test-build", { recursive: true, force: true }); }
process.exitCode = result.status ?? 1;
