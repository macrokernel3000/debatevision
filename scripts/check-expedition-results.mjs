import assert from "node:assert/strict";

export async function checkExpeditionResults({ cdp, evaluate, waitFor, origin }) {
  const url = origin + "/website/play/item-survival/";
  const records = pinned => evaluate(`JSON.parse(localStorage.getItem("debatevision-draw-history${pinned ? "-pinned" : ""}") || "{}")["item-survival"] || []`);
  const open = async () => {
    await evaluate('window.expeditionBeforeNavigation = true');
    await cdp.call("Page.navigate", {url});
    await waitFor(() => evaluate('!window.expeditionBeforeNavigation && document.readyState === "complete" && location.pathname.endsWith("/play/item-survival/") && !!window.DEBATE_DISCUSSION_ROOM && !!document.querySelector("[data-scene-draw]")'), 10000);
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
    for (const width of [390, 1280]) {
      await cdp.call("Emulation.setDeviceMetricsOverride", {width,height:844,deviceScaleFactor:1,mobile:width === 390});
      for (const variant of ["survival","battle"]) {
        await open();
        await click(`[data-scene-variant="${variant}"]`);
        if (variant === "survival") {
          for (const deck of ["roles", "items"]) {
            const control = `[data-scene-survival-deck="${deck}"]`;
            if (!await evaluate(`document.querySelector('${control}').getAttribute("aria-pressed") === "true"`)) await click(control);
          }
          assert.ok(await evaluate('window.DebateVisionMobileApi.survivalDeckSelection.has("roles") && window.DebateVisionMobileApi.survivalDeckSelection.has("items")'));
        }
        if (variant === "battle" && await evaluate('Number(document.querySelector("[data-scene-count]").value) < 2')) await click('[data-scene-count-step="1"]');
        const oldId = (await records())[0]?.id;
        await click("[data-scene-draw]");
        await waitFor(() => evaluate('Boolean(document.querySelector(".expedition-field")) && !document.querySelector("#drawButton").disabled'));
        await waitFor(async () => { const id = (await records())[0]?.id; return id && id !== oldId; });
        const entry = (await records())[0], id = encodeURIComponent(entry.id);
        const history = () => click(width === 390 ? '[data-mobile-nav="history"]' : '[data-discussion-link="history"]');
        const replay = async (id, pinned = false) => {
          await history();
          await click(`[data-${pinned ? "pinned-" : ""}history-index][data-history-key="${id}"] .history-item-head > strong`);
          await waitFor(() => evaluate('document.body.dataset.discussionScreen === "round"'));
        };
        await history();
        await click(`[data-history-key="${id}"] [data-history-pin-index]`);
        await waitFor(() => evaluate(`Boolean(document.querySelector('[data-pinned-history-index][data-history-key="${id}"]'))`));
        await click(`[data-history-index][data-history-key="${id}"] .history-item-head > strong`);
        await waitFor(() => evaluate('document.body.dataset.discussionScreen === "round"'));
        const cards = await evaluate('[...document.querySelectorAll("#cardGrid .battle-card")].map(card=>card.dataset.cardKey)');
        assert.ok(cards.length > 1);
        assert.ok(await evaluate('!document.querySelector(".expedition-progress, .expedition-kit-choice, [data-expedition-next]")'), "抽完不應再要求逐階段操作");
        assert.equal((await records()).find(row=>row.id===entry.id).meta?.sessionResult, undefined);
        await cdp.call("Page.reload");
        await waitFor(() => evaluate('document.body?.dataset.discussionScreen === "round" && Boolean(document.querySelector(".expedition-field"))'));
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
    console.log("異境求生通過：390／1280、兩玩法抽完即可使用全部資源、最近／釘選回放與刷新還原。");
    return [];
  } catch (error) {
    const page = await evaluate('({url:location.pathname,ready:document.readyState,screen:document.body?.dataset.discussionScreen,phase:document.querySelector(".discussion-desk")?.dataset.expeditionPhase})');
    throw new Error(error.message + " " + JSON.stringify(page) + " " + cdp.exceptions.join(" "));
  } finally {
    await evaluate('window.expeditionPeer?.remove(); window.releaseTripLock?.(); if(window.tripWrite) Storage.prototype.setItem = window.tripWrite');
    await cdp.call("Emulation.setEmulatedMedia", {features:[]});
  }
}
