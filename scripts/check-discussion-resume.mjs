import assert from "node:assert/strict";

export async function checkDiscussionResume({ cdp, evaluate, waitFor, origin }) {
  const ready = () => evaluate('document.readyState === "complete" && Boolean(window.DEBATE_DISCUSSION_ROOM)');
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`, true);
  const type = (selector, value) => evaluate(`(() => { const f = document.querySelector(${JSON.stringify(selector)});
    f.value = ${JSON.stringify(value)}; f.dispatchEvent(new Event("input", {bubbles:true})); })()`);
  const read = (selector, prop = "textContent") => evaluate(`document.querySelector(${JSON.stringify(selector)})?.[${JSON.stringify(prop)}]`);
  async function reload() {
    const origin = await evaluate("performance.timeOrigin");
    await cdp.call("Page.reload", { ignoreCache: true });
    await waitFor(async () => await ready() && await evaluate("performance.timeOrigin") !== origin, 12000);
  }
  await cdp.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  const layoutIssues = [];
  for (const width of [390, 560, 561, 1280]) {
    await cdp.call("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width <= 560 });
    for (const mode of ["item-survival", "metaphor-compass", "importance-duel"]) {
      await cdp.call("Page.navigate", { url: `${origin}/website/play/${mode}/` });
      await waitFor(ready, 12000);
      await click('[data-discussion-link="setup"]');
      await click("[data-scene-draw]");
      await waitFor(() => evaluate('document.body.dataset.discussionScreen === "round" && Boolean(document.querySelector("#cardGrid .battle-card"))'));
      const layout = await evaluate(`(() => {
        const result = document.querySelector(".round-result"), desk = document.querySelector(".discussion-desk");
        const cards = result.getBoundingClientRect(), advice = desk.getBoundingClientRect();
        return {above:cards.bottom <= advice.top + 1,
          leadsLeft:cards.right <= advice.left + 1 && cards.top <= advice.top + 1 && cards.width >= advice.width,
          domOrder:Boolean(result.compareDocumentPosition(desk) & Node.DOCUMENT_POSITION_FOLLOWING),
          visible:result.checkVisibility() && desk.checkVisibility()};
      })()`);
      console.log(`結果先於建議 ${mode} ${width}px：${JSON.stringify(layout)}`);
      if (!layout.visible || !layout.domOrder || !(layout.above || layout.leadsLeft)) layoutIssues.push(`${mode} ${width}px: result must precede discussion suggestions`);
    }
  }
  assert.deepEqual(layoutIssues, []);
  for (const width of [390, 1280]) {
    await cdp.call("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width === 390 });
    for (const scope of ["importance-duel", "metaphor-compass"]) {
      const duel = scope === "importance-duel";
      const key = "debatevision:discussion-draft:" + scope;
      const snapshot = () => evaluate(`JSON.parse(sessionStorage.getItem(${JSON.stringify(key)}))`);
      const rows = () => evaluate(`JSON.parse(localStorage.getItem("debatevision-draw-history") || "{}")[${JSON.stringify(scope)}] || []`);
      const phase = () => evaluate(`document.querySelector(".discussion-desk").dataset.${duel ? "duelPhase" : "metaphorPhase"}`);
      const cards = () => evaluate('[...document.querySelectorAll("#cardGrid .battle-card")].map(c => c.dataset.cardKey)');
      const notice = ".discussion-navigation + [role=status]";
      const next = duel ? "[data-duel-next]" : "[data-metaphor-next]";
      const textField = ".duel-custom-standard input";
      const checkOral = async () => assert.equal(await evaluate('document.querySelectorAll(".discussion-desk :is(input, textarea, [contenteditable=true])").length'), 0);
      const go = async () => { await cdp.call("Page.navigate", { url: origin + "/website/play/" + scope + "/" }); await waitFor(ready, 12000); };
      const draw = async () => {
        await click('[data-discussion-link="setup"]');
        await click("[data-scene-draw]");
        await waitFor(async () => await phase() === "0" && await evaluate('document.body.dataset.discussionScreen === "round"'));
      };
      async function enter(text) {
        if (duel) {
          await click(".duel-contexts button:nth-child(3)");
          await type(".duel-custom-context input", "山區停水");
          await click(".duel-standards button:nth-child(4)");
          await type(textField, text);
        }
        await click(next); await click(next);
        if (!duel) await checkOral();
      }
      await go();
      const before = (await rows()).length;
      await evaluate('void navigator.locks.request("debatevision-draw-history", () => new Promise(resolve => {window.releaseDraft = resolve}))');
      await waitFor(() => evaluate('typeof window.releaseDraft === "function"'));
      await draw();
      await enter("第一場");
      await evaluate('document.querySelectorAll(\'#cardGrid [data-generic-result-lock]:not(:disabled)[aria-pressed="false"]\').forEach(b=>b.click())');
      const originalCards = await cards();
      await draw();
      const writtenText = "第二場 <b>我的文字</b>";
      await enter(writtenText);
      assert.ok((await read(notice)).includes("正在建立"));
      await evaluate("window.releaseDraft()");
      await waitFor(async () => (await rows()).length === before + 2 && Boolean((await snapshot())?.id));
      const [current, earlier] = await rows();
      assert.notEqual(current.id, earlier.id);
      assert.deepEqual(await cards(), originalCards);
      assert.equal((await snapshot()).id, encodeURIComponent(current.id));
      const locks = (await snapshot()).locks;
      assert.ok(locks.length > 0);
      for (const size of [width === 390 ? 1280 : 390, width]) {
        await cdp.call("Emulation.setDeviceMetricsOverride", { width: size, height: 844, deviceScaleFactor: 1, mobile: size === 390 });
        await waitFor(async () => await evaluate("innerWidth") === size);
        assert.equal(await phase(), "2");
        if (duel) assert.equal(await read(textField, "value"), writtenText);
        else assert.deepEqual((await snapshot()).draft, {phase: 2, condition: ""});
      }
      // Simulate a draft saved before the spoken-only compass replaced the text field.
      if (!duel) await evaluate(`{ const s=JSON.parse(sessionStorage.getItem("${key}")); s.draft.condition=${JSON.stringify(writtenText)}; sessionStorage.setItem("${key}", JSON.stringify(s)); }`);
      await reload();
      assert.equal(await phase(), "2");
      if (duel) {
        assert.equal(await read(textField, "value"), writtenText);
        assert.equal(await read(".duel-custom-context input", "value"), "山區停水");
      } else {
        await checkOral();
        await click("[data-metaphor-back]");
        await click(next);
        assert.deepEqual((await snapshot()).draft, {phase: 2, condition: writtenText});
      }
      assert.deepEqual(await cards(), originalCards);
      assert.deepEqual(await evaluate('[...document.querySelectorAll(\'#cardGrid [data-generic-result-lock][aria-pressed="true"]\')].map(b=>b.dataset.genericResultLock)'), locks);
      await evaluate('void(window.draftPeer=window.open(location.pathname, "_blank"))', true);
      try {
        await waitFor(() => evaluate("Boolean(window.draftPeer?.DEBATE_DISCUSSION_ROOM)"));
        assert.equal(await evaluate("draftPeer.document.body.dataset.discussionScreen"), "setup");
        await evaluate("draftPeer.location.reload()");
        await waitFor(() => evaluate('Boolean(draftPeer.DEBATE_DISCUSSION_ROOM) && draftPeer.performance.getEntriesByType("navigation")[0]?.type === "reload"'));
        assert.equal(await evaluate("draftPeer.document.body.dataset.discussionScreen"), "setup");
      } finally { await evaluate("window.draftPeer?.close()"); }
      await click(next);
      if (duel) await click(".duel-verdicts button:nth-child(2)");
      await waitFor(async () => Boolean((await rows())[0].meta?.sessionResult));
      const result = (await rows())[0].meta.sessionResult;
      if (!duel) assert.equal(result.condition, writtenText);
      await click(duel ? next : "[data-metaphor-retry]");
      await enter("同場重試中");
      await reload();
      if (duel) assert.equal(await read(textField, "value"), "同場重試中");
      else {
        await checkOral();
        assert.equal(await phase(), "2");
        assert.deepEqual((await snapshot()).draft, {phase: 2, condition: ""});
        assert.ok((await read(".metaphor-kept-condition")).includes(writtenText));
      }
      const historyRow = '[data-history-index][data-history-key="' + encodeURIComponent(current.id) + '"]';
      await click(historyRow);
      assert.equal(await phase(), duel ? "4" : "3");
      assert.ok((await read(duel ? ".duel-outcome" : ".metaphor-kept-condition")).includes(writtenText));
      assert.deepEqual((await rows())[0].meta.sessionResult, result);
      assert.equal((await rows()).length, before + 2);
      await click('[data-history-index][data-history-key="' + encodeURIComponent(earlier.id) + '"]');
      assert.equal(await phase(), "0");
      if (duel) assert.equal(await read(textField, "value"), "");
      else assert.ok(await read(".metaphor-kept-condition", "hidden"));
      await enter("測試拒絕");
      const alteration = width === 390 ? 's.cards[0]="wrong-card"' : 's.version=99';
      await evaluate(`{ const s=JSON.parse(sessionStorage.getItem("${key}")); ${alteration}; sessionStorage.setItem("${key}",JSON.stringify(s)); }`);
      await reload();
      assert.ok((await read(notice)).includes("未能還原"));
      if (duel) assert.ok(await read(textField, "value") !== "測試拒絕");
      else assert.notEqual(await phase(), "2", "拒絕錯牌或錯版的草稿後，不應接續舊的討論步驟");
      await click(historyRow);
      await click(duel ? next : "[data-metaphor-retry]");
      await enter("檢查欄位長度");
      await evaluate(`{ const s=JSON.parse(sessionStorage.getItem("${key}")); s.draft.${duel ? "customStandard" : "condition"}="字".repeat(${duel ? 41 : 81}); sessionStorage.setItem("${key}", JSON.stringify(s)); }`);
      await reload();
      assert.ok((await read(notice)).includes("未能還原"));
      await click(historyRow);
      await evaluate(`window.draftWrite=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
        if(k===${JSON.stringify(key)})throw new DOMException("測試草稿空間","QuotaExceededError");return window.draftWrite.call(this,k,v)}`);
      await click(duel ? next : "[data-metaphor-retry]");
      await enter("只在記憶體");
      assert.ok((await read(notice)).includes("無法保存"));
      assert.equal(await snapshot(), null);
      await evaluate("Storage.prototype.setItem=window.draftWrite");
      if (duel) await type(textField, "再試成功");
      else {
        await click("[data-metaphor-back]");
        assert.deepEqual((await snapshot()).draft, {phase: 1, condition: ""});
      }
      assert.equal(await read(notice), "");
      await evaluate('window.historyWrite=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==="debatevision-draw-history")throw new DOMException("測試本場空間","QuotaExceededError");return window.historyWrite.call(this,k,v)}');
      await draw();
      await waitFor(async () => (await read(notice)).includes("重新整理可能無法接回"));
      await evaluate("Storage.prototype.setItem=window.historyWrite");
      if (width === 390) {
        const id = (await snapshot()).id;
        await enter("儲存空間已恢復");
        await click(next);
        if (duel) await click(".duel-verdicts button:nth-child(1)");
        await waitFor(async () => Boolean((await rows()).find(row => encodeURIComponent(row.id) === id)?.meta?.sessionResult));
        assert.equal(await read(notice), "", "a durable completion should clear the pending draw warning in " + scope);
        await reload();
        assert.equal(await phase(), duel ? "4" : "3");
        if (duel) assert.ok((await read(".duel-outcome")).includes("儲存空間已恢復"));
        else {
          await checkOral();
          assert.ok(await read(".metaphor-kept-condition", "hidden"));
          assert.ok(!Object.hasOwn((await rows()).find(row => encodeURIComponent(row.id) === id).meta.sessionResult, "condition"));
        }
      } else {
        await reload();
        assert.ok((await read(notice)).includes("未能還原"));
        assert.equal(await evaluate("document.body.dataset.discussionScreen"), "setup");
      }
    }
  }
  await cdp.call("Emulation.setEmulatedMedia", { features: [] });
  console.log("對決與隱喻續玩通過：390/1280、同牌雙局延後寫入、場次與文字、鎖牌、另頁隔離、回放既有成果、版本或牌面變更、空間不足恢復。");
  return [];
}
