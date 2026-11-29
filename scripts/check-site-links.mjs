import { readFile, readdir, stat } from "node:fs/promises";
import { resolve, relative, sep } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const root = resolve(import.meta.dirname, "..");
const rootUrl = pathToFileURL(root + sep);
const problems = [];
const references = new Set();
async function files(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => entry.isDirectory()
    ? files(resolve(directory, entry.name)) : resolve(directory, entry.name)));
  return nested.flat();
}
const pages = [resolve(root, "index.html"), ...(await files(resolve(root, "website"))).filter((file) => file.endsWith(".html"))];
function add(value, base, source) {
  if (!value || value.startsWith("#") || /^(?:https?:|mailto:|tel:|data:|javascript:)/i.test(value)) return;
  const url = new URL(value.replaceAll("&amp;", "&"), base);
  if (url.protocol !== "file:") return;
  url.search = "";
  url.hash = "";
  const file = fileURLToPath(url);
  if (!file.startsWith(root + sep)) problems.push(`${source}: outside site ${value}`);
  else references.add(file);
}
for (const page of pages) {
  const html = (await readFile(page, "utf8")).replace(/<!--[\s\S]*?-->/g, "");
  const base = new URL(html.match(/<base\b[^>]*href="([^"]+)"/i)?.[1] || "", pathToFileURL(page));
  for (const match of html.replace(/<base\b[^>]*>/gi, "").matchAll(/\b(?:src|href)="([^"]+)"/g)) add(match[1], base, relative(root, page));
  for (const match of html.matchAll(/\bsrcset="([^"]+)"/g)) {
    for (const candidate of match[1].split(",")) add(candidate.trim().split(/\s+/)[0], base, relative(root, page));
  }
}
for (const css of (await files(resolve(root, "website/styles"))).filter((file) => file.endsWith(".css"))) {
  const text = await readFile(css, "utf8");
  for (const match of text.matchAll(/url\(\s*["']?([^\s"')]+)["']?\s*\)/g)) add(match[1], pathToFileURL(css), relative(root, css));
}
for (const file of references) {
  try {
    const info = await stat(file);
    if (info.isDirectory()) await stat(resolve(file, "index.html"));
  } catch { problems.push(`Missing: ${relative(root, file)}`); }
}
if (problems.length) { console.error(problems.join("\n")); process.exitCode = 1; }
else console.log(`Site links passed: ${pages.length} HTML pages, ${references.size} local resources, and CSS image references.`);
