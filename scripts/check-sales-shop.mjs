import assert from "node:assert/strict";

export async function checkSalesShop({cdp, evaluate, waitFor, origin}) {
  const click = async selector => {
    const point = await evaluate(`(() => {
      const target = document.querySelector(${JSON.stringify(selector)});
      if (!target?.checkVisibility() || target.disabled) return null;
      target.scrollIntoView({block:"center",behavior:"instant"});
      const rect = target.getBoundingClientRect(), x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
      return target.contains(document.elementFromPoint(x,y)) ? {x,y} : null;
    })()`);
    assert.ok(point, `店鋪按鈕無法實際點選：${selector}`);
    for (const type of ["mousePressed","mouseReleased"]) await cdp.call("Input.dispatchMouseEvent", {type,...point,button:"left",clickCount:1});
  };
  const lock = slot => `[data-generic-result-lock="${slot}"]`;
  const customer = () => evaluate('document.querySelector(".sales-reception h3").textContent');
  const stock = () => evaluate('[...document.querySelectorAll(".is-product h3")].map(node => node.textContent)');
  const redraw = async selector => {
    await waitFor(() => evaluate('JSON.stringify((JSON.parse(localStorage.getItem("debatevision-draw-history"))["sales-command"][0].meta.salesLocks || []).slice().sort()) === JSON.stringify([...document.querySelectorAll("[data-generic-result-lock][aria-pressed=true]")].map(button=>button.dataset.genericResultLock).sort())'));
    const previous = await evaluate('JSON.parse(localStorage.getItem("debatevision-draw-history"))["sales-command"][0]');
    await evaluate('window.salesShopPreviousBoard = document.querySelector(".sales-shop-counter")');
    await click(selector);
    await waitFor(() => evaluate('document.querySelector(".sales-shop-counter") !== window.salesShopPreviousBoard && !document.querySelector("#drawButton").disabled'));
    await waitFor(() => evaluate(`JSON.parse(localStorage.getItem("debatevision-draw-history"))["sales-command"][0].id !== ${JSON.stringify(previous.id)}`));
    const savedLocks = await evaluate(`JSON.parse(localStorage.getItem("debatevision-draw-history"))["sales-command"].find(row=>row.id===${JSON.stringify(previous.id)}).meta.salesLocks`);
    assert.deepEqual(savedLocks, previous.meta.salesLocks, "臨時保留不得改寫上一場的鎖頭紀錄");
  };
  for (const width of [390,768,1280]) {
    await cdp.call("Emulation.setDeviceMetricsOverride", {width,height:844,deviceScaleFactor:1,mobile:width < 710});
    await cdp.call("Page.navigate", {url:`${origin}/website/play/sales-command/`});
    await waitFor(() => evaluate('document.readyState === "complete" && Boolean(window.DEBATE_SALES_ROOM)'));
    await click('[data-sales-screen-link="setup"]');
    await click('[data-scene-variant="target"]');
    await evaluate('window.DebateVisionMobileApi.resetDeckSelectionToDefault("items"); window.DebateVisionMobileApi.resetDeckSelectionToDefault(window.DebateVisionMobileApi.salesAudienceDeck); window.DebateVisionMobileApi.drawCount.value = "1"; window.DebateVisionMobileApi.renderAll()');
    await evaluate('window.salesShopPreviousBoard = document.querySelector(".sales-shop-counter")');
    await click('[data-scene-draw]');
    await waitFor(() => evaluate('document.body.dataset.salesScreen === "round" && Boolean(document.querySelector(".sales-reception")) && document.querySelector(".sales-shop-counter") !== window.salesShopPreviousBoard && !document.querySelector("#drawButton").disabled'));
    await evaluate('[...document.querySelectorAll("[data-generic-result-lock][aria-pressed=true]")].forEach(button=>button.click())');
    const firstCustomer = await customer();
    for (const count of [1,2,3,4]) {
      await click(`[data-sales-stock-count="${count}"]`);
      await redraw(".sales-stock-reroll");
      assert.equal((await stock()).length, count);
      assert.equal(await customer(), firstCustomer, "重抽道具應留住顧客");
      assert.equal(await evaluate(`document.querySelector('${lock("challenge")}').getAttribute("aria-pressed")`), "false", "臨時保留不得變成永久鎖定");
    }
    await click(lock("product-0"));
    const kept = (await stock())[0];
    await redraw(".sales-stock-reroll");
    assert.equal((await stock())[0], kept);
    assert.equal(await evaluate(`document.querySelector('${lock("product-0")}').getAttribute("aria-pressed")`), "true");
    await click(lock("challenge"));
    assert.ok(await evaluate('document.querySelector(".sales-next-customer").disabled'), "鎖住顧客時不應換客");
    await click(lock("challenge"));
    const inventory = await stock();
    await redraw(".sales-next-customer");
    assert.deepEqual(await stock(), inventory, "換顧客不可更換貨架");
    assert.notEqual(await customer(), firstCustomer);
    assert.equal(await evaluate('document.querySelectorAll(".is-product [aria-pressed=true][data-generic-result-lock]").length'), 1);
    assert.ok(await evaluate('document.querySelector(".sales-reception").getBoundingClientRect().top < document.querySelector(".is-product").getBoundingClientRect().top'));
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), "店鋪不得橫向爆版");
    assert.ok(await evaluate('[...document.querySelectorAll(".is-product .battle-card")].every(card=>card.querySelector("h3").getBoundingClientRect().bottom <= card.querySelector(".sales-feature-product").getBoundingClientRect().top + 1)'), "商品名稱不得被主推按鈕遮住");
    if (!await evaluate('document.querySelector(".sales-shop-memory").open')) await click(".sales-shop-memory > summary");
    assert.ok(await evaluate('document.querySelector(".sales-history-compact") && document.querySelector(".history-pinned-column").hidden'));
    assert.ok(await evaluate('[...document.querySelectorAll(".history-recent-column .history-card-list span")].every(tag=>!tag.textContent.includes("：") && tag.dataset.historyDeck)'));
    assert.equal(await evaluate('document.querySelector(".history-recent-column .history-item-meta > span")'), null, "不應顯示玩法版本");
    assert.notEqual(await evaluate('getComputedStyle(document.querySelector(".history-recent-column [data-history-deck=items]")).backgroundColor'), await evaluate('getComputedStyle(document.querySelector(".history-recent-column [data-history-deck]:not([data-history-deck=items])")).backgroundColor'), "商品與角色應有不同色標");
    if (!await evaluate('document.querySelector(".history-recent-column [data-history-pin-index]").classList.contains("is-selected")')) await click(".history-recent-column [data-history-pin-index]");
    await waitFor(() => evaluate('document.querySelectorAll(".history-pinned-column [data-pinned-history-index]").length > 0'));
    await evaluate('document.querySelector(".sales-history-tabs").scrollIntoView({block:"center",behavior:"instant"})');
    const historyPosition = await evaluate('({scroll:scrollY,height:document.querySelector(".sales-history-compact").getBoundingClientRect().height})');
    await click('[data-history-page="pinned"]');
    assert.ok(await evaluate('document.querySelector(".history-recent-column").hidden && document.querySelector(".history-pinned-column").checkVisibility()'));
    assert.ok(Math.abs(await evaluate('scrollY') - historyPosition.scroll) < 2, "切換紀錄頁不應捲動畫面");
    assert.equal(await evaluate('document.querySelector(".sales-history-compact").getBoundingClientRect().height'), historyPosition.height);
    for (const type of ["keyDown","keyUp"]) await cdp.call("Input.dispatchKeyEvent", {type,key:"ArrowLeft",code:"ArrowLeft",windowsVirtualKeyCode:37});
    assert.equal(await evaluate('document.activeElement.dataset.historyPage'), "recent", "可用左右鍵切換紀錄頁");
    await waitFor(() => evaluate('document.querySelectorAll(".history-recent-column [data-history-index]").length > 1'));
    await click(".history-recent-column [data-history-index]:nth-child(2)");
    await waitFor(async () => await customer() === firstCustomer);
    assert.ok(await evaluate('document.querySelector(".sales-shop-memory").open'), "手動展開後回放仍要保留開啟狀態");
    assert.equal(await evaluate('document.querySelector(".sales-desk").dataset.salesPhase'), "0");
    await click(".sales-practice > summary");
    assert.ok(await evaluate('document.querySelector(".sales-product-shortcut p").textContent === "主推：" + document.querySelector(".sales-current-product").textContent'));
    await click("[data-sales-next]");
    assert.equal(await evaluate('document.activeElement.className'), "sales-phase-title");
    await click("[data-sales-back]");
    if (width === 1280) {
      const previous = await evaluate('JSON.parse(localStorage.getItem("debatevision-draw-history"))["sales-command"][0]');
      await evaluate('new Promise(ready => { navigator.locks.request("debatevision-draw-history", () => new Promise(release => { window.releaseShopHistoryWrite = release; ready(true); })); })');
      try {
        await evaluate('window.salesShopPreviousBoard = document.querySelector(".sales-shop-counter")');
        await click(".sales-stock-reroll");
        await waitFor(() => evaluate('document.querySelector(".sales-shop-counter") !== window.salesShopPreviousBoard'));
      } finally { await evaluate('window.releaseShopHistoryWrite()'); }
      await waitFor(() => evaluate(`JSON.parse(localStorage.getItem("debatevision-draw-history"))["sales-command"][0].id !== ${JSON.stringify(previous.id)}`));
      const savedLocks = await evaluate(`JSON.parse(localStorage.getItem("debatevision-draw-history"))["sales-command"].find(row=>row.id===${JSON.stringify(previous.id)}).meta.salesLocks`);
      assert.deepEqual(savedLocks, previous.meta.salesLocks, "延遲保存時也不可污染舊場鎖頭");
    }
    await click('[data-sales-screen-link="setup"]');
    await click('[data-scene-variant="supply"]');
    await evaluate('window.DebateVisionMobileApi.selectedKeysForDeck("needs").clear(); window.DebateVisionMobileApi.renderAll()');
    await click('[data-scene-draw]');
    await waitFor(() => evaluate('Boolean(document.querySelector(".scene-draw-status [data-pool-recovery]")) && !document.querySelector("#drawButton").disabled'));
    await click('.scene-draw-status [data-pool-recovery="choose"]');
    assert.ok(await evaluate(width < 710
      ? 'document.querySelector("#mobileSurvivalDashboard [data-mobile-edit-deck=needs]").checkVisibility()'
      : 'document.querySelector(".library-band").open && document.querySelector("#tokenCloud").checkVisibility()'), "可重新選擇不足的需求牌組");
    await click('.scene-draw-status [data-pool-recovery="reset"]');
    assert.equal(await evaluate('document.querySelector(".scene-draw-status [data-pool-recovery=reset]").textContent'), "再按一次確認");
    await click('.scene-draw-status [data-pool-recovery="reset"]');
    await waitFor(() => evaluate('!document.querySelector(".round-warning")'));
    await click('[data-scene-draw]');
    await waitFor(() => evaluate('document.querySelector(".sales-reception[data-sales-scene=supply] h3")?.checkVisibility() && document.querySelector(".is-featured-product h3")?.checkVisibility() && !document.querySelector("#drawButton").disabled'));
    assert.ok(await evaluate('[...document.querySelectorAll("#cardGrid .generic-result-control .mobile-result-lock:not(:disabled)")].every(button => !button.querySelector("b").checkVisibility() && button.getAttribute("aria-label"))'), "鎖頭只顯示圖示，仍保留無障礙名稱");
    console.log(`銷售店鋪 ${width}px：道具、鎖頭、召回及卡池不足的直接選牌／重置按鈕通過。`);
  }
}
