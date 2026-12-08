import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8").catch(() => "");
if (!html.includes('id="cross-posts"') || !html.includes('fetch("/api/progress"')) {
  console.error("Import your original Code.gs before deploying.");
  process.exit(1);
}
const command = process.platform === "win32" ? "npx.cmd" : "npx";
const result = spawnSync(command, ["wrangler", "deploy", ...process.argv.slice(2)], { stdio: "inherit" });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
