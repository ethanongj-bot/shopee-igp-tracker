import { mkdir, readFile, writeFile } from "node:fs/promises";

const args = process.argv.slice(2);
if (args.length !== 1) {
  console.error("Usage: npm run import -- /path/to/Code.gs");
  process.exit(1);
}

const source = await readFile(args[0], "utf8");
const literal = source.match(/(?:^|\n)const CREATOR_PAGE = `([\s\S]*)`;\s*$/);
if (!literal) throw new Error("Expected the original Code.gs ending in the CREATOR_PAGE HTML template.");
let html = literal[1].replace(/\\([`$\\])/g, "$1");

function replace(pattern, content, description) {
  if (!pattern.test(html)) throw new Error(`Could not locate ${description} in this version of Code.gs.`);
  html = html.replace(pattern, typeof content === "function" ? content : () => content);
}

replace(/<form id="lookup-form">/, '<form id="lookup-form" method="post" action="/api/progress">', "the lookup form");
html = html.replace(/<span class="chip bonus-chip">Up to S\$600 per cycle<\/span>\s*/g, "");
html = html.replaceAll("Submit bonus form", "Submit Cross-posting Form");

replace(/    form\.addEventListener\("submit", \(event\) => \{[\s\S]*?\.lookupProgress\(id, address\);\s*\}\);/, `    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (submitButton.disabled) return;
      clearError();
      const id = affiliateId.value.trim();
      const address = email.value.trim().toLowerCase();
      submitButton.disabled = true;
      form.setAttribute("aria-busy", "true");

      try {
        const response = await fetch("/api/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ affiliateId: id, email: address })
        });
        if (response.status === 429) {
          finishLookup();
          showError("Too many attempts. Please wait a minute and try again.");
          return;
        }
        if (!response.ok) throw new Error("Lookup unavailable.");
        const result = await response.json();
        finishLookup();
        if (result.status === "ok") {
          showProgress(id, result.progress, result.lastUpdated);
        } else {
          showError("We couldn't find a match. Check your Affiliate ID, programme email.");
        }
      } catch {
        lookupFailed();
      }
    });`, "the Apps Script lookup handler");

if (html.includes("google.script.run") || !html.includes("Submit Cross-posting Form") || !html.includes('id="cross-posts"')) {
  throw new Error("The imported page is missing an expected portal feature.");
}
const output = new URL("../public/index.html", import.meta.url);
await mkdir(new URL("../public/", import.meta.url), { recursive: true });
await writeFile(output, html);
console.log("Converted Code.gs to public/index.html.");
