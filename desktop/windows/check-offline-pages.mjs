import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { access, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { promisify } from "node:util";

// Developer check. The packaged player does not require Node or a debugging port.
const run = promisify(execFile);
const browser = process.env.CHROME_PATH || join(process.env.ProgramFiles, "Google/Chrome/Application/chrome.exe");
await access(browser);
const temporary = resolve(tmpdir());
const profile = await mkdtemp(join(temporary, "DebateVision-offline-"));
const origin = "http://127.0.0.1:46357";
const modes = ["item-survival", "where-am-i", "importance-duel", "metaphor-compass",
  "sales-command", "reality-summon", "debate-board", "card-dictionary"];

for (const mode of modes) {
  const { stdout, stderr } = await run(browser, [
    "--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--disable-background-networking", "--disable-sync", "--disable-background-mode",
    "--disable-features=msEdgeFirstRunExperience", "--proxy-server=127.0.0.1:1",
    "--proxy-bypass-list=127.0.0.1", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
    `--user-data-dir=${profile}`, "--virtual-time-budget=3500", "--dump-dom",
    `${origin}/website/play/${mode}/`,
  ], { windowsHide: true, timeout: 25000, maxBuffer: 8 * 1024 * 1024 });
  const page = stdout.match(/<title>(.*?)<\/title>/is)?.[1] || stderr.trim().slice(-200);
  assert.ok(stdout.includes(`data-active-mode="${mode}"`), `Game did not initialize: ${mode} (${page})`);
  console.log(`Initialized using packaged localhost resources: ${mode}`);
}
assert.equal(dirname(profile), temporary);
assert.ok(basename(profile).startsWith("DebateVision-offline-"));
await rm(profile, { recursive: true, maxRetries: 5, retryDelay: 250 });
