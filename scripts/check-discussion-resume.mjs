import assert from "node:assert/strict";

export async function checkDiscussionResume(context) {
  let checkpoint = "open";
  try {
    return await runChecks(context, label => { checkpoint = label; });
  } catch (error) {
    const state = await context.evaluate(`(() => {
      const desk = document.querySelector(".discussion-desk");
      return { screen:document.body?.dataset.discussionScreen, phase:desk?.dataset.duelPhase ?? desk?.dataset.metaphorPhase,
        ready:document.readyState, notice:document.querySelector(".discussion-navigation + [role=status]")?.textContent };
    })()`).catch(() => null);
    throw new Error(`${error.message} checkpoint=${checkpoint} ${JSON.stringify(state)}`, { cause:error });
  }
}

async function runChecks({ cdp, evaluate, waitFor, origin }, stage) {
  const ready = () => evaluate('document.readyState === "complete" && Boolean(window.DEBATE_DISCUSSION_ROOM)');
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`, true);
  // A native click can run a microtask between the grid and document listeners.
  // Calling element.click() inside evaluate misses that ordering.
  async function pointerClick(selector) {
    const point = await evaluate(`(() => {
      const button = document.querySelector(${JSON.stringify(selector)});
      if (!button?.checkVisibility() || button.disabled) return null;
      button.scrollIntoView({block:"center", behavior:"instant"});
      const rect = button.getBoundingClientRect(), x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
      return button.contains(document.elementFromPoint(x, y)) ? {x, y} : null;
    })()`);
    assert.ok(point, "無法點選 " + selector);
    for (const type of ["mousePressed", "mouseReleased"]) {
      await cdp.call("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount: 1 });
    }
  }
  const type = (selector, value) => evaluate(`(() => { const f = document.querySelector(${JSON.stringify(selector)});
    f.value = ${JSON.stringify(value)}; f.dispatchEvent(new Event("input", {bubbles:true})); })()`);
  const read = (selector, prop = "textContent") => evaluate(`document.querySelector(${JSON.stringify(selector)})?.[${JSON.stringify(prop)}]`);
  async function reload() {
    const { identifier } = await cdp.call("Page.addScriptToEvaluateOnNewDocument", {
      source: 'addEventListener("pageshow", () => requestAnimationFrame(() => requestAnimationFrame(() => { window.discussionPageReady = true; })), {once:true});'
    });
    try {
      await evaluate("window.discussionPageReady = false");
      await cdp.call("Page.reload", { ignoreCache: true });
      await waitFor(async () => await ready() && await evaluate("window.discussionPageReady === true"), 12000);
    } finally {
      await cdp.call("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    }
  }
  await cdp.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  const layoutIssues = [];
  for (const width of [390, 560, 561, 1280]) {
    await cdp.call("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width <= 560 });
    for (const mode of ["item-survival", "metaphor-compass", "importance-duel"]) {
      stage(`${width}/${mode}/layout`);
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
      const mark = label => stage(`${width}/${scope}/${label}`);
      mark("delayed-draw");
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
          if (!await evaluate('document.querySelector(".duel-comparison-settings").open')) await click(".duel-comparison-settings > summary");
          if (!await evaluate('document.querySelector(".duel-speaking-guide").open')) await click(".duel-speaking-guide > summary");
          await click(".duel-contexts button:nth-child(3)");
          await type(".duel-custom-context input", "山區停水");
          await click(".duel-standards button:nth-child(4)");
          await type(textField, text);
        }
        if (duel) { await click(next); await click(next); }
        else await click(".metaphor-turn .discussion-choices button:nth-child(3)");
        if (!duel) await checkOral();
      }
      await go();
      const before = (await rows()).length;
      await evaluate('void navigator.locks.request("debatevision-draw-history", () => new Promise(resolve => {window.releaseDraft = resolve}))');
      await waitFor(() => evaluate('typeof window.releaseDraft === "function"'));
      await draw();
      await enter("第一場");
      const unlocked = await evaluate(`[...document.querySelectorAll('#cardGrid [data-generic-result-lock]:not(:disabled)[aria-pressed="false"]')].map(b => b.dataset.genericResultLock)`);
      for (const slot of unlocked) await pointerClick(`#cardGrid [data-generic-result-lock="${slot}"]`);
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
      mark("resize-and-resume");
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
        await click(".metaphor-turn .discussion-choices button:nth-child(2)");
        await click(".metaphor-turn .discussion-choices button:nth-child(3)");
        assert.deepEqual((await snapshot()).draft, {phase: 2, condition: writtenText});
      }
      assert.deepEqual(await cards(), originalCards);
      assert.deepEqual(await evaluate('[...document.querySelectorAll(\'#cardGrid [data-generic-result-lock][aria-pressed="true"]\')].map(b=>b.dataset.genericResultLock)'), locks);
      mark("isolated-tab");
      await evaluate('void(window.draftPeer=window.open(location.pathname, "_blank"))', true);
      try {
        await waitFor(() => evaluate("Boolean(window.draftPeer?.DEBATE_DISCUSSION_ROOM)"));
        assert.equal(await evaluate("draftPeer.document.body.dataset.discussionScreen"), "setup");
        await evaluate("draftPeer.location.reload()");
        await waitFor(() => evaluate('Boolean(draftPeer.DEBATE_DISCUSSION_ROOM) && draftPeer.performance.getEntriesByType("navigation")[0]?.type === "reload"'));
        assert.equal(await evaluate("draftPeer.document.body.dataset.discussionScreen"), "setup");
      } finally { await evaluate("window.draftPeer?.close()"); }
      mark("retry-and-replay");
      await click(next);
      if (duel) await click(".duel-verdicts button:nth-child(2)");
      await waitFor(async () => Boolean((await rows())[0].meta?.sessionResult));
      const result = (await rows())[0].meta.sessionResult;
      if (!duel) assert.equal(result.condition, writtenText);
      await click(duel ? "[data-duel-retry]" : "[data-metaphor-retry]");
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
      const slot = duel ? "blue" : "suffix";
      mark("pin-completed");
      const selector = `#cardGrid [data-generic-result-lock="${slot}"]`;
      const locked = () => evaluate(`document.querySelector('${selector}').getAttribute("aria-pressed") === "true"`);
      const initial = await locked();
      assert.equal(initial, true, "同牌第二局應保留抽牌時的鎖");
      const earlierRow = '[data-history-index][data-history-key="' + encodeURIComponent(earlier.id) + '"]';
      const pinnedRow = '[data-pinned-history-index][data-history-key="' + encodeURIComponent(current.id) + '"]';
      const storedLock = expected => evaluate(`["", "-pinned"].every(suffix => {
        const items = JSON.parse(localStorage.getItem("debatevision-draw-history" + suffix))["${scope}"];
        return items.find(row => row.id === "${current.id}")?.meta?.discussionLocks?.includes("${slot}") === ${expected};
      })`);
      async function history() {
        if (width === 390) await pointerClick('[data-mobile-nav="history"]');
        else if (duel) await pointerClick('[data-discussion-link="history"]');
      }
      await history();
      await pointerClick(historyRow + " [data-history-pin-index]");
      await waitFor(() => evaluate(`Boolean(document.querySelector('${pinnedRow}'))`));
      await pointerClick(pinnedRow + " .history-item-head > strong");
      for (const expected of [!initial, initial]) {
        mark(expected ? "lock-and-reload" : "unlock-and-reload");
        await pointerClick(selector);
        assert.equal(await locked(), expected, `${scope} ${width} 鎖定按鈕未切換`);
        assert.equal((await snapshot()).locks.includes(slot), expected, `${scope} ${width} 最後一次點鎖未存入草稿`);
        await waitFor(() => storedLock(expected));
        await reload();
        assert.equal(await locked(), expected, `${scope} ${width} 重整後遺失最後一次鎖定狀態`);
        assert.equal((await snapshot()).id, encodeURIComponent(current.id));
        assert.equal(await phase(), duel ? "4" : "3");
        assert.deepEqual(await cards(), originalCards);
        // The two hands are identical. Only the round ID distinguishes their locks.
        mark(expected ? "replay-locked" : "replay-unlocked");
        await history();
        await pointerClick(earlierRow + " .history-item-head > strong");
        assert.equal((await snapshot()).id, encodeURIComponent(earlier.id));
        assert.equal(await locked(), initial, "第二局的鎖不應改動第一局");
        await history();
        await pointerClick(pinnedRow + " .history-item-head > strong");
        assert.equal((await snapshot()).id, encodeURIComponent(current.id));
        assert.equal(await locked(), expected, "釘選回放應保留第二局的鎖");
        assert.equal(await phase(), duel ? "4" : "3");
      }
      mark("lock-only-quota");
      await pointerClick(selector);
      await waitFor(() => storedLock(false));
      await evaluate(`window.historyWrite = Storage.prototype.setItem;
        Storage.prototype.setItem = function(k, v) {
          if (this === localStorage && ["debatevision-draw-history", "debatevision-draw-history-pinned"].includes(k))
            throw new DOMException("測試鎖定空間", "QuotaExceededError");
          return window.historyWrite.call(this, k, v);
        }`);
      try {
        await pointerClick(selector);
        await waitFor(async () => (await read(notice)).includes("鎖定狀態尚未儲存"));
        assert.ok(await locked() && (await snapshot()).locks.includes(slot));
        assert.ok(await storedLock(false), "寫入失敗時應只有草稿記住新鎖");
      } finally {
        await evaluate("Storage.prototype.setItem = window.historyWrite");
      }
      mark("lock-only-recovery");
      await reload();
      await waitFor(() => storedLock(true));
      assert.equal(await locked(), true);
      assert.equal(await read(notice), "");
      for (const row of [historyRow, pinnedRow]) {
        await history();
        await evaluate('window.beforeLockReplay = document.querySelector("#cardGrid .battle-card")');
        await pointerClick(row + " .history-item-head > strong");
        assert.ok(await evaluate('!window.beforeLockReplay.isConnected && !!document.querySelector("#cardGrid .battle-card")'), "回放應重新載入牌桌");
        assert.equal((await snapshot()).id, encodeURIComponent(current.id));
        assert.equal(await locked(), true, "重整補存後，最近與釘選回放都應保留鎖定");
      }
      mark("invalid-draft");
      await click(earlierRow);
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
      await click(duel ? "[data-duel-retry]" : "[data-metaphor-retry]");
      await enter("檢查欄位長度");
      await evaluate(`{ const s=JSON.parse(sessionStorage.getItem("${key}")); s.draft.${duel ? "customStandard" : "condition"}="字".repeat(${duel ? 41 : 81}); sessionStorage.setItem("${key}", JSON.stringify(s)); }`);
      await reload();
      assert.ok((await read(notice)).includes("未能還原"));
      await click(historyRow);
      mark("draft-quota");
      await evaluate(`window.draftWrite=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
        if(k===${JSON.stringify(key)})throw new DOMException("測試草稿空間","QuotaExceededError");return window.draftWrite.call(this,k,v)}`);
      await click(duel ? "[data-duel-retry]" : "[data-metaphor-retry]");
      await enter("只在記憶體");
      assert.ok((await read(notice)).includes("無法保存"));
      assert.equal(await snapshot(), null);
      await evaluate("Storage.prototype.setItem=window.draftWrite");
      if (duel) await type(textField, "再試成功");
      else {
        await click(".metaphor-turn .discussion-choices button:nth-child(2)");
        assert.deepEqual((await snapshot()).draft, {phase: 1, condition: ""});
      }
      assert.equal(await read(notice), "");
      mark("history-quota");
      await evaluate('window.historyWrite=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==="debatevision-draw-history")throw new DOMException("測試本場空間","QuotaExceededError");return window.historyWrite.call(this,k,v)}');
      await draw();
      await waitFor(async () => (await read(notice)).includes("重新整理可能無法接回"));
      // The draw callback also queues its initial lock snapshot. Keep quota blocked
      // until that write has settled, otherwise restoring storage can save this
      // round legitimately and invalidate the intentionally missing-round case.
      await evaluate('navigator.locks.request("debatevision-draw-history", () => true)');
      const failedId = (await snapshot()).id;
      assert.ok(!(await rows()).some(row => encodeURIComponent(row.id) === failedId), "quota case must keep the new round out of durable history");
      await evaluate("Storage.prototype.setItem=window.historyWrite");
      mark("history-recovery");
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
