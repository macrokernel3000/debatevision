import assert from "node:assert/strict";

export async function checkExpeditionResults({ cdp, evaluate, waitFor, origin }) {
  const url = origin + "/website/play/item-survival/";
  const next = "[data-expedition-next]";
  const records = pinned => evaluate(`JSON.parse(localStorage.getItem("debatevision-draw-history${pinned ? "-pinned" : ""}") || "{}")["item-survival"] || []`);
  const phase = () => evaluate('document.querySelector(".discussion-desk")?.dataset.expeditionPhase');
  const name = () => evaluate('document.querySelector(".expedition-current-resource")?.textContent');
  const open = async () => {
    await cdp.call("Page.navigate", {url});
    await waitFor(() => evaluate('location.pathname.endsWith("/play/item-survival/") && !!window.DEBATE_DISCUSSION_ROOM && !!document.querySelector("[data-scene-draw]")'), 10000);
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
        if (variant === "battle" && await evaluate('Number(document.querySelector("[data-scene-count]").value) < 2')) await click('[data-scene-count-step="1"]');
        const oldId = (await records())[0]?.id;
        await click("[data-scene-draw]");
        await waitFor(async () => await phase() === "0");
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
        await click(".expedition-kit-choice");
        await click(next); await click(next);
        const selectedName = await name();
        // An identical hand saved later must not replace the exact unfinished round.
        const twin = await evaluate(`(async () => {
          const history = window.DEBATE_HISTORY_SERVICE.create();
          const original = history.entry("item-survival",${JSON.stringify(id)});
          const saved = await history.remember("item-survival",{...original, id:crypto.randomUUID()});
          return saved.id;
        })()`);
        await cdp.call("Page.reload");
        await waitFor(async () => await phase() === "2");
        assert.equal(await name(),selectedName);
        await click(next); await click(next);
        if (variant === "battle") {
          await click(".expedition-teams button:nth-child(2)");
          assert.ok(await evaluate('document.querySelector(".expedition-outcome").hidden && document.querySelector(".expedition-team-kit button").checkVisibility()'));
          const allowed = await evaluate('[...document.querySelectorAll(".expedition-team-kit button")].map(b=>b.textContent)');
          assert.deepEqual(allowed, await evaluate('[...document.querySelectorAll(".survival-group-card:nth-child(2) .battle-card h3")].map(e=>e.textContent.trim())'));
          await click(".expedition-team-kit button");
        }
        const equipment = await name();
        await waitFor(async () => (await records()).find(r=>r.id === entry.id)?.meta?.sessionResult?.kind === "expedition");
        const result = (await records()).find(r=>r.id === entry.id).meta.sessionResult;
        assert.equal(result.team,variant === "battle" ? 2 : null);
        assert.equal(result.variant,variant);
        assert.deepEqual((await records(true)).find(r=>r.id === entry.id).meta.sessionResult,result);
        assert.equal((await records()).find(r=>r.id === twin).meta?.sessionResult,undefined);
        await click(next);
        assert.equal(await phase(),"0");
        await replay(id,true);
        assert.equal(await phase(),"4");
        assert.equal(await name(),equipment);
        await replay(twin);
        assert.equal(await phase(),"0");
        assert.equal(await name(),"");
        await replay(id);
        assert.equal(await phase(),"4");
        if (variant === "battle") {
          // A second page changes the same saved round. Both use the normal history service.
          await evaluate(`new Promise(resolve => { const peer = document.createElement("iframe");
            peer.hidden = true; peer.onload = resolve.bind(null,true); peer.src = ${JSON.stringify(url)};
            document.body.append(peer); window.expeditionPeer = peer; })`);
          await evaluate(`window.expeditionPeer.contentWindow.DebateVisionMobileApi.updateSessionResult(${JSON.stringify(id)},
            ${JSON.stringify({...result,team:1,equipmentSlot:0})})`);
          await waitFor(async () => await name() === selectedName);
          await evaluate('window.expeditionPeer.remove()');
        }
      }
    }
    const prior = (await records())[0].id;
    await open();
    await click('[data-scene-variant="survival"]');
    await evaluate('new Promise(ready => navigator.locks.request("debatevision-draw-history", () => new Promise(release => { window.releaseTripLock = release; ready(true); })))');
    await click("[data-scene-draw]");
    await waitFor(async () => await phase() === "0");
    await click(".expedition-kit-choice");
    for (let step = 0; step < 4; step++) await click(next);
    await click('[data-discussion-link="history"]');
    await click(`[data-history-key="${prior}"][data-history-index] .history-item-head > strong`);
    await waitFor(() => evaluate('document.body.dataset.discussionScreen === "round"'));
    await evaluate("window.releaseTripLock()");
    await waitFor(async () => (await records())[0].id !== prior && (await records())[0].meta?.sessionResult?.kind === "expedition");
    assert.equal(await phase(),"0","延遲完成的另一局覆蓋回放");
    await click(".expedition-kit-choice");
    await evaluate('window.tripWrite = Storage.prototype.setItem; Storage.prototype.setItem = function(k,v){ if(k === "debatevision-draw-history") throw new DOMException("測試","QuotaExceededError"); return window.tripWrite.call(this,k,v) }');
    for (let step = 0; step < 4; step++) await click(next);
    if (await evaluate('document.querySelector(".expedition-teams")?.checkVisibility()')) await click(".expedition-teams button");
    await waitFor(() => evaluate('document.querySelector(".expedition-save-status").textContent.includes("這個分頁")'));
    assert.equal((await records()).find(r=>r.id === prior).meta?.sessionResult,undefined);
    console.log("異境冒險通過：390／1280、兩玩法、刷新與同牌不同場、隊伍裝備、最近／釘選、跨頁、延遲寫入與儲存失敗。");
    return [];
  } catch (error) {
    const page = await evaluate('({url:location.pathname,ready:document.readyState,screen:document.body?.dataset.discussionScreen,phase:document.querySelector(".discussion-desk")?.dataset.expeditionPhase})');
    throw new Error(error.message + " " + JSON.stringify(page) + " " + cdp.exceptions.join(" "));
  } finally {
    await evaluate('window.expeditionPeer?.remove(); window.releaseTripLock?.(); if(window.tripWrite) Storage.prototype.setItem = window.tripWrite');
    await cdp.call("Emulation.setEmulatedMedia", {features:[]});
  }
}
