import assert from "node:assert/strict";

export async function checkDuelResults({ cdp, evaluate, waitFor, origin }) {
  const scope = "importance-duel";
  const key = "debatevision-draw-history";
  const url = origin + "/website/play/importance-duel/";
  const click = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`, true);
  const rows = (suffix = "") => evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(key + suffix)}) || "{}")["importance-duel"] || []`);
  const phase = () => evaluate('document.querySelector(".discussion-desk").dataset.duelPhase');
  const holdWrites = async () => {
    await evaluate(`delete window.releaseDuelTestLock; void navigator.locks.request("${key}", () => new Promise((resolve) => { window.releaseDuelTestLock = resolve; }))`);
    await waitFor(() => evaluate('typeof window.releaseDuelTestLock === "function"'));
  };
  const go = async () => {
    await cdp.call("Page.navigate", { url });
    await waitFor(() => evaluate('document.readyState === "complete" && Boolean(window.DEBATE_DISCUSSION_ROOM)'));
  };
  const draw = async () => {
    await click('[data-discussion-link="setup"]');
    await click("[data-scene-draw]");
    await waitFor(async () => await phase() === "0");
  };
  const decide = async (index) => {
    assert.ok(await evaluate('document.querySelector(".duel-verdicts").checkVisibility()'), "判定不應依賴逐位發言");
    await click(".duel-verdicts button:nth-child(" + (index + 1) + ")");
    assert.equal(await phase(), "4");
  };
  await cdp.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  try {
    for (const width of [390, 768, 1280]) {
      await cdp.call("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width <= 560 });
      await go();
      assert.deepEqual(await evaluate('[...window.DebateVisionMobileApi.selectedImportanceDecks]'), ["celebrities"], "新局預設應只抽名人牌池");
      const before = (await rows()).length;
      // Two genuine draws finish on screen before either can obtain its permanent round ID.
      await holdWrites();
      await draw();
      assert.deepEqual(await evaluate('[...document.querySelectorAll(".duel-stage .battle-card")].map(card=>card.dataset.deckId)'), ["celebrities", "celebrities"], "新局應為名人對名人");
      assert.equal(await evaluate('new Set([...document.querySelectorAll(".duel-stage .battle-card")].map(card=>card.dataset.cardKey)).size'), 2, "紅藍角應抽到不同名人");
      const prompt = () => evaluate('document.querySelector(".discussion-prompt").textContent');
      assert.match(await prompt(), /城市生活.+哪一方影響的人更多/);
      assert.equal(await evaluate('document.querySelector(".duel-comparison-settings").open'), false);
      assert.ok(await evaluate('document.querySelector(".duel-verdicts").checkVisibility()'));
      await click(".duel-comparison-settings > summary");
      assert.ok(await evaluate(`[...document.querySelectorAll(".duel-contexts button")].every(button => {
        const rect = button.getBoundingClientRect(); return button.checkVisibility() && rect.height >= 44 && rect.left >= 0 && rect.right <= innerWidth;
      })`));
      await click(".duel-standards button:nth-child(4)");
      const aspect = "效率 & <em>公平</em>";
      await evaluate(`(() => { const field = document.querySelector(".duel-custom-standard input"); field.value = ${JSON.stringify(aspect)}; field.dispatchEvent(new Event("input")); })()`);
      await decide(0);
      await click('[data-generic-result-lock="red"]');
      await click('[data-generic-result-lock="blue"]');
      assert.equal(await phase(), "4");
      await draw();
      assert.equal(await evaluate('document.querySelector(".duel-standard-fallback select").selectedIndex'), 0);
      await click(".duel-comparison-settings > summary");
      await click(".duel-contexts button:nth-child(2)");
      await click(".duel-standards button:nth-child(2)");
      await decide(1);
      assert.equal((await rows()).length, before);
      await evaluate("window.releaseDuelTestLock()");
      await waitFor(async () => (await rows()).slice(0, 2).every((entry) => entry.meta?.sessionResult) && (await rows()).length === before + 2);
      const [second, first] = await rows();
      assert.deepEqual(first.cards.map((card) => card.name), second.cards.map((card) => card.name));
      assert.deepEqual([first.meta.sessionResult.verdict, first.meta.sessionResult.aspect], ["red", aspect]);
      assert.deepEqual([second.meta.sessionResult.verdict, second.meta.sessionResult.aspect], ["blue", "迫切程度"]);
      assert.deepEqual([first.meta.sessionResult.context, second.meta.sessionResult.context], ["城市生活", "救援現場"]);
      await click('[data-history-pin-index="1"]');
      await waitFor(async () => (await rows("-pinned")).some((entry) => entry.id === first.id));
      const summaries = () => evaluate(`[...document.querySelectorAll('[data-history-key="${encodeURIComponent(first.id)}"] .history-outcome')].map(node => [node.textContent, node.childElementCount])`);
      assert.deepEqual(await summaries(), Array(2).fill(["對決完成 · 紅角勝出 · 城市生活 · " + aspect, 0]));
      await go();
      await click('[data-discussion-link="history"]');
      await click('[data-pinned-history-index][data-history-key="' + encodeURIComponent(first.id) + '"]');
      await waitFor(async () => await phase() === "4");
      assert.equal(await evaluate('document.querySelector(".duel-turn-title").textContent'), "紅角勝出");
      assert.ok(await evaluate(`document.querySelector(".duel-outcome").textContent.includes(${JSON.stringify(aspect)})`));
      assert.match(await prompt(), /城市生活/);
      await click("[data-duel-retry]");
      assert.equal(await phase(), "0");
      await click(".duel-speaking-guide > summary");
      await click("[data-duel-next]");
      if (!await evaluate('document.querySelector(".duel-comparison-settings").open')) await click(".duel-comparison-settings > summary");
      await click(".duel-contexts button:nth-child(3)");
      assert.equal(await phase(), "0");
      assert.match(await prompt(), /口頭約定/);
      await click("[data-duel-next]");
      assert.equal(await phase(), "1");
      const setting = "市區 <em>停電</em>";
      await evaluate(`(() => { const field = document.querySelector(".duel-custom-context input"); field.value = ${JSON.stringify(setting)}; field.dispatchEvent(new Event("input")); })()`);
      assert.equal(await phase(), "0");
      assert.equal((await rows()).find((row) => row.id === first.id).meta.sessionResult.context, "城市生活");
      await holdWrites();
      await decide(2);
      await click('[data-pinned-history-index][data-history-key="' + encodeURIComponent(first.id) + '"]');
      assert.ok(await evaluate('document.querySelector(".duel-outcome").textContent.includes("更多理由")'));
      await evaluate("window.releaseDuelTestLock()");
      await waitFor(async () => (await rows("-pinned")).find((entry) => entry.id === first.id)?.meta.sessionResult.verdict === "more-reasons");
      await waitFor(async () => (await summaries()).every(([text]) => text.includes("暫不分勝負")));
      assert.deepEqual(await summaries(), Array(2).fill(["對決完成 · 暫不分勝負 · " + setting + " · " + aspect, 0]));
      assert.equal((await rows()).find((entry) => entry.id === first.id).meta.sessionResult.verdict, "more-reasons");
      assert.equal((await rows()).length, before + 2);
      await click('[data-history-index][data-history-key="' + encodeURIComponent(second.id) + '"]');
      assert.equal(await evaluate('document.querySelector(".duel-turn-title").textContent'), "藍角勝出");
      assert.match(await prompt(), /救援現場/);
      // Existing backups and older installations have no context field.
      await evaluate(`(async () => { const api = window.DebateVisionMobileApi; const key = ${JSON.stringify(encodeURIComponent(second.id))}; const {context, ...legacy} = api.getSessionResult(key); await api.updateSessionResult(key, legacy); })()`);
      await go();
      await click('[data-discussion-link="history"]');
      await click('[data-history-index][data-history-key="' + encodeURIComponent(second.id) + '"]');
      assert.match(await prompt(), /自由比較/);
      await click('[data-history-index][data-history-key="' + encodeURIComponent(first.id) + '"]');
      assert.ok((await prompt()).includes(setting));
      assert.equal(await evaluate('document.querySelector(".discussion-prompt").childElementCount'), 0);
      assert.ok(await evaluate('document.querySelector(".duel-outcome").textContent.includes("更多理由")'));
    }
    await draw();
    await waitFor(async () => !(await rows())[0]?.meta?.sessionResult);
    await evaluate(`window.originalDuelTestSetItem = Storage.prototype.setItem; Storage.prototype.setItem = function(k,v) {
      if (k === "${key}") throw new DOMException("測試儲存額度", "QuotaExceededError");
      return window.originalDuelTestSetItem.call(this,k,v);
    };`);
    await decide(1);
    await waitFor(() => evaluate('document.querySelector(".duel-save-status").textContent.includes("僅保留在這個分頁")'));
    assert.equal((await rows())[0].meta?.sessionResult, undefined);
    console.log("Chrome 對決結算通過：390/768/1280px、預設不同名人對名人、情境與面向、同牌延遲雙局、舊紀錄自由比較、釘選跨頁回放、同卡重辯與儲存失敗提示。");
    return [];
  } finally {
    await evaluate("if (window.originalDuelTestSetItem) Storage.prototype.setItem = window.originalDuelTestSetItem; window.releaseDuelTestLock?.()");
    await cdp.call("Emulation.setEmulatedMedia", { features: [] });
  }
}
