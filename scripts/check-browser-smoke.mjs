import { checkReplayStress } from "./check-replay-stress.mjs";
import { checkIslandTouch } from "./check-island-touch.mjs";
import { checkColdStart } from "./check-cold-start.mjs";
import { checkBrandPreview } from "./check-brand-preview.mjs";
import { checkSalesSetup } from "./check-sales-setup.mjs";
import { checkMissionPreload } from "./check-mission-preload.mjs";
import { checkCompassScene } from "./check-compass-scene.mjs";
import { checkTouchPlay } from "./check-touch-play.mjs";
import { checkDiscussionResume } from "./check-discussion-resume.mjs";
import { checkDictionaryDraw } from "./check-dictionary-draw.mjs";
import { checkBoardBackup } from "./check-board-backup-browser.mjs";
import { createServer } from "node:http";
import { checkClassroomStorage } from "./check-classroom-storage.mjs";
import { checkBoardClock } from "./check-board-clock.mjs";
import { checkDuelViewportChange, checkPlayJourney, checkSceneFailureRecovery, checkSceneLoadout } from "./check-play-journeys.mjs";
import { checkRoundResize } from "./check-round-resize.mjs";
import { checkStartupRecovery } from "./check-startup-recovery.mjs";
import { checkHomeReturns } from "./check-home-returns.mjs";
import { checkHistoryImport } from "./check-history-import-browser.mjs";
import { checkDuelResults } from "./check-duel-results.mjs";
import { checkSalesResults } from "./check-sales-results.mjs";
import { checkMetaphorResults } from "./check-metaphor-results.mjs";
import { checkExpeditionResults } from "./check-expedition-results.mjs";
import { checkSummonResults } from "./check-summon-results.mjs";
import { checkInferenceQuestions } from "./check-inference-questions.mjs";
import { checkSummonResume } from "./check-summon-resume.mjs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { access, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { tmpdir } from "node:os";

const root = resolve(import.meta.dirname, "..");
const port = 5189;
const siteOrigin = (process.env.DEBATEVISION_TEST_ORIGIN || `http://127.0.0.1:${port}`).replace(/\/$/, "");
const modes = ["item-survival", "reality-summon", "sales-command", "metaphor-compass", "importance-duel", "where-am-i", "debate-board", "card-dictionary"];
const drawModes = new Set(modes.slice(0, 5));
const sizes = process.argv.includes("--edges")
  ? [{ width: 320, height: 568 }, { width: 560, height: 780 }, { width: 561, height: 780 }, { width: 844, height: 390 }]
  : [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1280, height: 800 }];
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml" };

async function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    ...(process.platform === "win32" ? [
      process.env.PROGRAMFILES && join(process.env.PROGRAMFILES, "Google/Chrome/Application/chrome.exe"),
      process.env["PROGRAMFILES(X86)"] && join(process.env["PROGRAMFILES(X86)"], "Google/Chrome/Application/chrome.exe"),
      process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Google/Chrome/Application/chrome.exe"),
      process.env.PROGRAMFILES && join(process.env.PROGRAMFILES, "Chromium/Application/chrome.exe")
    ] : process.platform === "darwin" ? [
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium"
    ] : [
      "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"
    ])
  ].filter(Boolean);
  for (const candidate of candidates) {
    try { await access(candidate); return candidate; } catch {}
  }
  throw new Error(`找不到 Chrome 或 Chromium。請設定 CHROME_PATH，或安裝支援的瀏覽器。\n已檢查：${candidates.join(", ")}`);
}

function serve() {
  return createServer(async (request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, `http://127.0.0.1:${port}`).pathname);
    const target = normalize(join(root, pathname));
    if (!target.startsWith(root)) { response.writeHead(403).end(); return; }
    try {
      const info = await stat(target);
      const file = info.isDirectory() ? join(target, "index.html") : target;
      response.writeHead(200, { "content-type": `${mime[extname(file)] || "application/octet-stream"}; charset=utf-8` });
      let content = await readFile(file);
      if (extname(file) === ".html" && request.url.includes("smoke-legacy-renderer=1")) {
        content = content.toString().replace(/<script src="[^"]*standalone\/(?:expedition|metaphor|duel)-table\.js[^"]*"><\/script>/g, "");
      }
      response.end(content);
    } catch { response.writeHead(404).end("Not found"); }
  }).listen(port, "127.0.0.1");
}

async function connect(wsUrl) {
  const socket = new WebSocket(wsUrl);
  await new Promise((resolveOpen, reject) => { socket.onopen = resolveOpen; socket.onerror = reject; });
  let id = 0;
  const pending = new Map();
  const exceptions = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === "Runtime.exceptionThrown") {
      const error = message.params.exceptionDetails;
      exceptions.push(error.exception?.description || error.text);
    }
    if (!message.id) return;
    const handler = pending.get(message.id);
    if (!handler) return;
    pending.delete(message.id);
    message.error ? handler.reject(new Error(message.error.message)) : handler.resolve(message.result);
  };
  return {
    exceptions,
    call(method, params = {}) {
      const callId = ++id;
      socket.send(JSON.stringify({ id: callId, method, params }));
      return new Promise((resolveCall, reject) => pending.set(callId, { resolve: resolveCall, reject }));
    },
    close: () => socket.close()
  };
}

async function waitFor(test, timeout = 5000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try {
      if (await test()) return;
    } catch (error) {
      if (!/target navigated|context was destroyed|Cannot find context/i.test(error.message)) throw error;
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 80));
  }
  throw new Error("等待網站狀態逾時");
}

async function stopChrome(chrome) {
  if (chrome.exitCode !== null) return;
  chrome.kill();
  await Promise.race([
    once(chrome, "close"),
    new Promise((resolve) => setTimeout(resolve, 3000))
  ]);
}

async function run() {
  const chromePath = await findChrome();
  const profile = await mkdtemp(join(tmpdir(), "debatevision-smoke-"));
  const server = process.env.DEBATEVISION_TEST_ORIGIN ? null : serve();
  const chrome = spawn(chromePath, ["--headless=new", "--disable-gpu", "--no-first-run", `--user-data-dir=${profile}`, "--remote-debugging-port=9229", "about:blank"], { stdio: "ignore" });
  let cdp;
  try {
    await waitFor(async () => { try { return (await fetch("http://127.0.0.1:9229/json/version")).ok; } catch { return false; } });
    const page = await (await fetch("http://127.0.0.1:9229/json/new?about:blank", { method: "PUT" })).json();
    cdp = await connect(page.webSocketDebuggerUrl);
    await cdp.call("Page.enable"); await cdp.call("Runtime.enable");
    const evaluate = async (expression, userGesture = false) => {
      try {
        const reply = await cdp.call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture });
        if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text);
        return reply.result.value;
      } catch (error) {
        throw new Error(`${error.message} while evaluating ${expression.slice(0, 120).trim()}`);
      }
    };
    if (process.argv.includes("--replay-stress")) {
      await checkReplayStress({cdp,evaluate,waitFor,origin:siteOrigin});
      if(cdp.exceptions.length) throw new Error(cdp.exceptions.join("\n"));
      return;
    }
    const issues = [];
    if (process.argv.includes("--compass-scene")) {
      await checkCompassScene({cdp,evaluate,waitFor,origin:siteOrigin});
      if(cdp.exceptions.length) throw new Error(cdp.exceptions.join("\n"));
      return;
    }
    if (process.argv.includes("--mission-preload")) {
      await checkMissionPreload({cdp,evaluate,waitFor,origin:siteOrigin});
      if(cdp.exceptions.length) throw new Error(cdp.exceptions.join("\n"));
      return;
    }
    if (process.argv.includes("--sales-setup")) {
      await checkSalesSetup({cdp,evaluate,waitFor,origin:siteOrigin});
      if(cdp.exceptions.length) throw new Error(cdp.exceptions.join("\n"));
      return;
    }
    if (process.argv.includes("--brand-preview")) {
      await checkBrandPreview({cdp,evaluate,waitFor,origin:siteOrigin});
      if(cdp.exceptions.length) throw new Error(cdp.exceptions.join("\n"));
      return;
    }
    if (process.argv.includes("--cold-start")) {
      await checkColdStart({ cdp, evaluate, waitFor, origin: siteOrigin });
      if (cdp.exceptions.length) throw new Error(cdp.exceptions.join("\n"));
      return;
    }
    if (process.argv.includes("--island-touch")) {
      issues.push(...await checkIslandTouch({ cdp, evaluate, waitFor, origin: siteOrigin }));
      issues.push(...cdp.exceptions);
      if (issues.length) throw new Error(issues.join("\n"));
      return;
    }
    if (process.argv.includes("--touch-play")) {
      issues.push(...await checkTouchPlay({ cdp, evaluate, waitFor, origin: siteOrigin }));
      issues.push(...cdp.exceptions);
      if (issues.length) throw new Error(issues.join("\n"));
      return;
    }
    if (process.argv.includes("--discussion-resume")) {
      issues.push(...await checkDiscussionResume({ cdp, evaluate, waitFor, origin: siteOrigin }));
      issues.push(...cdp.exceptions);
      if (issues.length) throw new Error(issues.join("\n"));
      return;
    }
    if (process.argv.includes("--dictionary-draw")) {
      issues.push(...await checkDictionaryDraw({ cdp, evaluate, waitFor, origin: siteOrigin }));
      issues.push(...cdp.exceptions);
      if (issues.length) throw new Error(issues.join("\n"));
      return;
    }
    if (process.argv.includes("--board-backup")) {
      issues.push(...await checkBoardBackup({ cdp, evaluate, waitFor, origin: siteOrigin }));
      issues.push(...cdp.exceptions);
      if (issues.length) throw new Error(issues.join("\n"));
      return;
    }
    if (process.argv.includes("--expedition-results") || process.argv.includes("--session-results")) {
      issues.push(...await checkExpeditionResults({ cdp, evaluate, waitFor, origin: siteOrigin }));
      if (process.argv.includes("--expedition-results")) {
        issues.push(...cdp.exceptions);
        if (issues.length) throw new Error(issues.join("\n"));
        return;
      }
    }
    if (process.argv.includes("--metaphor-results") || process.argv.includes("--session-results")) {
      issues.push(...await checkMetaphorResults({ cdp, evaluate, waitFor, origin: siteOrigin }));
      if (process.argv.includes("--metaphor-results")) {
        issues.push(...cdp.exceptions);
        if (issues.length) throw new Error(issues.join("\n"));
        return;
      }
    }
    if (process.argv.includes("--sales-results") || process.argv.includes("--session-results")) {
      issues.push(...await checkSalesResults({ cdp, evaluate, waitFor, origin: siteOrigin }));
      if (process.argv.includes("--sales-results")) {
        issues.push(...cdp.exceptions);
        if (issues.length) throw new Error(issues.join("\n"));
        return;
      }
    }
    if (process.argv.includes("--summon-resume")) {
      issues.push(...await checkSummonResume({ connect, waitFor, origin: siteOrigin, debugOrigin: "http://127.0.0.1:9229" }));
      if (issues.length) throw new Error(issues.join("\n"));
      console.log("召喚續玩通過：冷啟動、跨尺寸、任務角色與牌池、完局方案、明確新開、損毀拒絕及儲存故障。");
      return;
    }
    if (process.argv.includes("--inference-questions")) {
      issues.push(...await checkInferenceQuestions({ cdp, evaluate, waitFor, origin: siteOrigin }));
      issues.push(...cdp.exceptions);
      if (issues.length) throw new Error(issues.join("\n"));
      return;
    }
    if (process.argv.includes("--session-results") || process.argv.includes("--summon-results") || process.argv.includes("--duel-results")) {
      if (!process.argv.includes("--summon-results")) issues.push(...await checkDuelResults({ cdp, evaluate, waitFor, origin: siteOrigin }));
      if (!process.argv.includes("--duel-results")) issues.push(...await checkSummonResults({ cdp, evaluate, waitFor, origin: siteOrigin }));
      issues.push(...cdp.exceptions);
      if (issues.length) throw new Error(issues.join("\n"));
      return;
    }
    if (process.argv.includes("--history-import")) {
      issues.push(...await checkHistoryImport({ cdp, evaluate, waitFor, origin: siteOrigin }));
      issues.push(...cdp.exceptions);
      if (issues.length) throw new Error(issues.join("\n"));
      return;
    }
    if (process.argv.includes("--startup-recovery")) {
      issues.push(...await checkStartupRecovery({ cdp, evaluate, waitFor, origin: siteOrigin }));
      issues.push(...cdp.exceptions);
      if (issues.length) throw new Error(issues.join("\n"));
      console.log("啟動復原通過：手機、桌機必要資源失敗、奇想島、延遲裝飾圖，重試後可抽牌，原紀錄保留。");
      return;
    }
    if (process.argv.includes("--classroom-storage")) {
      issues.push(...await checkClassroomStorage({ cdp, evaluate, waitFor, origin: siteOrigin }), ...cdp.exceptions);
      if (issues.length) throw new Error(issues.join("\n"));
      return;
    }
    if (process.argv.includes("--board-clock")) {
      await checkBoardClock({ cdp, evaluate, waitFor, origin: siteOrigin });
      if (cdp.exceptions.length) throw new Error(cdp.exceptions.join("\n"));
      return;
    }
    if (process.argv.includes("--home-returns")) {
      issues.push(...await checkHomeReturns({ cdp, evaluate, waitFor, origin: siteOrigin }));
      issues.push(...cdp.exceptions);
      if (issues.length) throw new Error(issues.join("\n"));
      console.log("返回選單通過：手機、桌機 × 八活動，回到八張活動卡且沒有舊黑板外漏。");
      return;
    }
    const checkSummonRoom = async (size) => {
      const mobile = size.width <= 560;
      if (mobile) {
        const point = await evaluate(`(() => {
          const book = document.querySelector(".summon-mission-book");
          book.scrollIntoView({ block: "center", behavior: "instant" });
          const rect = book.getBoundingClientRect();
          return { x: Math.round(rect.right - 25), y: Math.round(rect.top + 64) };
        })()`);
        await cdp.call("Emulation.setTouchEmulationEnabled", { enabled: true });
        await cdp.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
        await cdp.call("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: point.x - 100, y: point.y }] });
        await cdp.call("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: point.x - 250, y: point.y }] });
        await cdp.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await cdp.call("Emulation.setTouchEmulationEnabled", { enabled: false });
      } else await evaluate('document.querySelector(\'[data-summon-step="1"]\').click()');
      try { await waitFor(() => evaluate('!document.querySelector(".summon-position").textContent.startsWith("01") && document.querySelector(".summon-mission-book").getAttribute("aria-busy") === "false"')); }
      catch { return "mission book did not turn"; }
      const roundsProblem = await evaluate(`(async () => {
        const q = (selector) => document.querySelector(selector);
        const chosen = () => window.DEBATE_SUMMON_ROOM.mission?.name;
        const cards = () => [...document.querySelectorAll("#cardGrid .combo-results .battle-card")];
        const records = () => JSON.parse(localStorage.getItem("debatevision-draw-history") || "{}")["reality-summon"] || [];
        const until = async (test) => {
          for (let attempt = 0; attempt < 100; attempt++) {
            if (test()) return;
            await new Promise((resolve) => setTimeout(resolve, 60));
          }
          throw new Error("summon operation timed out");
        };
        const onPage = (page) => location.hash === "#" + page && document.body.dataset.summonPage === page;
        const navigate = (page) => q('.summon-journey [data-summon-page-link="' + page + '"]').click();
        const count = q(".summon-count select");
        const book = q(".summon-mission-book");
        const shown = () => [...book.querySelectorAll(".summon-spread [data-mission]")];
        if (shown().length !== 2 || chosen() !== shown()[0].dataset.mission) return "turning the book did not preselect the left mission";
        if (q(".summon-types").getBoundingClientRect().bottom > book.getBoundingClientRect().top) return "summon types are not above the book";
        if (q(".summon-missions").textContent.includes("你想接下哪個挑戰")) return "conversational task heading remains";
        if (document.querySelectorAll('.summon-journey [data-summon-page-link]').length !== 2) return "summon still requires three navigation screens";
        const mission = shown()[1].dataset.mission;
        count.value = "2";
        count.dispatchEvent(new Event("change", { bubbles: true }));
        for (const type of ["特職", "超能"]) q('[data-summon-type="' + type + '"]').click();
        q('[data-summon-type="異族"]').click();
        if (q('[data-summon-type="異族"]').getAttribute("aria-pressed") !== "true") return "summon allowed no selected type";
        const before = new Set(records().map((entry) => entry.id));
        const beforeId = records()[0]?.id;
        const accept = shown()[1].querySelector("[data-summon-accept]");
        accept.click();
        accept.click();
        await until(() => onPage("result") && cards().length === 2 && records()[0]?.id !== beforeId);
        if (records().filter((entry) => !before.has(entry.id)).length !== 1 || chosen() !== mission || cards().some((card) => card.dataset.rarity !== "異族")) return "one-click summon chose the wrong mission or type";
        if (!q("#tabletopSetup").hidden && q("#tabletopSetup").checkVisibility()) return "mission setup remained visible after the draw";
        const lock = '[data-generic-result-lock="card-0"]';
        const first = cards()[0].dataset.cardKey;
        q(lock).click();
        const previousId = records()[0].id;
        q("[data-summon-again]").click();
        q("[data-summon-again]").click();
        await until(() => onPage("result") && records()[0].id !== previousId);
        if (records().filter((entry) => !before.has(entry.id)).length !== 2 || chosen() !== mission || cards()[0].dataset.cardKey !== first || q(lock).getAttribute("aria-pressed") !== "true") return "direct resummon lost its task, lock or duplicate-click guard";
        navigate("mission");
        count.value = "3";
        count.dispatchEvent(new Event("change", { bubbles: true }));
        q("[data-summon-draw]").click();
        await until(() => onPage("result") && cards().length === 3);
        if (chosen() !== mission || cards()[0].dataset.cardKey !== first) return "editing cast size changed the mission or locked role";
        if (q("[data-summon-role], .summon-role-focus") || q("[data-summon-turn-next]").disabled) return "multiple roles still require a selection";
        q("[data-summon-turn-next]").click();
        if (q(".summon-turn-steps [aria-current]").textContent !== "追問") return "speaking flow did not advance";
        if (matchMedia("(max-width:560px)").matches) {
          const entries = history.length;
          q('[data-mobile-nav="history"]').click();
          if (document.activeElement !== q(".history-panel") || history.length !== entries) return "history shortcut changed the round";
        }
        const pinnedKey = q('[data-history-index="1"]').dataset.historyKey;
        q('[data-history-pin-index="1"]').click();
        await until(() => q('[data-pinned-history-index="0"]')?.dataset.historyKey === pinnedKey);
        q('[data-pinned-history-index="0"]').click();
        await until(() => onPage("result") && cards().length === 2);
        if (cards()[0].dataset.cardKey !== first || q(lock).getAttribute("aria-pressed") !== "true") return "pinned replay lost its role or lock";
        return "";
      })()`, true);
      if (roundsProblem) return roundsProblem;
      const { currentIndex, entries } = await cdp.call("Page.getNavigationHistory");
      for (const [offset, count] of [[-1, 3], [0, 2]]) {
        const target = entries[currentIndex + offset];
        if (!target?.url.endsWith("#result")) return "summon did not create a browser entry for each round";
        await cdp.call("Page.navigateToHistoryEntry", { entryId: target.id });
        await waitFor(() => evaluate(`location.hash === "#result" && document.querySelectorAll("#cardGrid .combo-results .battle-card").length === ${count}`));
        if (await evaluate('document.querySelector(".summon-turn-steps [aria-current]").textContent') !== (count === 3 ? "追問" : "提案")) return "browser navigation restored the wrong speaking phase";
      }
      return evaluate(`(async () => {
        const q = (selector) => document.querySelector(selector);
        const chosen = () => window.DEBATE_SUMMON_ROOM.mission?.name;
        const cards = () => [...document.querySelectorAll("#cardGrid .combo-results .battle-card")];
        const records = () => JSON.parse(localStorage.getItem("debatevision-draw-history") || "{}")["reality-summon"] || [];
        const until = async (test) => {
          for (let attempt = 0; attempt < 100; attempt++) {
            if (test()) return;
            await new Promise((resolve) => setTimeout(resolve, 60));
          }
          throw new Error("summon operation timed out");
        };
        const navigate = (page) => q('.summon-journey [data-summon-page-link="' + page + '"]').click();
        const book = q(".summon-mission-book");
        const count = q(".summon-count select");
        const previous = chosen();
        navigate("mission");
        const previousId = records()[0].id;
        const random = q("[data-summon-random]");
        random.click();
        if (!random.disabled) return "random draw remained enabled while busy";
        random.click();
        await until(() => location.hash === "#result" && records()[0].id !== previousId);
        if (chosen() === previous || book.querySelector(".summon-page-leaf")) return "random mission did not finish and summon directly";
        navigate("mission");
        for (const button of document.querySelectorAll("[data-summon-type]")) {
          const wanted = button.dataset.summonType === "超能";
          if (wanted && button.getAttribute("aria-pressed") !== "true") button.click();
        }
        for (const button of document.querySelectorAll("[data-summon-type]")) {
          if (button.dataset.summonType !== "超能" && button.getAttribute("aria-pressed") === "true") button.click();
        }
        let firstSix = true;
        for (const size of ["6", "2", "6"]) {
          count.value = size;
          count.dispatchEvent(new Event("change", { bubbles: true }));
          const id = records()[0].id;
          q("[data-summon-draw]").click();
          await until(() => location.hash === "#result" && records()[0].id !== id && cards().length === Number(size));
          if (cards().some((card) => card.dataset.rarity !== "超能")) return "six-card result ignored selected type";
          if (size === "6") {
            const lastLock = q('[data-generic-result-lock="card-5"]');
            if (firstSix) { lastLock.click(); firstSix = false; }
            else if (lastLock.getAttribute("aria-pressed") === "true") return "a removed sixth-slot lock returned";
          }
          navigate("mission");
        }
        navigate("result");
        for (const card of cards()) {
          const button = card.querySelector("[data-generic-result-lock]");
          if (button.getAttribute("aria-pressed") !== "true") button.click();
        }
        const id = records()[0].id;
        q("[data-summon-again]").click();
        await new Promise((resolve) => setTimeout(resolve, 100));
        if (records()[0].id !== id || !q(".summon-result-status").checkVisibility() || !q(".summon-result-status").textContent.includes("鎖定")) return "all-locked retry was not explained on the result page";
        for (const card of cards()) {
          const button = card.querySelector("[data-generic-result-lock]");
          if (button.getAttribute("aria-pressed") === "true") button.click();
        }
        return "";
      })()`);
    };

    const checkDebateTimer = async (size) => {
      const mobile = size.width <= 560;
      const opener = mobile ? ".mobile-bottom-nav [data-stopwatch-open]" : ".debate-stopwatch-launch";
      const point = await evaluate(`(async () => {
        const timer = document.querySelector("#debate-stopwatch");
        const open = document.querySelector('${opener}');
        if (!timer.hidden || !open.getBoundingClientRect().width) return null;
        open.click();
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const rect = timer.querySelector(".debate-stopwatch-handle").getBoundingClientRect();
        return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2), top: timer.getBoundingClientRect().top };
      })()`);
      if (!point?.y) return "timer did not open from its launcher";
      const { x, y, top } = point;
      if (mobile) {
        await cdp.call("Emulation.setTouchEmulationEnabled", { enabled: true });
        await cdp.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        await cdp.call("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - 160 }] });
        await cdp.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await cdp.call("Emulation.setTouchEmulationEnabled", { enabled: false });
      } else {
        const key = { key: "ArrowUp", code: "ArrowUp", windowsVirtualKeyCode: 38 };
        for (let step = 0; step < 3; step++) {
          await cdp.call("Input.dispatchKeyEvent", { ...key, type: "keyDown" });
          await cdp.call("Input.dispatchKeyEvent", { ...key, type: "keyUp" });
        }
      }
      return evaluate(`(async () => {
        const timer = document.querySelector("#debate-stopwatch");
        const rect = timer.getBoundingClientRect();
        if (rect.top >= ${top} - 40 || rect.top < 0 || rect.right > innerWidth) return "timer movement failed from " + ${top} + " to " + rect.top;
        const q = (selector) => timer.querySelector(selector);
        q('[data-stopwatch-mode="debate"]').click();
        q('[data-stopwatch-toggle="pro"]').click();
        q("[data-stopwatch-swap]").click();
        if (q('[data-stopwatch-toggle="pro"]').textContent !== "開始" || q('[data-stopwatch-toggle="con"]').textContent !== "暫停") return "timer swap did not switch active side";
        q("[data-stopwatch-collapse]").click();
        if (!timer.classList.contains("is-collapsed")) return "timer did not collapse";
        q("[data-stopwatch-hide]").click();
        if (!timer.hidden || document.activeElement !== document.querySelector('${opener}')) return "timer hide did not restore focus";
        await new Promise((resolve) => setTimeout(resolve, 160));
        document.querySelector('${opener}').click();
        if (timer.hidden || q('[data-stopwatch-summary="con"]').textContent === "00:00.0") return "timer stopped when hidden";
        q("[data-stopwatch-collapse]").click();
        q('[data-stopwatch-reset="con"]').click();
        return q('[data-stopwatch-display="con"]').textContent === "00:00.0" ? "" : "timer reset failed";
      })()`);
    };
    const featureCheck = async (size) => {
      const result = await evaluate(`(async () => {
        const problems = [];
        const click = (selector) => document.querySelector(selector)?.click();
        const text = (selector) => document.querySelector(selector)?.textContent?.trim() || "";
        const timer = document.querySelector("#timerToggle");
        if (!timer) problems.push("timer: missing");
        else {
          if (timer.closest(".floating-timer").classList.contains("is-collapsed")) click("#timerLauncher");
          click("#timerToggle");
          await new Promise((resolve) => setTimeout(resolve, 150));
          if (text("#timerStatus") !== "計時中") problems.push("timer: did-not-start");
          click("#timerToggle"); click("#timerReset");
          if (text("#timerDisplay") !== "00:00.0") problems.push("timer: did-not-reset");
          click("#timerCollapse");
        }
        const guide = document.querySelector(".tabletop-guide");
        if (innerWidth > 560) {
          const summary = guide.querySelector("summary");
          if (guide.open) summary.click();
          click('[data-mode="card-dictionary"]');
          if (guide.open) problems.push("guide: collapse did not persist");
          summary.click();
          if (!guide.open || !text("#tabletopSteps").includes("打開牌庫")) problems.push("guide: reopen did not show selected activity");

        }
        click('[data-mode="card-dictionary"]');
        if (document.body.dataset.activeMode !== "card-dictionary") return problems;
        click('[data-mode="item-survival"]'); click("#drawButton");
        await new Promise((resolve) => setTimeout(resolve, 550));
        const exportButton = document.querySelector("[data-history-export]");
        let exported = false;
        const originalClick = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function () { if (this.download?.endsWith("-history.json")) exported = true; };
        exportButton?.click();
        HTMLAnchorElement.prototype.click = originalClick;
        if (!exported) problems.push("history: export-not-triggered");
        return problems;
      })()`);
      for (const problem of result || []) issues.push(`${size.width}x${size.height} ${problem}`);
    };
    const roundCheck = async (size) => {
      const problems = await evaluate(`(async () => {
        const problems = [];
        const mobile = innerWidth <= 560;
        const q = (selector) => document.querySelector(selector);
        const click = (selector) => q(selector)?.click();
        const check = (ok, message) => { if (!ok) problems.push(message); };
        const pause = () => new Promise((resolve) => setTimeout(resolve, 560));
        const history = (id) => JSON.parse(localStorage.getItem("debatevision-draw-history") || "{}")[id] || [];
        const waitForRecord = async (id, previous, expectedKeys = []) => {
          for (let tries = 0; tries < 125; tries++) {
            const latest = history(id)[0];
            const recordedKeys = latest?.cards.map(card => window.DebateVisionMobileApi.cardKey(card)) || [];
            if (latest?.id && latest.id !== previous && expectedKeys.every(key => recordedKeys.includes(key))) return;
            await new Promise((resolve) => setTimeout(resolve, 40));
          }
          throw new Error(id + ": timed out waiting for this round's recorded cards");
        };
        const keys = (selector) => [...document.querySelectorAll(selector)].map((card) => card.dataset.cardKey);
        const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
        const select = (id) => {
          if (mobile) window.DebateVisionMobileApi.setMode(id);
          else click('[data-mode="' + id + '"]');
        };
        const draw = async (expectRecord = true) => {
          const scope = document.body.dataset.activeMode;
          const previous = history(scope)[0]?.id;
          const button = !mobile ? "#drawButton" : document.body.classList.contains("has-mobile-draw-result")
            ? "[data-mobile-partial-redraw]" : "[data-mobile-draw]";
          check(q(button)?.getBoundingClientRect().width > 0, "draw button not visible: " + document.body.dataset.activeMode);
          click(button);
          await pause();
          if (expectRecord) await waitForRecord(scope, previous, resultKeys());
        };
        const replay = (index = 0) => {
          if (mobile) click('[data-mobile-nav="history"]');
          const selector = '[data-history-index="' + index + '"]';
          check(q(selector)?.getBoundingClientRect().width > 0, "history entry not visible: " + document.body.dataset.activeMode);
          click(selector);
        };
        const resultKeys = () => keys("#cardGrid .battle-card");
        const has = (selector) => Boolean(q(selector));
        const expectRound = async ({id, variant, lock, result}) => {
          select(id);
          if (variant) click(variant);
          await draw();
          const original = resultKeys();
          const previous = history(id)[0];
          check(original.length && previous && has(result), id + ": first round");
          const lockKey = q(lock)?.closest(".battle-card")?.dataset.cardKey;
          const stage = q("#reel .reel-scene-copy strong")?.textContent;
          check(q(lock)?.getBoundingClientRect().width > 0, id + ": lock button not visible");
          click(lock);
          check(q(lock)?.getAttribute("aria-pressed") === "true", id + ": lock indicator");
          await draw();
          check(history(id)[0]?.id !== previous?.id, id + ": redraw did not save");
          check(lockKey ? resultKeys().includes(lockKey) : q("#reel .reel-scene-copy strong")?.textContent === stage, id + ": locked card changed");
          replay(1);
          check(has(result) && same(resultKeys(), original), id + ": replay layout or cards changed");
          check(history(id)[1]?.id === previous?.id, id + ": replay wrote history");
          click(lock);
          check(q(lock)?.getAttribute("aria-pressed") === "true", id + ": replay lock missing");
          await draw();
          check(lockKey ? resultKeys().includes(lockKey) : q("#reel .reel-scene-copy strong")?.textContent === stage, id + ": replay lock not used");
        };
        await expectRound({id:"item-survival", lock:'[data-mobile-result-lock]:not([data-mobile-result-lock="environment"])',result:".combo-board"});
        await expectRound({id:"reality-summon", lock:mobile ? '[data-generic-result-lock="stage"]' : "[data-reel-mission-lock]",result:".combo-board"});
        await expectRound({id:"sales-command", lock:'[data-generic-result-lock="challenge"]',result:mobile ? ".combo-board" : '.sales-result-board[data-sales-variant="supply"]'});
        await expectRound({id:"metaphor-compass", lock:'[data-generic-result-lock="suffix"]',result:".metaphor-sentence"});
        check(document.querySelectorAll(".metaphor-cards .mobile-result-lock:disabled").length === 2, "metaphor: fixed cards look editable");
        await expectRound({id:"importance-duel", lock:'[data-generic-result-lock="blue"]',result:".duel-board"});
        select("item-survival");
        click(mobile ? '[data-mobile-survival-variant="battle"]' : '[data-survival-variant="battle"]');
        await draw();
        const groupCards = () => [...document.querySelectorAll(".survival-group-card")].map((group) => [...group.querySelectorAll(".battle-card")].map((card) => card.dataset.cardKey));
        const teams = groupCards();
        const beforeReroll = history("item-survival")[0]?.id;
        const environment = q(".survival-battle-board .environment-card")?.dataset.cardKey;
        const environmentLock = mobile ? '[data-mobile-result-lock="environment"]' : "[data-reel-stage-lock]";
        click(environmentLock);
        const reroll = q('[data-mobile-reroll-group="1"]');
        check(reroll?.getBoundingClientRect().width > 0, "adventure: reroll button not visible");
        reroll?.click();
        const rerolled = groupCards();
        check(teams.length > 1 && !same(teams[0], rerolled[0]) && same(teams.slice(1), rerolled.slice(1)), "adventure: reroll changed wrong teams");
        check(q(".survival-battle-board .environment-card")?.dataset.cardKey === environment, "adventure: reroll changed environment");
        await waitForRecord("item-survival", beforeReroll, rerolled.flat());
        select("item-survival");
        replay(1);
        check(same(teams, groupCards()), "adventure: teams did not replay");
        click('[data-mobile-reroll-group="1"]');
        check(!same(teams[0], groupCards()[0]) && same(teams.slice(1), groupCards().slice(1)), "adventure: replay reroll did not work");
        select("where-am-i");
        const answer = q("#secretAnswerIndex");
        if (answer) { answer.value = "2"; answer.dispatchEvent(new Event("input", {bubbles:true})); }
        check(!has(".secret-board.is-revealed"), "secret: revealed before requested");
        const beforeSecret = history("where-am-i")[0]?.id;
        click("[data-reveal-secret]");
        await waitForRecord("where-am-i", beforeSecret);
        const revealed = q(".secret-banner h2")?.textContent;
        const secretId = history("where-am-i")[0]?.id;
        click("[data-restart-secret]");
        replay();
        check(revealed && revealed === q(".secret-banner h2")?.textContent, "secret: answer did not replay");
        check(secretId && secretId === history("where-am-i")[0]?.id, "secret: replay wrote a new record");
        select("card-dictionary");
        click('[data-dictionary-deck="items"]');
        click("[data-dictionary-card-key]");
        const beforeDictionary = history("card-dictionary")[0]?.id;
        click("#drawDictionaryCards");
        await waitForRecord("card-dictionary", beforeDictionary);
        const chosen = keys("#dictionaryResult .battle-card");
        const dictId = history("card-dictionary")[0]?.id;
        click("#clearDictionaryDecks");
        replay();
        check(chosen.length === 1 && same(chosen, keys("#dictionaryResult .battle-card")), "dictionary: saved selection did not replay");
        check(dictId && dictId === history("card-dictionary")[0]?.id && q("[data-dictionary-card-key]:checked"), "dictionary: replay did not restore selector");
        select("debate-board");
        const topic = q('[data-debate-field="topic"]');
        if (topic) {
          topic.value = "本校應設立每週一次的全校思辨活動";
          topic.dispatchEvent(new Event("input", {bubbles:true}));
        }
        check(q(".debate-topic-copy")?.textContent === topic?.value && q(".debate-topic-copy")?.children.length === 2, "blackboard: topic layout");
        if (!mobile) {
          select("sales-command");
          click('#fixedPools [data-sales-variant="story"]');
          click("[data-sales-no-concept]");
          await draw();
          const story = resultKeys();
          check(q('.sales-result-slot.is-challenge [data-free-story="true"] h3')?.textContent === "自由創作", "sales story: missing free story card");
          select("sales-command");
          replay();
          check(same(story, resultKeys()) && q("[data-sales-no-concept]")?.checked, "sales story: no-concept did not replay");
          click('#fixedPools [data-sales-variant="target"]');
          await draw();
          const target = resultKeys();
          select("sales-command");
          replay();
          check(same(target, resultKeys()) && has('.sales-result-board[data-sales-variant="target"]'), "sales target: did not replay");
          select("metaphor-compass");
          click('[data-metaphor-variant="abstract"]');
          await draw();
          const abstract = resultKeys();
          select("metaphor-compass");
          replay();
          check(abstract.length === 3 && same(abstract, resultKeys()) && has('[data-metaphor-variant="abstract"].is-active'), "metaphor: abstract did not replay");
          select("reality-summon");
          const before = history("importance-duel")[0]?.id;
          click("#drawButton");
          select("importance-duel");
          await pause();
          check(before === history("importance-duel")[0]?.id && !has("#cardGrid .battle-card"), "switch: old draw affected new mode");
          click('[data-importance-red="items"]');
          click('[data-importance-blue="items"]');
          await draw();
          click('[data-generic-result-lock="blue"]');
          const duel = resultKeys();
          const oldDuel = history("importance-duel")[0]?.id;
          window.DebateVisionMobileApi.selectedKeysForDeck("items").clear();
          await draw(false);
          check(has(".round-warning") && same(duel, resultKeys()), "empty pool: previous round was lost");
          check(history("importance-duel")[0]?.id === oldDuel && q('[data-generic-result-lock="blue"]')?.getAttribute("aria-pressed") === "true", "empty pool: history or lock changed");
          click("#quickResetActivePool");
          click("#quickResetActivePool");
          check(!has("#cardGrid .battle-card"), "reset: stale results stayed visible");
          await draw();
          check(q('[data-generic-result-lock="blue"]')?.getAttribute("aria-pressed") === "false", "reset: stale lock persisted");
          click('[data-history-pin-index="0"]');
          sessionStorage.setItem("smoke-pinned-duel", JSON.stringify(resultKeys()));
          click("#drawButton");
          q("#drawCount").dispatchEvent(new Event("input", {bubbles:true}));
          const latest = history("importance-duel")[0]?.id;
          await pause();
          check(history("importance-duel")[0]?.id === latest, "setting change: pending draw was not canceled");
        }
        return problems;
      })()`);
      if (!problems) issues.push(`${size.width}x${size.height} round check did not finish`);
      for (const problem of problems || []) issues.push(`${size.width}x${size.height} ${problem}`);
    };
    for (const size of sizes) {
      await cdp.call("Emulation.setDeviceMetricsOverride", { ...size, deviceScaleFactor: 1, mobile: size.width <= 560 });
      const base = `${siteOrigin}/website/`;
      await cdp.call("Page.navigate", { url: base });
      await waitFor(() => evaluate("document.readyState === 'complete' && Boolean(window.DEBATE_MODES)"));
      if (size.width <= 560) {
        await evaluate(`document.querySelector('[data-mobile-home-mode="reality-summon"]').click(); true`);
        await waitFor(() => evaluate('location.pathname === "/website/play/reality-summon/" && document.readyState === "complete"'));
        const tileOpened = await evaluate('document.body.dataset.activeMode === "reality-summon"');
        if (!tileOpened) issues.push(`${size.width}: mobile home tile did not open selected activity`);
        await evaluate(`document.querySelector('[data-mobile-nav="menu"]').click(); true`);
        const menuVisible = await evaluate('!document.querySelector("#activityMenu").hidden');
        if (!menuVisible) issues.push(`${size.width}: mobile activity menu did not open`);
        await evaluate(`document.querySelector('[data-menu-mode="debate-board"]').click(); true`);
        await waitFor(() => evaluate('location.pathname === "/website/play/debate-board/" && document.readyState === "complete"'));
        if (!await evaluate('document.body.dataset.activeMode === "debate-board"')) issues.push(`${size.width}: mobile menu did not switch activity`);
        await evaluate(`document.querySelector('[data-mobile-nav="home"]').click(); true`);
        await waitFor(() => evaluate('location.pathname === "/website/" && document.readyState === "complete"'));
        if (!await evaluate('document.body.classList.contains("has-mobile-home")')) issues.push(`${size.width}: mobile home navigation did not return to lobby`);
      }
      if (size.width > 560) {
        const route = async (selector, search) => {
          await evaluate(`document.querySelector('${selector}').click()`);
          await waitFor(() => evaluate(`location.search === '${search}' && document.readyState === 'complete' && Boolean(window.DEBATE_MODES)`));
        };
        const lobby = await evaluate(`(() => {
          const atlas = document.querySelector(".tabletop-atlas").getBoundingClientRect();
          const hero = document.querySelector("#scenePreview").getBoundingClientRect();
          const art = document.querySelector(".scene-preview-image").getBoundingClientRect();
          const ordered = innerWidth >= 740 ? atlas.right <= hero.left + 1 : atlas.bottom <= hero.top + 1;
          return ordered && document.querySelector(".desktop-game").offsetWidth === 0
            && getComputedStyle(document.querySelector(".scene-preview-image")).objectFit === "cover"
            && art.width >= hero.width && art.height >= hero.height
            && getComputedStyle(document.querySelector("#scenePreview")).overflow === "hidden";
        })()`);
        if (!lobby) issues.push(`${size.width}: lobby layout or visibility`);
        await evaluate("document.querySelector('[data-mode=card-dictionary]').click()");
        const startHref = await evaluate('document.querySelector("#tabletopStart").pathname');
        if (startHref !== "/website/play/card-dictionary/") issues.push(`${size.width}: lobby start should link to dictionary play route`);
        await cdp.call("Page.navigate", {url: base + "?mode=card-dictionary"});
        await waitFor(() => evaluate("location.search === '?mode=card-dictionary' && document.readyState === 'complete' && Boolean(window.DEBATE_MODES)"));
        const opened = await evaluate(`document.querySelector("#tabletopDictionary").offsetWidth > 0
          && document.querySelector(".tabletop.stage-panel").offsetWidth === 0`);
        if (!opened) issues.push(`${size.width}: dictionary route did not open`);
        await evaluate('document.querySelector(".brand-activity-menu summary").click()');
        const boardHref = await evaluate(`document.querySelector('#tabletopGameLinks a[href*="debate-board"]')?.pathname`);
        if (boardHref !== "/website/play/debate-board/") issues.push(`${size.width}: game menu should link to blackboard play route`);
        await cdp.call("Page.navigate", {url: base + "?mode=debate-board"});
        await waitFor(() => evaluate("location.search === '?mode=debate-board' && document.readyState === 'complete' && Boolean(window.DEBATE_MODES)"));
        if (!await evaluate('document.querySelector("#debateBoardPanel").offsetWidth > 0')) issues.push(`${size.width}: blackboard menu route`);
        await route(".brand-lockup", "");
        if (!await evaluate('document.querySelector("#modeGrid [data-mode]")?.checkVisibility()')) issues.push(`${size.width}: header home did not restore activity grid`);
        await cdp.call("Page.navigate", {url: base + "?mode=item-survival"});
        await waitFor(() => evaluate("location.search === '?mode=item-survival' && document.readyState === 'complete' && Boolean(window.DEBATE_MODES)"));
        const pool = await evaluate(`(async () => {
          const pool = document.querySelector(".library-band");
          const summary = pool.querySelector("summary");
          const closed = !pool.open;
          const deferred = !pool.querySelector("#tokenCloud input");
          const openedEvent = new Promise(resolve => pool.addEventListener("toggle", resolve, {once:true}));
          summary.click();
          await openedEvent;
          const body = pool.querySelector(".tabletop-pool-body");
          const tools = pool.querySelector("#libraryTools");
          const opened = pool.open && pool.querySelector("#tokenCloud").offsetHeight > 0
            && body.contains(tools)
            && tools.getBoundingClientRect().top - summary.getBoundingClientRect().bottom >= 12;
          summary.click();
          return deferred && closed && opened && !pool.open;
        })()`);
        if (!pool) issues.push(`${size.width}: pool toggle`);
      }
      for (const mode of modes) {
        if (size.width > 560) {
          await cdp.call("Page.navigate", {url: base + "?mode=" + mode});
          await waitFor(() => evaluate(`location.search === '?mode=${mode}' && document.readyState === 'complete' && Boolean(window.DEBATE_MODES)`));
          if (["reality-summon", "importance-duel"].includes(mode) && !await evaluate(`(() => {
            const button = document.querySelector("#drawButton");
            if (innerWidth >= 740 && innerHeight >= 600) return button.getBoundingClientRect().bottom <= innerHeight;
            button.scrollIntoView({ block: "center", behavior: "instant" });
            const rect = button.getBoundingClientRect();
            const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
            const reachable = rect.top >= 0 && rect.bottom <= innerHeight && Boolean(hit?.closest("#drawButton")) && !button.disabled;
            window.scrollTo({ top: 0, behavior: "instant" });
            return reachable;
          })()`)) {
            issues.push(`${size.width}x${size.height}: ${mode} draw button is not reachable in the viewport`);
          }
        }
        const result = await evaluate(`(async () => {
          const mobile = innerWidth <= 560;
          const trigger = document.querySelector(mobile ? '[data-mobile-home-mode="${mode}"]' : '[data-mode="${mode}"]');
          if (!trigger) return { missing: true };
          if (mobile) window.DebateVisionMobileApi.setMode("${mode}");
          if (${drawModes.has(mode)} && mobile) document.querySelector('[data-mobile-draw]')?.click();
          if (${drawModes.has(mode)} && !mobile) document.querySelector('#drawButton')?.click();
          if (${drawModes.has(mode)}) await new Promise((resolve) => setTimeout(resolve, 550));
          const steps = [...document.querySelectorAll("#tabletopSteps li")];
          const taskCopy = document.querySelector(".reel.has-scene-image .reel-scene-copy");
          const copyStyle = taskCopy && getComputedStyle(taskCopy);
          const stage = document.querySelector("#reel");
          const results = document.querySelector("#cardGrid");
          const drawnStage = !mobile && ["item-survival", "reality-summon"].includes(document.body.dataset.activeMode);
          const stageLayout = !drawnStage || (stage.offsetWidth > 0
            && stage.parentElement === results.parentElement
            && !stage.querySelector(".reel-scene-mark")
            && (innerWidth < 740 || stage.getBoundingClientRect().right < results.getBoundingClientRect().left));
          const taskReadable = mobile || document.body.dataset.activeMode !== "reality-summon" || !taskCopy ||
            taskCopy.clientWidth - parseFloat(copyStyle.paddingLeft) - parseFloat(copyStyle.paddingRight) >= 140;
          return {
            taskReadable,
            stageLayout,
            guideReady: mobile || (steps.length === 3 && steps.every((step) => !step.textContent.includes("desktop.guide."))),
            selectionReady: mobile || (trigger.getAttribute("aria-pressed") === "true"
              && document.querySelector("#tabletopGameLinks [aria-current=page]")?.pathname === "/website/play/${mode}/"
              && document.querySelector(".desktop-game").offsetWidth > 0),
            active: document.body.dataset.activeMode,
            overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
            desktopLeak: mobile && [...document.querySelectorAll('[data-ui-surface="desktop"]')].some((el) => el.getBoundingClientRect().width > 0),
            mobileLeak: !mobile && [...document.querySelectorAll('[data-ui-surface="mobile"]')].some((el) => el.getBoundingClientRect().width > 0),
            broken: [...document.images].filter((img) => img.complete && img.naturalWidth === 0).length,
            resultReady: !${drawModes.has(mode)} || (mobile ? Boolean(document.querySelector('#mobileResultActions')?.textContent.trim()) : Boolean(document.querySelector('#cardGrid .battle-card')))
          };
        })()`);
        for (const [key, bad] of [["missing", result.missing], ["guide", !result.guideReady], ["task text width", !result.taskReadable], ["stage and cards layout", !result.stageLayout], ["selection", !result.selectionReady], ["active", result.active !== mode], ["overflow", result.overflow], ["desktopLeak", result.desktopLeak], ["mobileLeak", result.mobileLeak], ["broken", result.broken > 0], ["resultReady", !result.resultReady]]) {
          if (bad) issues.push(`${size.width}x${size.height} ${mode}: ${key}`);
        }
        if (size.width <= 560) await evaluate("document.querySelector('[data-mobile-nav=\"home\"]')?.click()");
      }
      await featureCheck(size);
      if (size.width !== 768) await roundCheck(size);
      if (size.width === 1280) {
        await cdp.call("Page.reload");
        await waitFor(() => evaluate('document.readyState === "complete" && Boolean(document.querySelector("[data-mode]"))'));
        const pinned = await evaluate(`(() => {
          document.querySelector('[data-mode="importance-duel"]').click();
          document.querySelector('[data-pinned-history-index="0"]')?.click();
          const cards = [...document.querySelectorAll(".duel-board .battle-card")].map((card) => card.dataset.cardKey);
          return cards.length === 2 && JSON.stringify(cards) === sessionStorage.getItem("smoke-pinned-duel")
            && Boolean(document.querySelector('[data-pinned-history-index="0"].is-active'));
        })()`);
        if (!pinned) issues.push("1280x800 pinned replay after reload did not restore the round");
      }
      await cdp.call("Page.navigate", { url: `${siteOrigin}/website/?edit=1` });
      await waitFor(async () => evaluate("document.readyState === 'complete' && Boolean(window.DEBATE_MODES)") );
      const editor = await evaluate(`(() => {
        const panel = document.querySelector("#imageEditorPanel");
        if (!panel) return ["image-editor: missing"];
        document.querySelector("#editorPickMode")?.click();
        document.querySelector("#editX")?.dispatchEvent(new Event("input", { bubbles: true }));
        document.querySelector("#exportImageLayout")?.click();
        return [
          !document.querySelector("#editorSelected")?.textContent.includes("點活動") ? null : "image-editor: selection-failed",
          !(document.querySelector("#editorExportText")?.value || "").startsWith("{") ? "image-editor: export-failed" : null
        ].filter(Boolean);
      })()`);
      for (const problem of editor || []) issues.push(`${size.width}x${size.height} ${problem}`);

      // Mobile normally enters through the home cards; shared old links must still open directly.
      if (size.width <= 560) {
        for (const mode of modes) {
          await cdp.call("Page.navigate", { url: base + "?mode=" + mode });
          await waitFor(() => evaluate(`location.search === "?mode=${mode}" && document.readyState === "complete" && Boolean(window.DEBATE_MODES)`));
          const legacy = await evaluate(`document.body.dataset.activeMode === "${mode}" && !document.body.classList.contains("has-mobile-home")`);
          if (!legacy) issues.push(`${size.width}x${size.height} ${mode}: legacy query did not open`);
        }
      }

      // Each static play URL must load directly, survive refresh, and select the same activity.
      for (const mode of modes) {
        const playUrl = base + "play/" + mode + "/";
        const response = await fetch(playUrl);
        if (!response.ok) {
          issues.push(`${size.width}x${size.height} ${mode}: play route HTTP ${response.status}`);
          continue;
        }
        await cdp.call("Page.navigate", { url: playUrl });
        await waitFor(() => evaluate(`location.pathname === "/website/play/${mode}/" && document.readyState === "complete"`));
        if (mode === "reality-summon") {
          await evaluate('sessionStorage.removeItem("debatevision:summon-journey-v1"); sessionStorage.removeItem("debatevision:summon-pool-v1"); history.replaceState(null, "", location.pathname)');
          await cdp.call("Page.reload");
          await waitFor(() => evaluate('document.readyState === "complete" && document.body.dataset.summonPage === "mission"'));
          await evaluate('document.querySelector(".summon-resume[open] [data-summon-new]")?.click()');
          await waitFor(() => evaluate('!document.querySelector(".summon-resume")?.open'));
        }
        if (mode === "sales-command") {
          await evaluate('sessionStorage.removeItem("debatevision:sales-desk-v1")');
          await cdp.call("Page.reload");
          await waitFor(() => evaluate('document.readyState === "complete" && document.body.dataset.salesScreen === "setup"'));
        }
        const loaded = await evaluate(`(() => {
          const room = document.querySelector("#play-room");
          const mode = document.body.dataset.activeMode;
          const badImages = [...document.images].filter((image) => image.complete && !image.naturalWidth).length;
          const painting = document.querySelector(".illustrated-launch img, .illustrated-cover img");
          return {
            playMode: document.body.dataset.playMode,
            template: document.body.dataset.roomTemplate,
            painting: Boolean(painting?.naturalWidth && painting.getBoundingClientRect().height) || Boolean(document.body.dataset.gameWorld && getComputedStyle(document.body).backgroundImage.includes("play-scenes")),
            templateStyle: Boolean(document.querySelector('link[data-activity-template="${mode}"]')?.sheet),
            mode,
            room: Boolean(room && room.getBoundingClientRect().width),
            loaded: Boolean(window.DEBATE_MODES),
            overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
            badImages
          };
        })()`);
        for (const [label, failed] of [
          ["play marker", loaded.playMode !== mode],
          ["active mode", loaded.mode !== mode],
          ["activity template marker", loaded.template !== mode],
          ["illustration missing from live page", mode !== "reality-summon" && !loaded.painting],
          ["activity template stylesheet", mode !== "reality-summon" && !loaded.templateStyle],
          ["room not visible", !loaded.room],
          ["generated data not loaded", !loaded.loaded],
          ["overflow", loaded.overflow],
          ["broken images", loaded.badImages > 0]
        ]) if (failed) issues.push(`${size.width}x${size.height} ${mode}: ${label}`);
        const loadoutProblems = await evaluate(`(${checkSceneLoadout.toString()})()`);
        for (const problem of loadoutProblems || []) issues.push(`${size.width}x${size.height} ${mode}: ${problem}`);
        const intro = await evaluate(`(() => {
          const problems = [];
          const details = document.querySelector(".play-room-guide details");
          const summary = details?.querySelector("summary");
          if (!summary) problems.push("guide missing");
          else {
            const initial = details.open;
            summary.click();
            if (details.open === initial) problems.push("guide did not toggle");
            if (details.querySelectorAll(".play-room-practice:not(.play-room-session) dd").length !== 3) problems.push("difficulty or listening guidance missing");
            const session = [...details.querySelectorAll(".play-room-session dd")];
            if (session.length !== 3 || session.some((item) => !item.textContent.trim())) problems.push("participants, duration or completion guidance missing");
            if (details.scrollWidth > details.clientWidth + 1) problems.push("expanded guide overflow");
            summary.click();
            if (details.open !== initial) problems.push("guide did not toggle back");
          }
          if (document.body.dataset.summonPage) {
            if (location.hash !== "#mission" || document.querySelector(".summon-missions").hidden || !document.querySelector(".summon-types").checkVisibility()) problems.push("summon did not open on the mission page");
            return problems;
          }
          const link = document.querySelector(".play-room-start");
          if (document.body.dataset.playMode !== "debate-board") {
            if (link) problems.push("duplicate start navigation remains on activity page");
            return problems;
          }
          const target = link?.hash && document.getElementById(decodeURIComponent(link.hash.slice(1)));
          if (!link || link.pathname !== location.pathname || !target || !target.getBoundingClientRect().width) {
            problems.push("start link did not point to visible same-page activity");
          } else {
            const hash = link.hash;
            link.click();
            if (location.hash !== hash || location.pathname !== "/website/play/${mode}/") problems.push("start link did not navigate to its target");
          }
          return problems;
        })()`);
        for (const problem of intro || []) issues.push(`${size.width}x${size.height} ${mode}: ${problem}`);
        if (mode === "debate-board") {
          const timerProblem = await checkDebateTimer(size);
          if (timerProblem) issues.push(`${size.width}x${size.height} ${timerProblem}`);
        }
        if (mode === "reality-summon") {
          const summonProblem = await checkSummonRoom(size);
          if (summonProblem) issues.push(`${size.width}x${size.height} ${summonProblem}`);
          if (size.width <= 560 && !summonProblem) {
            const priorRound = await evaluate('history.state.summonDraft.roundId');
            await cdp.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
            const quiet = await evaluate(`(async () => {
              const before = window.DEBATE_SUMMON_ROOM.mission?.name;
              const round = history.state.summonDraft.roundId;
              document.querySelector('.summon-journey [data-summon-page-link="mission"]').click();
              document.querySelector("[data-summon-random]").click();
              for (let attempt = 0; attempt < 100; attempt++) {
                if (location.hash === "#result" && history.state?.summonDraft?.roundId !== round) break;
                await new Promise((resolve) => setTimeout(resolve, 50));
              }
              return location.hash === "#result" && history.state.summonDraft.roundId !== round && before !== window.DEBATE_SUMMON_ROOM.mission?.name && !document.querySelector(".summon-page-leaf");
            })()`);
            const navigation = await cdp.call("Page.getNavigationHistory");
            await cdp.call("Page.navigateToHistoryEntry", { entryId: navigation.entries[navigation.currentIndex - 2].id });
            await waitFor(() => evaluate(`location.hash === "#result" && history.state?.summonDraft?.roundId === ${JSON.stringify(priorRound)}`));
            await cdp.call("Emulation.setEmulatedMedia", { features: [] });
            if (!quiet) issues.push(`${size.width}x${size.height} reduced-motion random summon did not complete without a flip`);
          }
          if (!summonProblem) {
            const saved = await evaluate(`(() => {
              document.querySelector('[data-generic-result-lock="card-0"]').click();
              sessionStorage.setItem("smoke-summon-remaining", window.DebateVisionMobileApi.availableSummons);
              return JSON.parse(sessionStorage.getItem("debatevision:summon-journey-v1")).locks.includes("card-0");
            })()`);
            if (!saved) issues.push(`${size.width}x${size.height} lock activation was not saved`);
          }
        }
        const operation = await evaluate(`(async () => {
          const visible = (selector) => {
            const element = document.querySelector(selector);
            return Boolean(element && element.getBoundingClientRect().width && element.getBoundingClientRect().height);
          };
          const mobile = innerWidth <= 560;
          if ("${mode}" === "reality-summon") return "";
          if (${drawModes.has(mode)}) {
            const selector = document.querySelector("[data-scene-draw]") ? "[data-scene-draw]" : mobile ? "[data-mobile-draw]" : "#drawButton";
            if (!visible(selector)) return "draw control not visible";
            const historyButton = document.querySelector('[data-mobile-nav="history"]');
            const inlineHistory = document.querySelector(".room-inline-history");
            if (mobile) {
              historyButton.click();
              if (inlineHistory) {
                if (!visible(".room-inline-history") || visible("#tabletopPlay") || document.activeElement !== inlineHistory) return "history shortcut did not open the results and history view before drawing";
                document.querySelector('[data-sales-screen-link="setup"], [data-discussion-link="setup"]').click();
              } else historyButton.click();
              if (!visible(selector)) return "history did not return to setup";
            }
            document.querySelector(selector).click();
            await new Promise((resolve) => setTimeout(resolve, 550));
            if (!document.querySelector("#cardGrid .battle-card")) return "draw produced no cards";
            if ("${mode}" === "sales-command") {
              const next = document.querySelector("[data-sales-next]");
              const phase = () => document.querySelector(".sales-phase-list [aria-current]")?.textContent;
              if (!visible(".sales-reception h3") || document.querySelector(".sales-counter-bell,.sales-verdict,.sales-receipt")) return "sales shop did not open directly";
              const practice = document.querySelector(".sales-practice");
              if (!practice || practice.open || !visible(".sales-practice > summary")) return "sales practice should be optional";
              practice.querySelector("summary").click();
              if (!visible(".sales-dialogue") || phase() !== "介紹商品") return "sales tabletop did not start the pitch";
              for (const label of ["顧客追問", "回應顧慮", "介紹商品"]) {
                next.click();
                if (phase() !== label) return "sales tabletop skipped " + label;
              }
              practice.querySelector("summary").click();
            }
            if (inlineHistory) {
              const shopMemory = inlineHistory.closest(".sales-shop-memory");
              if (shopMemory) {
                if (!document.querySelector(".sales-shop-layout")?.contains(shopMemory)) return "sales shop history is outside the counter";
                if (!mobile) {
                  if (!shopMemory.open) shopMemory.querySelector("summary").click();
                  if (!visible(".room-inline-history")) return "sales shop history did not open on desktop";
                }
              } else if (!visible(".room-inline-history") || inlineHistory.getBoundingClientRect().top < document.querySelector("#tabletopPlay").getBoundingClientRect().bottom) return "history did not appear below results";
              if (mobile) {
                historyButton.click();
                if (document.activeElement !== inlineHistory || !visible("#cardGrid .battle-card")) return "history shortcut hid the current result";
                const latest = inlineHistory.querySelector("[data-history-index]");
                if (!latest) return "no history entry to replay";
                latest.click();
                await new Promise((resolve) => setTimeout(resolve, 100));
                if (document.activeElement !== document.querySelector("#tabletopPlay") || !visible(".room-inline-history")) return "mobile history replay did not return to the result";
              }
            } else if (mobile) {
              const original = document.querySelector("#cardGrid .battle-card");
              historyButton.click();
              historyButton.click();
              if (!original.isConnected || !visible("#cardGrid .battle-card") || !visible(".play-room-guide summary")) return "history closed without restoring cards or guide";
            }
            return "";
          }
          const control = {
            "where-am-i": "#secretAnswerIndex",
            "debate-board": '[data-debate-field="topic"]',
            "card-dictionary": "[data-dictionary-deck]"
          }["${mode}"];
          if (!visible(control)) return "activity control not visible";
          return "";
        })()`);
        if (operation) issues.push(`${size.width}x${size.height} ${mode}: play route ${operation}`);
        const journeyProblems = await evaluate(`(${checkPlayJourney.toString()})("${mode}")`);
        for (const problem of journeyProblems || []) issues.push(`${size.width}x${size.height} ${mode}: ${problem}`);
        const resultOverflow = await evaluate('document.documentElement.scrollWidth > document.documentElement.clientWidth');
        if (resultOverflow) issues.push(`${size.width}x${size.height} ${mode}: result template overflow`);
        if (process.argv.includes("--screenshots") && size.width !== 768) {
          const screenshotTarget = { "debate-board": "#debateBoardPanel", "card-dictionary": "#tabletopDictionary" }[mode] || "#tabletopPlay";
          const screenshotReady = await evaluate(`(() => {
            const target = document.querySelector("${screenshotTarget}");
            if (!target?.getBoundingClientRect().height) return false;
            target.scrollIntoView({block:"start",behavior:"instant"});
            return true;
          })()`);
          if (!screenshotReady) throw new Error(`${mode}: screenshot target is hidden`);
          const directory = join(root, "local/qa/activity-templates");
          await mkdir(directory, { recursive: true });
          await new Promise((resolve) => setTimeout(resolve, 550));
          const shot = await cdp.call("Page.captureScreenshot", { format: "png" });
          await writeFile(join(directory, `${mode}-${size.width}.png`), Buffer.from(shot.data, "base64"));
        }
        await cdp.call("Page.reload");
        await waitFor(() => evaluate(`location.pathname === "/website/play/${mode}/" && document.readyState === "complete"`));
        const reloaded = await evaluate(`document.body.dataset.playMode === "${mode}" && document.body.dataset.activeMode === "${mode}"`);
        if (!reloaded) issues.push(`${size.width}x${size.height} ${mode}: play route reload`);
        if (mode === "reality-summon") {
          const restored = await evaluate(`location.hash === "#result" && !document.querySelector("#tabletopPlay").hidden && document.querySelectorAll(".combo-results .battle-card").length === 6 && document.querySelector('[data-generic-result-lock="card-0"]').getAttribute("aria-pressed") === "true"`);
          if (!restored) issues.push(`${size.width}x${size.height} summon results and locks did not survive reload`);
          const samePool = await evaluate('sessionStorage.getItem("smoke-summon-remaining") === String(window.DebateVisionMobileApi.availableSummons)');
          if (!samePool) issues.push(`${size.width}x${size.height} summon pool changed after reload`);
        }
      }
      console.log(`已完成 ${size.width}x${size.height} 的 ${modes.length} 個活動；目前累計 ${issues.length} 項問題。`);
    }
    for (const mode of (process.env.DEBATEVISION_TEST_ORIGIN ? [] : ["item-survival", "metaphor-compass", "importance-duel"])) {
      await cdp.call("Page.navigate", { url: `${siteOrigin}/website/play/${mode}/?smoke-legacy-renderer=1` });
      await waitFor(() => evaluate(`document.readyState === "complete" && document.body?.dataset.discussionScreen === "setup" && Boolean(window.DebateVisionDiscussionTables?.["${mode}"])`));
      await evaluate('document.querySelector("[data-scene-draw], #drawButton").click()');
      await waitFor(() => evaluate('document.body?.dataset.discussionScreen === "round" && Boolean(document.querySelector("#cardGrid .battle-card"))'));
    }
    await cdp.call("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await cdp.call("Page.navigate", { url: `${siteOrigin}/website/play/importance-duel/` });
    await waitFor(() => evaluate('document.readyState === "complete" && Boolean(document.querySelector("[data-scene-draw]")) && Boolean(window.DebateVisionMobileApi)'));
    const recoveryProblems = await evaluate(`(${checkSceneFailureRecovery.toString()})()`);
    for (const problem of recoveryProblems || []) issues.push(`390x844 ${problem}`);
    const recoveryTimeOrigin = await evaluate("performance.timeOrigin");
    const recoveryRound = await evaluate('JSON.stringify({phase:document.querySelector(".discussion-desk").dataset.duelPhase,cards:[...document.querySelectorAll("#cardGrid .battle-card")].map(card=>card.dataset.cardKey)})');
    await cdp.call("Page.reload");
    await waitFor(async () => await evaluate('document.readyState === "complete" && Boolean(window.DEBATE_DISCUSSION_ROOM) && document.body?.dataset.discussionScreen === "round" && Boolean(document.querySelector("#cardGrid .battle-card"))') && await evaluate("performance.timeOrigin") !== recoveryTimeOrigin);
    const restoredRecoveryRound = await evaluate('JSON.stringify({phase:document.querySelector(".discussion-desk").dataset.duelPhase,cards:[...document.querySelectorAll("#cardGrid .battle-card")].map(card=>card.dataset.cardKey)})');
    if (restoredRecoveryRound !== recoveryRound) issues.push("duel failure recovery round did not survive reload");
    const setupVisible = await evaluate('document.querySelector(\'[data-discussion-link="setup"]\').checkVisibility()');
    if (!setupVisible) issues.push("duel failure recovery setup navigation is hidden");
    await evaluate('document.querySelector(\'[data-discussion-link="setup"]\').click()');
    await waitFor(() => evaluate('document.body?.dataset.discussionScreen === "setup" && document.querySelector("[data-scene-deck]")?.checkVisibility()'));
    console.log("對決故障恢復後重整保留同局，再從可見返回按鈕開啟設定。");
    issues.push(...await checkDuelViewportChange({
      evaluate, waitFor,
      resize: (width) => cdp.call("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width <= 560 })
    }));
    issues.push(...await checkRoundResize({
      navigate: (mode) => cdp.call("Page.navigate", { url: `${siteOrigin}/website/play/${mode}/` }),
      resize: (width, height) => cdp.call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width <= 560 }),
      evaluate, waitFor
    }));
    issues.push(...cdp.exceptions.map((error) => `JavaScript: ${error}`));
    if (issues.length) throw new Error(`瀏覽器 smoke 失敗：\n- ${issues.join("\n- ")}`);
    console.log(`瀏覽器 smoke 通過：${sizes.length} 個尺寸 × ${modes.length} 個活動。`);
  } finally {
    cdp?.close(); await stopChrome(chrome); server?.close(); await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

run().catch((error) => { console.error(error.message); process.exitCode = 1; });
