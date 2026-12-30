import assert from "node:assert/strict";

export async function checkExpeditionResults({ cdp, evaluate, waitFor, origin }) {
  const url = origin + "/website/play/item-survival/";
  let checkpoint = "open";
  const { identifier: pageReadyScript } = await cdp.call("Page.addScriptToEvaluateOnNewDocument", {
    source: `window.expeditionPageReady = false;
      addEventListener("pageshow", () => requestAnimationFrame(() => requestAnimationFrame(() => {
        window.expeditionPageReady = true;
      })), {once:true});`
  });
  const records = pinned => evaluate(`JSON.parse(localStorage.getItem("debatevision-draw-history${pinned ? "-pinned" : ""}") || "{}")["item-survival"] || []`);
  const open = async () => {
    await evaluate('window.expeditionBeforeNavigation = true');
    await cdp.call("Page.navigate", {url});
    await waitFor(() => evaluate('!window.expeditionBeforeNavigation && document.readyState === "complete" && window.expeditionPageReady === true && location.pathname.endsWith("/play/item-survival/") && !!window.DEBATE_DISCUSSION_ROOM && !!document.querySelector("[data-scene-draw]")'), 10000);
  };
  const click = async selector => {
    const point = await evaluate(`(() => {
      const e = document.querySelector(${JSON.stringify(selector)});
      if (!e?.checkVisibility() || e.disabled) return null;
      e.scrollIntoView({block:"center",behavior:"instant"});
      const b = e.getBoundingClientRect(), x = b.left+b.width/2, y = b.top+b.height/2;
      return e.contains(document.elementFromPoint(x,y)) ? {x,y} : null;
    })()`);
    assert.ok(point, "無法點選 " + selector);
    for (const type of ["mousePressed","mouseReleased"]) await cdp.call("Input.dispatchMouseEvent", {type,...point,button:"left",clickCount:1});
  };
  await cdp.call("Emulation.setEmulatedMedia", {features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  try {
    for (const width of [390, 768, 1280]) {
      await cdp.call("Emulation.setDeviceMetricsOverride", {width,height:844,deviceScaleFactor:1,mobile:width === 390});
      for (const variant of ["survival","battle"]) {
        checkpoint = `${width}/${variant}/open`;
        await open();
        assert.equal(await evaluate('document.querySelector("#play-room h1").textContent.trim()'), "奇幻冒險");
        assert.ok(await evaluate('[...document.querySelectorAll("[data-scene-variant]")].every(button=>!button.querySelector("span"))'), "玩法按鈕不應再有裝飾符號");
        await click(`[data-scene-variant="${variant}"]`);
        assert.ok(await evaluate('(() => { const selected=document.querySelector(\'[data-scene-variant][aria-pressed="true"]\'), other=document.querySelector(\'[data-scene-variant][aria-pressed="false"]\'); return getComputedStyle(selected).backgroundColor === "rgb(255, 220, 128)" && getComputedStyle(other).backgroundColor === "rgb(20, 47, 40)"; })()'), "玩法按鈕應為金色選中、深綠未選，不能被共用樣式蓋回去");
        if (variant === "survival") {
          for (const deck of ["roles", "items"]) {
            const control = `[data-scene-survival-deck="${deck}"]`;
            if (!await evaluate(`document.querySelector('${control}').getAttribute("aria-pressed") === "true"`)) await click(control);
          }
          assert.ok(await evaluate('window.DebateVisionMobileApi.survivalDeckSelection.has("roles") && window.DebateVisionMobileApi.survivalDeckSelection.has("items")'));
          assert.ok(await evaluate('(() => { const count=document.querySelector(".scene-count-control"), decks=document.querySelector(".scene-survival-decks"); return count.closest(".scene-launch-controls") && count.getBoundingClientRect().top >= decks.getBoundingClientRect().bottom && count.querySelector("strong").textContent === "抽選數量"; })()'), "抽選數量應位於複選職業／工具下方");
          const selectedColor = await evaluate('getComputedStyle(document.querySelector(\'[data-scene-survival-deck="roles"]\')).backgroundColor');
          await click('[data-scene-survival-deck="roles"]');
          assert.notEqual(await evaluate('getComputedStyle(document.querySelector(\'[data-scene-survival-deck="roles"]\')).backgroundColor'), selectedColor, "複選狀態應有不同底色");
          await click('[data-scene-survival-deck="roles"]');
        }
        if (variant === "battle" && await evaluate('Number(document.querySelector("[data-scene-count]").value) < 2')) await click('[data-scene-count-step="1"]');
        const oldId = (await records())[0]?.id;
        checkpoint = `${width}/${variant}/draw`;
        await click("[data-scene-draw]");
        await waitFor(() => evaluate('Boolean(document.querySelector(".expedition-field")) && !document.querySelector("#drawButton").disabled'));
        await waitFor(async () => { const id = (await records())[0]?.id; return id && id !== oldId; });
        const entry = (await records())[0], id = encodeURIComponent(entry.id);
        assert.ok(await evaluate('document.querySelector(".history-panel").checkVisibility()'), "抽選後應直接顯示歷史，不必切換頁面");
        await click('.expedition-history-link');
        assert.ok(await evaluate('location.hash === "#adventure-history" && document.querySelector("#adventure-history").checkVisibility()'), "牌桌歷史捷徑應連到可見紀錄");
        const history = () => click(width === 390 ? '[data-mobile-nav="history"]' : '[data-discussion-link="history"]');
        const replay = async (id, pinned = false) => {
          checkpoint = `${width}/${variant}/replay-${pinned ? "pinned" : "recent"}`;
          await history();
          await evaluate('window.expeditionReplayBefore = document.querySelector(".expedition-field")');
          await click(`[data-${pinned ? "pinned-" : ""}history-index][data-history-key="${id}"] .history-item-head > strong`);
          await waitFor(() => evaluate('document.body.dataset.discussionScreen === "round" && document.querySelector(".expedition-field") !== window.expeditionReplayBefore'));
        };
        checkpoint = `${width}/${variant}/pin`;
        await history();
        await click(`[data-history-key="${id}"] [data-history-pin-index]`);
        await waitFor(() => evaluate(`Boolean(document.querySelector('[data-pinned-history-index][data-history-key="${id}"]'))`));
        checkpoint = `${width}/${variant}/initial-replay`;
        await evaluate('window.expeditionReplayBefore = document.querySelector(".expedition-field")');
        await click(`[data-history-index][data-history-key="${id}"] .history-item-head > strong`);
        await waitFor(() => evaluate('document.body.dataset.discussionScreen === "round" && document.querySelector(".expedition-field") !== window.expeditionReplayBefore'));
        const cards = await evaluate('[...document.querySelectorAll("#cardGrid .battle-card")].map(card=>card.dataset.cardKey)');
        assert.ok(cards.length > 1);
        assert.ok(await evaluate('!document.querySelector(".expedition-progress, .expedition-kit-choice, [data-expedition-next]")'), "抽完不應再要求逐階段操作");
        assert.equal((await records()).find(row=>row.id===entry.id).meta?.sessionResult, undefined);
        checkpoint = `${width}/${variant}/reload`;
        await evaluate("window.expeditionBeforeNavigation = true");
        await cdp.call("Page.reload");
        await waitFor(() => evaluate('!window.expeditionBeforeNavigation && document.readyState === "complete" && window.expeditionPageReady === true && document.body?.dataset.discussionScreen === "round" && Boolean(document.querySelector(".expedition-field"))'), 10000);
        assert.deepEqual(await evaluate('[...document.querySelectorAll("#cardGrid .battle-card")].map(card=>card.dataset.cardKey)'), cards);
        await replay(id,true);
        assert.deepEqual(await evaluate('[...document.querySelectorAll("#cardGrid .battle-card")].map(card=>card.dataset.cardKey)'), cards);
        assert.ok(await evaluate('!document.querySelector("[data-expedition-next]")'));
        const legacy = {version:1,kind:"expedition",completedAt:new Date().toISOString(),variant,equipmentSlot:0,team:variant === "battle" ? 1 : null};
        await evaluate(`window.DebateVisionMobileApi.updateSessionResult(${JSON.stringify(id)},${JSON.stringify(legacy)})`);
        await replay(id);
        assert.deepEqual(await evaluate(`window.DebateVisionMobileApi.getSessionResult(${JSON.stringify(id)})`),legacy,"舊出發紀錄應完整保留");

      }
    }
    console.log("奇幻冒險通過：390／768／1280、清楚複選與下方數量、抽後直接顯示歷史、兩玩法資源與最近／釘選回放及刷新還原。");
    return [];
  } catch (error) {
    const page = await evaluate('({url:location.pathname,ready:document.readyState,screen:document.body?.dataset.discussionScreen,phase:document.querySelector(".discussion-desk")?.dataset.expeditionPhase,pageShown:window.expeditionPageReady,previousDocument:window.expeditionBeforeNavigation,scrollY})');
    throw new Error(error.message + " checkpoint=" + checkpoint + " " + JSON.stringify(page) + " " + cdp.exceptions.join(" "));
  } finally {
    await cdp.call("Page.removeScriptToEvaluateOnNewDocument", {identifier:pageReadyScript});
    await evaluate('window.expeditionPeer?.remove(); window.releaseTripLock?.(); if(window.tripWrite) Storage.prototype.setItem = window.tripWrite');
    await cdp.call("Emulation.setEmulatedMedia", {features:[]});
  }
}
