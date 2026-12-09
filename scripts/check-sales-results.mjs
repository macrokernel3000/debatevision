import assert from "node:assert/strict";
import { checkSalesShop } from "./check-sales-shop.mjs";
import { checkSalesScenes } from "./check-sales-scenes.mjs";

export async function checkSalesResults({ cdp, evaluate, waitFor, origin }) {
  const url = origin + "/website/play/sales-command/";
  const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`, true);
  const rows = (suffix = "") => evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify("debatevision-draw-history" + suffix)}) || "{}")["sales-command"] || []`);
  const phase = () => evaluate('document.querySelector(".sales-desk").dataset.salesPhase');
  const go = async () => {
    await cdp.call("Page.navigate", { url });
    await waitFor(() => evaluate('document.readyState === "complete" && Boolean(window.DEBATE_SALES_ROOM)'));
  };
  const draw = async () => {
    await click('[data-sales-screen-link="setup"]');
    await click("[data-scene-draw]");
    await waitFor(async () => await phase() === "0" && await evaluate('document.body.dataset.salesScreen === "round"'));
  };
  const decide = async (product, decision) => {
    await click(".sales-product-choice:nth-child(" + (product + 1) + ")");
    for (let i = 0; i < 3; i++) await click("[data-sales-next]");
    await click(".sales-verdict button:nth-child(" + (decision + 1) + ")");
  };
  await cdp.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  try {
    for (const width of [390, 1280]) {
      await cdp.call("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width <= 560 });
      await go();
      const before = (await rows()).length;
      await click('[data-sales-screen-link="setup"]');
      await click(`[data-scene-variant="${width === 390 ? "supply" : "target"}"]`);
      if (await evaluate('Number(document.querySelector("[data-scene-count]").value) < 2')) await click('[data-scene-count-step="1"]');
      await evaluate('void navigator.locks.request("debatevision-draw-history", () => new Promise(resolve => { window.releaseSalesTestLock = resolve; }))');
      await waitFor(() => evaluate('typeof window.releaseSalesTestLock === "function"'));
      await draw();
      await decide(1, 0);
      await evaluate('document.querySelectorAll(\'#cardGrid [data-generic-result-lock][aria-pressed="false"]\').forEach(button => button.click())');
      await draw();
      await decide(0, 2);
      assert.equal((await rows()).length, before);
      await evaluate("window.releaseSalesTestLock()");
      await waitFor(async () => {
        const history = await rows();
        return history.length === before + 2 && history.slice(0, 2).every((row) => row.meta?.sessionResult);
      });
      const [second, first] = await rows();
      assert.deepEqual(first.cards.map((c) => c.name), second.cards.map((c) => c.name));
      assert.deepEqual([first.meta.sessionResult.decision, first.meta.sessionResult.productSlot], ["buy", 1]);
      assert.deepEqual([second.meta.sessionResult.decision, second.meta.sessionResult.productSlot], ["decline", 0]);
      const productName = first.cards.filter((card) => card.deckId === "items")[1].name;
      await click('[data-history-pin-index="1"]');
      await waitFor(async () => (await rows("-pinned")).some((row) => row.id === first.id));
      await go();
      await click('[data-pinned-history-index][data-history-key="' + encodeURIComponent(first.id) + '"]');
      await waitFor(() => evaluate('document.querySelector(".sales-receipt strong").textContent === "會買"'));
      assert.equal(await evaluate('document.querySelector(".sales-current-product").textContent'), productName);
      await click("[data-sales-next]");
      assert.equal(await phase(), "0");
      await go();
      assert.equal(await phase(), "0");
      assert.equal((await rows()).find((r) => r.id === first.id).meta.sessionResult.decision, "buy");
      assert.ok(await evaluate('document.querySelector(".sales-previous-decision").textContent.includes("會買") && document.querySelector(".sales-receipt").hidden'));
      await evaluate('void (window.salesPeer = window.open(location.pathname, "_blank"))', true);
      await waitFor(() => evaluate('Boolean(window.salesPeer?.DEBATE_SALES_ROOM)'));
      await evaluate(`window.salesPeer.document.querySelector('[data-history-key="${encodeURIComponent(first.id)}"][data-pinned-history-index]').click()`);
      await waitFor(() => evaluate('window.salesPeer.document.querySelector(".sales-receipt strong").textContent === "會買"'));
      await evaluate('window.salesPeer.document.querySelector(".sales-verdict button:nth-child(3)").click()');
      await waitFor(() => evaluate('document.querySelector(".sales-previous-decision").textContent.includes("不買")'));
      assert.equal(await phase(), "0");
      await decide(0, 1);
      await waitFor(async () => (await rows("-pinned")).find((r) => r.id === first.id).meta.sessionResult.decision === "consider");
      const summary = await evaluate(`[...document.querySelectorAll('[data-history-key="${encodeURIComponent(first.id)}"] .history-outcome')].map(el => el.textContent)`);
      assert.deepEqual(summary, Array(2).fill("銷售收據 · " + first.cards.find((card) => card.deckId === "items").name + " · 再考慮"));
      await waitFor(() => evaluate('window.salesPeer.document.querySelector(".sales-receipt strong").textContent === "再考慮"'));
      await evaluate("window.salesPeer.close()");
      assert.equal((await rows()).length, before + 2);
    }
    await checkSalesShop({cdp, evaluate, waitFor, origin});
    await checkSalesScenes({cdp, evaluate, waitFor, origin});
    await click('[data-sales-screen-link="setup"]');
    await click('[data-scene-variant="story"]');
    await draw();
    await waitFor(async () => !(await rows())[0]?.meta?.sessionResult);
    await decide(0, 1);
    await waitFor(async () => (await rows())[0]?.meta?.sessionResult?.decision === "consider");
    await evaluate(`window.salesTestSetItem = Storage.prototype.setItem; Storage.prototype.setItem = function(key, value) {
      if (key === "debatevision-draw-history") throw new DOMException("測試儲存空間", "QuotaExceededError");
      return window.salesTestSetItem.call(this, key, value);
    }`);
    await click(".sales-verdict button:first-child");
    await waitFor(() => evaluate('document.querySelector(".sales-receipt small").textContent.includes("僅保留在這個分頁")'));
    assert.equal((await rows())[0].meta.sessionResult.decision, "consider");
    console.log("銷售收據通過：三種決定與玩法、390/1280px、兩局同牌延遲寫入、最近與釘選、交換角色、重新整理與儲存失敗。");
    return [];
  } finally {
    await evaluate("window.releaseSalesTestLock?.(); window.salesPeer?.close(); if (window.salesTestSetItem) Storage.prototype.setItem = window.salesTestSetItem");
    await cdp.call("Emulation.setEmulatedMedia", { features: [] });
  }
}
