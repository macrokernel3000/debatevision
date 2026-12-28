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
  const pitch = async (product) => {
    assert.equal(await phase(), "0");
    assert.ok(await evaluate('document.querySelectorAll(".sales-phase-list li").length === 3 && !document.querySelector(".sales-counter-bell,.sales-receipt,.sales-verdict")'));
    await click(".sales-product-choice:nth-child(" + (product + 1) + ")");
    if (!await evaluate('document.querySelector(".sales-practice").open')) await click(".sales-practice > summary");
    for (const expected of ["1", "2"]) {
      await click("[data-sales-next]");
      assert.equal(await phase(), expected);
    }
    assert.ok(await evaluate('document.querySelector("[data-sales-next]").textContent.includes("交換角色")'));
  };
  const current = () => evaluate('document.querySelector(".sales-current-product").textContent');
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
      await pitch(1);
      await evaluate('document.querySelectorAll(\'#cardGrid [data-generic-result-lock][aria-pressed="false"]\').forEach(button => button.click())');
      await draw();
      await pitch(0);
      assert.equal((await rows()).length, before);
      await evaluate("window.releaseSalesTestLock()");
      await waitFor(async () => {
        const history = await rows();
        return history.length === before + 2 && history.slice(0, 2).every((row) => Number.isInteger(row.meta?.salesProductSlot));
      });
      const [second, first] = await rows();
      assert.deepEqual(first.cards.map((c) => c.name), second.cards.map((c) => c.name));
      assert.equal(first.meta.salesProductSlot, 1);
      assert.equal(second.meta.salesProductSlot, 0);
      assert.ok(!first.meta.sessionResult && !second.meta.sessionResult);
      const productName = first.cards.filter((card) => card.deckId === "items")[1].name;
      await click('[data-history-pin-index="1"]');
      await waitFor(async () => (await rows("-pinned")).some((row) => row.id === first.id));
      await go();
      assert.equal(await phase(), "2", "重新整理應延續回應階段");
      assert.ok(await evaluate('document.querySelector(".sales-practice").open'), "續玩時應展開進行中的練習");
      const key = encodeURIComponent(first.id);
      const pinned = '[data-pinned-history-index][data-history-key="' + key + '"]';
      await click(pinned);
      await waitFor(async () => await phase() === "0" && await current() === productName);
      await pitch(0);
      await click("[data-sales-next]");
      assert.equal(await phase(), "0");
      await waitFor(async () => (await rows("-pinned")).find((row) => row.id === first.id).meta.salesProductSlot === 0);
      const name = first.cards.find((card) => card.deckId === "items").name;
      const summary = await evaluate(`[...document.querySelectorAll('[data-history-key="${key}"] .history-outcome')].map(el => el.textContent)`);
      assert.deepEqual(summary, Array(2).fill("主推商品 · " + name));
      assert.equal((await rows()).length, before + 2);
      // Load a pre-change record and a draft paused at the retired fourth step.
      const receipt = {version:1,kind:"sales",completedAt:new Date().toISOString(),decision:"buy",productSlot:1};
      await evaluate(`(() => {
        for (const store of ["debatevision-draw-history", "debatevision-draw-history-pinned"]) {
          const data = JSON.parse(localStorage.getItem(store));
          const meta = data["sales-command"].find(row => row.id === ${JSON.stringify(first.id)}).meta;
          delete meta.salesProductSlot;
          meta.sessionResult = ${JSON.stringify(receipt)};
          localStorage.setItem(store, JSON.stringify(data));
        }
        sessionStorage.setItem("debatevision:sales-desk-v1", JSON.stringify({key:"${key}",phase:3,screen:"round",product:1,verdict:0}));
      })()`);
      await go();
      assert.equal(await phase(), "0");
      assert.equal(await current(), productName);
      await click(pinned);
      await waitFor(async () => await current() === productName);
      await pitch(0);
      await waitFor(async () => (await rows("-pinned")).find((row) => row.id === first.id).meta.salesProductSlot === 0);
      for (const list of [await rows(), await rows("-pinned")]) {
        assert.deepEqual(list.find((row) => row.id === first.id).meta.sessionResult, receipt);
      }
      await click(pinned);
      await waitFor(async () => await phase() === "0" && await current() === name);
    }
    await checkSalesShop({cdp, evaluate, waitFor, origin});
    await checkSalesScenes({cdp, evaluate, waitFor, origin});
    await click('[data-sales-screen-link="setup"]');
    await click('[data-scene-variant="story"]');
    await evaluate('window.DebateVisionMobileApi.drawCount.value = "2"; window.DebateVisionMobileApi.renderAll()');
    const previous = (await rows())[0].id;
    await draw();
    await waitFor(async () => (await rows())[0].id !== previous);
    await pitch(1);
    await waitFor(async () => (await rows())[0].meta.salesProductSlot === 1);
    assert.ok(!(await rows())[0].meta.sessionResult);
    await click("[data-sales-next]");
    await evaluate(`window.salesTestSetItem = Storage.prototype.setItem; Storage.prototype.setItem = function(key, value) {
      if (key === "debatevision-draw-history") throw new DOMException("測試儲存空間", "QuotaExceededError");
      return window.salesTestSetItem.call(this, key, value);
    }`);
    await pitch(0);
    await waitFor(() => evaluate('document.querySelector(".history-toolbar-hint:not([hidden])")?.textContent.includes("無法儲存")'));
    assert.equal((await rows())[0].meta.salesProductSlot, 1);
    console.log("銷售三步直接推銷通過：三玩法、延遲寫入、最近與釘選、交換角色、重整、舊收據相容與儲存失敗。");
    return [];
  } finally {
    await evaluate("window.releaseSalesTestLock?.(); if (window.salesTestSetItem) Storage.prototype.setItem = window.salesTestSetItem");
    await cdp.call("Emulation.setEmulatedMedia", { features: [] });
  }
}
