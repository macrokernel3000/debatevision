import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function checkHistoryImport({ cdp, evaluate, waitFor, origin }) {
  const folder = await mkdtemp(join(tmpdir(), "debatevision-history-import-"));
  const result = [];
  const recordKey = "debatevision-draw-history";
  const scope = "reality-summon";
  const storage = (suffix = "") => evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(recordKey + suffix)}) || "{}")["reality-summon"] || []`);
  const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`, true);
  const status = () => evaluate('document.querySelector("[data-history-import-message]").textContent');
  const selectFile = async (path) => {
    const { root } = await cdp.call("DOM.getDocument");
    const { nodeId } = await cdp.call("DOM.querySelector", { nodeId: root.nodeId, selector: "[data-history-file]" });
    await cdp.call("DOM.setFileInputFiles", { nodeId, files: [path] });
  };
  try {
    await cdp.call("Page.setDownloadBehavior", { behavior: "allow", downloadPath: folder });
    for (const width of [390, 768, 1280]) {
      await cdp.call("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width <= 560 });
      await cdp.call("Page.navigate", { url: origin + "/website/play/reality-summon/" });
      await waitFor(() => evaluate('document.readyState === "complete" && Boolean(document.querySelector("[data-summon-random]"))'));
      const previous = (await storage())[0]?.id;
      await click("[data-summon-random]");
      await waitFor(async () => {
        const first = (await storage())[0];
        return first && first.id !== previous;
      });
      const original = (await storage())[0];
      assert.ok(await evaluate('Boolean(document.querySelector(".history-management:not([open])"))'), "紀錄管理預設收起");
      await click(".history-management > summary");
      assert.ok(await evaluate('document.querySelector(".history-management").open'), "管理紀錄可開啟");
      await click('[data-history-pin-index="0"]');
      await waitFor(async () => (await storage("-pinned")).some((entry) => entry.id === original.id));
      const exportPath = join(folder, "debatevision-reality-summon-history.json");
      await click("[data-history-export]");
      let exported;
      await waitFor(async () => {
        try { exported = JSON.parse(await readFile(exportPath, "utf8")); return true; }
        catch { return false; }
      }, 12000).catch(async (error) => { throw new Error("找不到匯出檔案：" + JSON.stringify(await readdir(folder)), { cause: error }); });
      assert.equal(exported.schemaVersion, 1);
      assert.deepEqual(exported.recent[0], original);
      await rm(exportPath);
      const backup = { ...original, id: "browser-import-" + width };
      const path = join(folder, "previous-version.json");
      await writeFile(path, JSON.stringify({ scope, recent: [backup], pinned: [backup] }));
      await selectFile(path);
      await waitFor(async () => (await status()).includes("新增 1 筆"));
      const controls = await evaluate(`(() => {
        const button = document.querySelector("[data-history-confirm]");
        button.scrollIntoView({block:"center"});
        const rect = button.getBoundingClientRect();
        return button.checkVisibility() && document.activeElement === button && rect.left >= 0 && rect.right <= innerWidth;
      })()`);
      assert.ok(controls, width + "px：合併按鈕應可見、可聚焦且沒有溢出");
      assert.ok(!(await storage()).some((entry) => entry.id === backup.id));
      await click("[data-history-cancel]");
      assert.ok(!(await storage()).some((entry) => entry.id === backup.id));
      await selectFile(path);
      await waitFor(async () => (await status()).includes("新增 1 筆"));
      await click("[data-history-confirm]");
      await waitFor(async () => (await status()).includes("已儲存最近 1 筆、釘選 1 筆"));
      assert.deepEqual((await storage())[0], original);
      assert.deepEqual((await storage("-pinned")).find((entry) => entry.id === backup.id), backup);
      await selectFile(path);
      await waitFor(async () => (await status()).includes("沒有可新增"));
      await click('[data-pinned-history-index][data-history-key="' + backup.id + '"]');
      await waitFor(() => evaluate(`history.state?.summonDraft?.roundId === ${JSON.stringify(backup.id)}`));
      const expectedRoles = backup.cards.filter((card) => card.deckId === "summons").map((card) => card.name);
      const displayed = await evaluate('[...document.querySelectorAll("#cardGrid .combo-results .battle-card h3")].map((title) => title.textContent)');
      assert.deepEqual(displayed, expectedRoles);
      const summaries = () => evaluate(`[...document.querySelectorAll('[data-history-key="${backup.id}"] .history-outcome')].map(node => node.textContent)`);
      for (const slot of [null, 0]) {
        await evaluate(`window.DebateVisionMobileApi.updateSessionResult(${JSON.stringify(backup.id)}, {version:1,kind:"summon",completedAt:new Date().toISOString(),proposalSlot:${JSON.stringify(slot)},turns:1})`);
        const expected = slot === null ? "召喚完成" : "召喚完成 · 標記角色 " + expectedRoles[slot];
        assert.deepEqual(await summaries(), [expected, expected]);
      }
      result.push(width + "px");
    }
    await cdp.call("Page.navigate", { url: origin + "/website/?mode=item-survival" });
    await waitFor(() => evaluate('document.readyState === "complete" && Boolean(window.DebateVisionMobileApi)'));
    const modes = await evaluate("window.DEBATE_MODES.map(mode => mode.id)");
    for (const mode of modes) {
      await evaluate(`window.DebateVisionMobileApi.setMode(${JSON.stringify(mode)})`);
      const previous = await evaluate(`historyService.entries(${JSON.stringify(mode)})[0]?.id`);
      if (mode === "where-am-i") {
        await evaluate('const answer = document.querySelector("#secretAnswerIndex"); answer.value = "2"; answer.dispatchEvent(new Event("input",{bubbles:true}));');
        await click("[data-reveal-secret]");
      } else if (mode === "card-dictionary") {
        await click('[data-dictionary-deck="items"]');
        await click("[data-dictionary-card-key]");
        await click("#drawDictionaryCards");
      } else if (mode !== "debate-board") {
        await click("#drawButton");
      }
      if (mode !== "debate-board") {
        await waitFor(() => evaluate(`Boolean(historyService.entries(${JSON.stringify(mode)})[0]) && historyService.entries(${JSON.stringify(mode)})[0].id !== ${JSON.stringify(previous)}`));
      }
      const unchanged = await evaluate(`(async () => {
        const data = historyService.exportScope(${JSON.stringify(mode)});
        const parsed = await window.DEBATE_HISTORY_IMPORT.readFile(new Blob([JSON.stringify(data)]), data.scope);
        return JSON.stringify(parsed) === JSON.stringify({recent:data.recent,pinned:data.pinned});
      })()`);
      assert.ok(unchanged, mode + "：匯入應保留備份的原有欄位");
    }
    console.log("八個活動備份相容：七種實抽紀錄與辯論黑板的空抽卡清單均可往返。");
    console.log("Chrome 匯出、預覽、取消、匯入、重複匯入與釘選回放通過：" + result.join("、"));
    return [];
  } finally {
    await cdp.call("Page.setDownloadBehavior", { behavior: "default" });
    await rm(folder, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
  }
}
