import assert from "node:assert/strict";

export async function checkMetaphorResults({ cdp, evaluate, waitFor, origin }) {
  const url = origin + "/website/play/metaphor-compass/";
  const rows = (pinned = false) => evaluate(`JSON.parse(localStorage.getItem("debatevision-draw-history${pinned ? "-pinned" : ""}") || "{}")["metaphor-compass"] || []`);
  const click = (selector, doc = "document") => evaluate(`${doc}.querySelector(${JSON.stringify(selector)}).click()`, true);
  const phase = () => evaluate('document.querySelector(".discussion-desk").dataset.metaphorPhase');
  const go = async () => {
    await cdp.call("Page.navigate", { url });
    await waitFor(() => evaluate('document.readyState === "complete" && Boolean(window.DEBATE_DISCUSSION_ROOM)'));
  };
  const draw = async () => {
    await click('[data-discussion-link="setup"]');
    await click("[data-scene-draw]");
    await waitFor(async () => await phase() === "0" && await evaluate('document.body.dataset.discussionScreen === "round"'));
  };
  const checkOral = async (step, doc = "document") => {
    assert.equal(await evaluate(`${doc}.querySelector(".discussion-desk").dataset.metaphorPhase`), String(step));
    assert.equal(await evaluate(`${doc}.querySelectorAll(".discussion-desk :is(input, textarea, [contenteditable=true])").length`), 0,
      `口頭推敲步驟 ${step} 不應建立文字輸入欄`);
  };
  const advance = async (step, doc = "document") => {
    await checkOral(step, doc);
    await click(step < 2 ? `.metaphor-turn .discussion-choices button:nth-child(${step + 2})` : next, doc);
    await checkOral(step + 1, doc);
  };
  const next = "[data-metaphor-next]";
  const retry = "[data-metaphor-retry]";
  const peer = "window.metaphorPeer.document";
  await cdp.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  try {
    for (const width of [390, 1280]) {
      await cdp.call("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width <= 560 });
      await go();
      const before = (await rows()).length;
      const variant = width === 390 ? "concrete" : "abstract";
      await click('[data-scene-variant="' + variant + '"]');
      await evaluate('void navigator.locks.request("debatevision-draw-history", () => new Promise(resolve => { window.releaseMetaphorTestLock = resolve; }))');
      await waitFor(() => evaluate('typeof window.releaseMetaphorTestLock === "function"'));
      await draw();
      // Directions can be chosen freely without marking unvisited oral work complete.
      await click(".metaphor-turn .discussion-choices button:nth-child(3)");
      assert.equal(await phase(), "2");
      assert.equal(await evaluate('document.querySelectorAll(".metaphor-turn .is-complete").length'), 0);
      assert.equal(await evaluate('document.querySelectorAll("[data-metaphor-back]").length'), 0);
      await click(".metaphor-turn .discussion-choices button:nth-child(1)");
      await advance(0);
      await advance(1);
      await evaluate('document.querySelectorAll(\'#cardGrid [data-generic-result-lock][aria-pressed="false"]:not(:disabled)\').forEach(button => button.click())');
      await advance(2);
      await draw();
      for (let i = 0; i < 3; i++) await advance(i);
      assert.equal((await rows()).length, before);
      await evaluate("window.releaseMetaphorTestLock()");
      await waitFor(async () => {
        const recent = await rows();
        return recent.length === before + 2 && recent.slice(0, 2).every(row => row.meta?.sessionResult?.kind === "metaphor");
      });
      const [second, first] = await rows();
      assert.equal(first.meta.metaphorVariant, variant);
      assert.notEqual(first.id, second.id);
      assert.deepEqual(first.cards, second.cards);
      assert.ok(!Object.hasOwn(first.meta.sessionResult, "condition"));
      assert.ok(!Object.hasOwn(second.meta.sessionResult, "condition"));
      // Simulate an older saved round through the same validated path used by the app.
      const condition = "當 <em>兩方</em> 都能回應時";
      const legacy = { ...first.meta.sessionResult, condition };
      const saved = await evaluate(`window.DebateVisionMobileApi.updateSessionResult(${JSON.stringify(encodeURIComponent(first.id))}, ${JSON.stringify(legacy)})`);
      assert.ok(saved.persisted);
      assert.deepEqual((await rows())[1].meta.sessionResult, legacy);
      await click('[data-history-pin-index="1"]');
      await waitFor(async () => (await rows(true)).some(row => row.id === first.id));
      const key = '[data-history-key="' + encodeURIComponent(first.id) + '"]';
      const pinned = "[data-pinned-history-index]" + key;
      await go();
      await click(pinned);
      await waitFor(async () => await phase() === "3");
      await checkOral(3);
      assert.ok(await evaluate('document.querySelector(".metaphor-kept-condition").checkVisibility()'));
      assert.equal(await evaluate('document.querySelector(".metaphor-kept-condition").textContent'), "成立條件 · " + condition);
      assert.ok(await evaluate(`[...document.querySelectorAll('${key} .history-outcome, .metaphor-kept-condition')].every(el => !el.childElementCount)`));
      assert.deepEqual(await evaluate(`[...document.querySelectorAll('${key} .history-outcome')].map(el => el.textContent)`), Array(2).fill("命題完成 · " + condition));
      const exported = await evaluate(`(async () => {
        const data = historyService.exportScope("metaphor-compass");
        const imported = await DEBATE_HISTORY_IMPORT.readFile(new Blob([JSON.stringify(data)]), data.scope);
        return imported.pinned.find(row => row.id === ${JSON.stringify(first.id)}).meta.sessionResult;
      })()`);
      assert.deepEqual(exported, legacy);
      await click(retry);
      await advance(0);
      await advance(1);
      assert.equal((await rows())[1].meta.sessionResult.condition, condition);
      await evaluate('void (window.metaphorPeer = window.open(location.pathname, "_blank"))', true);
      await waitFor(() => evaluate('Boolean(window.metaphorPeer?.DEBATE_DISCUSSION_ROOM)'));
      await click(pinned, peer);
      await click(retry, peer);
      for (let i = 0; i < 3; i++) await advance(i, peer);
      await waitFor(async () => (await rows())[1].meta.sessionResult.completedAt !== legacy.completedAt);
      const peerResult = (await rows())[1].meta.sessionResult;
      assert.equal(peerResult.condition, condition);
      await checkOral(2);
      await advance(2);
      await waitFor(async () => (await rows())[1].meta.sessionResult.completedAt !== peerResult.completedAt);
      const retried = (await rows())[1].meta.sessionResult;
      assert.equal(retried.condition, condition);
      assert.deepEqual((await rows(true)).find(row => row.id === first.id).meta.sessionResult, retried);
      for (const doc of ["document", peer]) {
        assert.equal(await evaluate(`${doc}.querySelector(".metaphor-kept-condition").textContent`), "成立條件 · " + condition);
      }
      assert.equal((await rows()).length, before + 2);
      await evaluate("window.metaphorPeer.close()");
      await click('[data-history-index][data-history-key="' + encodeURIComponent(second.id) + '"]');
      assert.equal(await phase(), "3");
      assert.ok(await evaluate('document.querySelector(".metaphor-kept-condition").hidden'));
      await evaluate('document.querySelectorAll(\'#cardGrid [data-generic-result-lock][aria-pressed="false"]:not(:disabled)\').forEach(button => button.click())');
      const replayBeforeNew = (await rows()).map(row => row.id);
      await click("[data-metaphor-new]");
      await waitFor(async () => await phase() === "0" && await evaluate('document.body.dataset.discussionScreen === "round" && document.querySelector("#tabletopPlay").checkVisibility()') && (await rows()).length === replayBeforeNew.length + 1);
      const afterNew = await rows();
      assert.ok(!replayBeforeNew.includes(afterNew[0].id));
      assert.deepEqual(afterNew.slice(1).map(row => row.id), replayBeforeNew);
      assert.deepEqual(afterNew[0].cards, second.cards);
      assert.equal(afterNew[0].meta.metaphorVariant, variant);
      assert.ok(!afterNew[0].meta.sessionResult);
      await checkOral(0);
      assert.ok(await evaluate('document.querySelector(".metaphor-kept-condition").hidden'));
      console.log(`隱喻抽下一句 ${width}px：無輸入欄、單擊開新局、沿用牌型、舊紀錄保留通過。`);
    }
    await draw();
    await waitFor(async () => !(await rows())[0]?.meta?.sessionResult);
    const fresh = (await rows())[0];
    await go();
    await click('[data-history-index][data-history-key="' + encodeURIComponent(fresh.id) + '"]');
    assert.equal(await phase(), "0");
    await evaluate(`window.metaphorTestSetItem = Storage.prototype.setItem; Storage.prototype.setItem = function(key, value) {
      if (key === "debatevision-draw-history") throw new DOMException("測試空間不足", "QuotaExceededError");
      return window.metaphorTestSetItem.call(this, key, value);
    }`);
    for (let i = 0; i < 3; i++) await advance(i);
    await waitFor(() => evaluate('document.querySelector(".metaphor-save-status").textContent.includes("僅保留在這個分頁")'));
    assert.ok(!(await rows())[0].meta?.sessionResult);
    console.log("隱喻成果通過：手機與桌機口頭推敲、同牌兩局延後寫入、舊文字唯讀回放、最近與釘選、備份讀回、兩頁重試和空間不足。");
    return [];
  } finally {
    await evaluate("window.releaseMetaphorTestLock?.(); window.metaphorPeer?.close(); if (window.metaphorTestSetItem) Storage.prototype.setItem = window.metaphorTestSetItem");
    await cdp.call("Emulation.setEmulatedMedia", { features: [] });
  }
}
