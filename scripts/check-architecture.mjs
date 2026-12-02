import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const skipDataCheck = process.argv.includes("--skip-data");
const skipAssetCheck = process.argv.includes("--skip-assets");
const failures = [];
const notes = [];

const lineBudgets = new Map([
  ["website/js/app.js", 1800],
  ["website/styles/tokens.css", 120],
  ["website/styles/main.css", 3020],
  ["website/styles/mobile.css", 2000],
  ["website/js/mobile-render.js", 400],
  ["website/js/mobile-app.js", 350],
  ["scripts/build-lexicons.mjs", 550],
  ["scripts/check-game-modes.mjs", 350],
  ["scripts/check-history-replay.mjs", 180],
  ["scripts/check-survival-results.mjs", 180],
  ["scripts/check-data-contracts.mjs", 240],
  ["scripts/check-assets.mjs", 180],
  ["scripts/build-seo.mjs", 500]
]);

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}

function lineCount(relativePath) {
  const content = read(relativePath);
  return content === "" ? 0 : content.split(/\r?\n/).length;
}

function checkBudget(relativePath, maximum) {
  const actual = lineCount(relativePath);
  if (actual > maximum) {
    failures.push(
      `${relativePath} 有 ${actual} 行，超過 ${maximum} 行預算。請先把新功能拆到 core / components / modes，而不是提高上限。`
    );
    return;
  }
  notes.push(`${relativePath}: ${actual}/${maximum}`);
}

function listFiles(relativeDirectory, suffix) {
  const absoluteDirectory = path.join(root, relativeDirectory);
  if (!fs.existsSync(absoluteDirectory)) return [];
  return fs.readdirSync(absoluteDirectory)
    .filter((name) => name.endsWith(suffix))
    .map((name) => path.posix.join(relativeDirectory, name))
    .sort();
}

function requireInOrder(content, relativePath, needles) {
  let previousIndex = -1;
  for (const needle of needles) {
    const index = content.indexOf(needle);
    if (index < 0) {
      failures.push(`${relativePath} 缺少必要載入項目：${needle}`);
      continue;
    }
    if (index <= previousIndex) {
      failures.push(`${relativePath} 載入順序錯誤：${needle}`);
    }
    previousIndex = index;
  }
}

for (const [relativePath, maximum] of lineBudgets) {
  checkBudget(relativePath, maximum);
}

const debateBoardSource = read("website/js/standalone/debate-board.js");
const debateBoardStyle = read("website/styles/modes/debate-board.css");
if (!debateBoardSource.includes("const topicColumnCapacity = 12")) {
  failures.push("辯論黑板辯題每欄必須固定容納 12 字。");
}
if (!debateBoardSource.includes('column.textContent = chunk.join("")')) {
  failures.push("辯論黑板辯題文字必須維持由上往下閱讀，不可反轉字元。");
}
if (!/\.debate-topic strong\.debate-topic-copy\s*\{[^}]*align-items:\s*flex-end/s.test(debateBoardStyle)) {
  failures.push("辯論黑板辯題各欄必須貼齊底部，輸入時由下往上增長。");
}
if (!/\.debate-topic-copy span\s*\{[^}]*white-space:\s*nowrap/s.test(debateBoardStyle)) {
  failures.push("辯論黑板辯題單一 12 字欄內禁止再次換行。");
}
if (!failures.some((failure) => failure.includes("辯論黑板辯題"))) {
  notes.push("辯論黑板辯題規格: 由上往下讀、貼底向上增長、每欄 12 字、欄內不換行、超過向右分欄");
}

for (const relativePath of listFiles("website/js/core", ".js")) {
  checkBudget(relativePath, 400);
}
for (const relativePath of listFiles("website/js/components", ".js")) {
  checkBudget(relativePath, 500);
}
for (const relativePath of listFiles("website/js/services", ".js")) {
  checkBudget(relativePath, 400);
}
for (const relativePath of listFiles("website/js/modes", ".js")) {
  checkBudget(relativePath, 300);
}
for (const relativePath of listFiles("website/styles/components", ".css")) {
  checkBudget(relativePath, 500);
}
for (const relativePath of listFiles("website/styles/modes", ".css")) {
  checkBudget(relativePath, 500);
}

const indexHtml = read("website/index.html");
requireInOrder(indexHtml, "website/index.html", [
  "./styles/tokens.css",
  "./styles/components/draw-machine.css",
  "./styles/main.css",
  "./styles/components/brand.css",
  "./styles/components/class-timer.css",
  "./styles/components/deck-option-cards.css",
  "./styles/components/secret-place.css",
  "./styles/mobile.css",
  "./styles/components/mobile-modals.css",
  "./styles/components/mobile-mode-images.css",
  "./styles/components/mobile-survival-results.css",
  "./styles/viewport-boundaries.css"
]);
requireInOrder(indexHtml, "website/index.html", [
  "../data/generated/ui-texts.js",
  "./js/core/state.js",
  "./js/core/ui-text.js",
  "./js/core/card-hooks.js",
  "./js/core/decks.js",
  "./js/services/history-service.js",
  "./js/services/history-replay.js",
  "./js/services/timer-service.js",
  "./js/services/image-service.js",
  "./js/services/survival-result-service.js",
  "./js/mobile-render.js",
  "./js/components/class-timer.js",
  "./js/components/deck-option-cards.js",
  "./js/components/deck-control-events.js",
  "./js/components/deck-controls.js",
  "./js/components/history.js",
  "./js/components/image-editor.js",
  "./js/components/cards.js",
  "./js/components/card-dictionary.js",
  "./js/components/reel-view.js",
  "./js/components/mobile-modals.js",
  "./js/components/mobile-dashboard.js",
  "./js/components/mobile-mode-images.js",
  "./js/components/mode-shell.js",
  "./js/components/results.js",
  "./js/components/secret-place-view.js",
  "./js/components/secret-place.js",
  "./js/components/survival-battle-view.js",
  "./js/components/survival-result-controller.js",
  "./js/app.js",
  "./js/mobile-app.js"
]);

const appSource = read("website/js/app.js");
const appTopLevelStateCount = (appSource.match(/^let\s+/gm) || []).length;
if (appTopLevelStateCount > 4) {
  failures.push(
    `website/js/app.js 有 ${appTopLevelStateCount} 個頂層可變狀態，超過 4 個基準。新狀態請放進 core/state.js 建立的分域 state。`
  );
} else {
  notes.push(`website/js/app.js top-level state: ${appTopLevelStateCount}/4`);
}

const forbiddenAppMarkers = [
  "function renderDeckControls(",
  "function renderMobileSurvivalDashboard(",
  "function renderActivityMenu(",
  "function openMobileCardModal(",
  "function renderSecretPlace("
];
for (const marker of forbiddenAppMarkers) {
  if (appSource.includes(marker)) {
    failures.push(`website/js/app.js 不應重新出現已抽離責任：${marker}`);
  }
}

for (const marker of ['data-ui-surface="desktop"', 'data-ui-surface="mobile"']) {
  if (!indexHtml.includes(marker)) {
    failures.push(`website/index.html 缺少 ${marker}，桌機與手機邊界將失去保護。`);
  }
}

const boundaryCss = read("website/styles/viewport-boundaries.css");
for (const selector of ['[data-ui-surface="desktop"]', '[data-ui-surface="mobile"]']) {
  if (!boundaryCss.includes(selector)) {
    failures.push(`website/styles/viewport-boundaries.css 缺少 ${selector}。`);
  }
}

for (const relativePath of [
  "website/styles/main.css",
  "website/styles/mobile.css",
  "website/styles/components/class-timer.css",
  "website/styles/components/deck-option-cards.css",
  "website/styles/components/mobile-modals.css"
]) {
  if (read(relativePath).includes("[data-ui-surface=")) {
    failures.push(
      `${relativePath} 不應控制 data-ui-surface；桌機／手機顯示邊界只能放在 viewport-boundaries.css。`
    );
  }
}

const gameModeCheck = spawnSync(
  process.execPath,
  [path.join(root, "scripts/check-game-modes.mjs")],
  { encoding: "utf8" }
);
if (gameModeCheck.status !== 0) {
  failures.push(`玩法煙霧檢查失敗：\n${gameModeCheck.stderr || gameModeCheck.stdout}`.trim());
} else {
  notes.push("玩法 controller 煙霧檢查: 通過");
}

if (!skipDataCheck) {
  const dataContractCheck = spawnSync(
    process.execPath,
    [path.join(root, "scripts/check-data-contracts.mjs")],
    { encoding: "utf8" }
  );
  if (dataContractCheck.status !== 0) {
    failures.push(`資料契約檢查失敗：\n${dataContractCheck.stderr || dataContractCheck.stdout}`.trim());
  } else {
    notes.push("卡牌、內容與玩法資料契約: 通過");
  }
}

if (!skipAssetCheck) {
const assetCheck = spawnSync(
    process.execPath,
    [path.join(root, "scripts/check-assets.mjs")],
    { encoding: "utf8" }
  );
  if (assetCheck.status !== 0) {
    failures.push(`資產檢查失敗：\n${assetCheck.stderr || assetCheck.stdout}`.trim());
  } else {
    notes.push("來源與衍生圖片引用: 通過");
  }
}

const generatedFreshnessCheck = spawnSync(
  process.execPath,
  [path.join(root, "scripts/build-lexicons.mjs"), "--check"],
  { encoding: "utf8" }
);
if (generatedFreshnessCheck.status !== 0) {
  failures.push(`generated 掛勾檢查失敗：\n${generatedFreshnessCheck.stderr || generatedFreshnessCheck.stdout}`.trim());
} else {
  notes.push("所有 CSV / JSON 已掛入 generated: 通過");
}

const seoFreshnessCheck = spawnSync(
  process.execPath,
  [path.join(root, "scripts/build-seo.mjs"), "--check"],
  { encoding: "utf8" }
);
if (seoFreshnessCheck.status !== 0) {
  failures.push(`SEO 活動頁掛勾檢查失敗：\n${seoFreshnessCheck.stderr || seoFreshnessCheck.stdout}`.trim());
} else {
  notes.push("首頁 SEO、sitemap 與獨立活動頁: 通過");
}

for (const [script, label] of [["check-history-replay.mjs", "歷史回放"], ["check-history-import.mjs", "歷史匯入與結算資料"], ["check-board-archive.mjs", "黑板完場備份"]]) {
  const result = spawnSync(process.execPath, [path.join(root, "scripts", script)], { encoding: "utf8" });
  if (result.status !== 0) failures.push(`${label}檢查失敗：\n${result.stderr || result.stdout}`.trim());
  else notes.push(`${label}檢查: 通過`);
}

const survivalResultCheck = spawnSync(
  process.execPath,
  [path.join(root, "scripts/check-survival-results.mjs")],
  { encoding: "utf8" }
);
if (survivalResultCheck.status !== 0) {
  failures.push(`異境求生局部重抽檢查失敗：\n${survivalResultCheck.stderr || survivalResultCheck.stdout}`.trim());
} else {
  notes.push("異境求生局部重抽檢查: 通過");
}

if (failures.length > 0) {
  console.error("架構檢查失敗：\n");
  failures.forEach((failure) => console.error(`- ${failure}`));
  console.error("\n新增功能的正確放置方式請讀 docs/Architecture_Guardrails.md。");
  process.exit(1);
}

console.log("架構檢查通過。");
notes.forEach((note) => console.log(`- ${note}`));
