import assert from "node:assert/strict";

export async function checkSalesScenes({cdp,evaluate,waitFor,origin}) {
  let checkpoint;
  const click = async selector => {
    const point = await evaluate(`(() => {
      const target = document.querySelector(${JSON.stringify(selector)});
      if (!target?.checkVisibility() || target.disabled) return null;
      const initial = target.getBoundingClientRect();
      if (initial.top < 84 || initial.bottom > innerHeight) target.scrollIntoView({block:"center",behavior:"instant"});
      const r = target.getBoundingClientRect(), x = r.left+r.width/2, y = r.top+r.height/2;
      const hit = document.elementFromPoint(x,y);
      return target.contains(hit) ? {x,y} : {blocked:hit?.outerHTML};
    })()`);
    assert.ok(point && !point.blocked, `場景按鈕無法實點：${checkpoint} ${selector} ${point?.blocked || ""}`);
    for (const type of ["mousePressed","mouseReleased"]) await cdp.call("Input.dispatchMouseEvent",{type,...point,button:"left",clickCount:1});
  };
  for (const width of [390,768,1280]) {
    await cdp.call("Emulation.setDeviceMetricsOverride",{width,height:width === 1280 ? 720 : 844,deviceScaleFactor:1,mobile:width < 710});
    await cdp.call("Page.navigate",{url:`${origin}/website/play/sales-command/`});
    await waitFor(() => evaluate('document.readyState === "complete" && Boolean(window.DebateSalesShop)'));
    for (const [variant,name,count] of [
      ["supply","陪伴",1],["supply","安全",2],["supply","美感",3],["supply","便利",4],
      ["story","歡樂",1],["story","榮譽",2],["story","友情",3],["story","成就",4],["story","自由創作",1],
    ]) {
      checkpoint = `${width}/${name}`;
      await click('[data-sales-screen-link="setup"]');
      await click(`[data-scene-variant="${variant}"]`);
      await evaluate(`(() => {
        const api = window.DebateVisionMobileApi, free = ${JSON.stringify(name)} === "自由創作";
        for (const lock of document.querySelectorAll('[data-generic-result-lock][aria-pressed="true"]')) lock.click();
        api.salesNoConcept = free;
        const deck = ${JSON.stringify(variant)} === "supply" ? "needs" : "concepts";
        const selected = api.selectedKeysForDeck(deck); selected.clear();
        const card = window.DEBATE_DECKS[deck].cards.find(card => card.name === ${JSON.stringify(name)});
        if (card) selected.add(api.cardKey({...card,deckId:deck}));
        api.resetDeckSelectionToDefault("items");
        if (card?.name === "歡樂") {
          const items = api.selectedKeysForDeck("items");
          items.clear();
          const lamp = window.DEBATE_DECKS.items.cards.find(item => item.name === "桌燈");
          items.add(api.cardKey({...lamp, deckId:"items"}));
        }
        api.drawCount.value = String(${count});
        api.renderAll();
        window.previousSalesScene = document.querySelector(".sales-shop-counter");
      })()`);
      await click('[data-scene-draw]');
      await waitFor(() => evaluate(`document.querySelector(".sales-shop-counter") !== window.previousSalesScene && document.querySelector(".sales-reception h3")?.textContent === ${JSON.stringify(name)} && !document.querySelector("#drawButton").disabled`));
      if (name !== "自由創作") await waitFor(() => evaluate('document.querySelector(".sales-idea-art")?.classList.contains("is-illustrated")'));
      const scene = await evaluate(`(() => {
        const area = document.querySelector(".sales-reception"), art = area.querySelector(".card-art");
        return {variant:area.dataset.salesScene,
          labels:[".sales-idea-sheet .sales-result-label",".sales-customer-detail summary",".sales-next-customer"].map(s => document.querySelector(s)?.textContent ?? null),
          hidden:[...art.children].every(child=>getComputedStyle(child).display === "none"),mask:getComputedStyle(art).maskImage,
          position:art.style.backgroundPosition,direct:document.querySelector(".sales-desk").dataset.salesPhase === "0" && !document.querySelector(".sales-practice").open && !document.querySelector(".sales-counter-bell,.sales-verdict,.sales-receipt"),
          overflow:document.documentElement.scrollWidth > innerWidth + 1};
      })()`);
      assert.equal(scene.variant,variant); assert.ok(scene.direct);
      if (variant === "supply") assert.deepEqual(scene.labels, ["顧客需求", "需求內容", "換需求"]);
      if (name === "自由創作") {
        assert.deepEqual(scene.labels, ["故事靈感", "翻閱線索", null]);
        assert.ok(await evaluate('!document.querySelector(".sales-reception [data-generic-result-lock]")'), "自由創作沒有可鎖定的題目");
      }
      const aligned = () => evaluate(`(() => {
        const product = document.querySelector(".is-product .is-featured-product");
        const goods = document.querySelector(".is-product .sales-result-cards").getBoundingClientRect();
        const value = document.querySelector(".sales-idea-art").getBoundingClientRect();
        const bridge = document.querySelector(".sales-showcase-bridge").getBoundingClientRect();
        const swap = document.querySelector(".sales-stock-tools .sales-stock-count + .sales-next-customer")?.getBoundingClientRect();
        const reroll = document.querySelector(".sales-stock-tools .sales-stock-reroll").getBoundingClientRect();
        const practice = document.querySelector(".sales-practice > summary").getBoundingClientRect();
        const history = document.querySelector(".sales-shop-memory").getBoundingClientRect();
        const shelf = [...document.querySelectorAll(".is-product .battle-card")];
        const boxes = shelf.map(card => card.getBoundingClientRect());
        const available = node => {
          const r = node.getBoundingClientRect();
          return r.height >= 43 && r.width >= 43 && node.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
        };
        return goods.width > 0 && value.width > 0 && goods.top >= 0 && value.top >= 0 &&
          value.right <= bridge.left && bridge.right <= goods.left && goods.right <= innerWidth &&
          Math.min(goods.bottom,value.bottom) > Math.max(goods.top,value.top) &&
          reroll.top >= Math.max(goods.bottom,value.bottom) && reroll.bottom <= innerHeight &&
          (${name === "自由創作"} ? !swap : swap && Math.abs(swap.top-reroll.top) < 1 && swap.right <= reroll.left && reroll.left-swap.right <= 16) &&
          practice.bottom <= history.top && (innerWidth < 960 || (practice.bottom <= innerHeight && reroll.bottom+scrollY <= 800)) &&
          shelf.length === ${count} && shelf.every((card,i) => {
            const box = boxes[i], first = boxes[0];
            const choice = card.querySelector(".sales-feature-product"), lock = card.querySelector("[data-generic-result-lock]");
            const art = card.querySelector(".card-art").getBoundingClientRect();
            return Math.abs(first.width-box.width) < 1 && Math.abs(first.height-box.height) < 1 &&
              (i%2 ? box.left >= first.right : box.left === first.left) &&
              (i<2 ? box.top === first.top : box.top >= first.bottom) &&
              box.right <= goods.right && box.bottom <= goods.bottom && art.width >= 44 && art.height >= 44 &&
              choice.getBoundingClientRect().height >= box.height-3 && !card.querySelector("button button") &&
              choice.getAttribute("aria-pressed") === String(card === product) && choice.getAttribute("aria-label")?.includes(card.querySelector("h3").textContent) &&
              available(choice) && available(lock) && lock.getBoundingClientRect().right <= box.right;
          }) &&
          product.querySelector("h3").textContent === document.querySelector(".sales-current-product").textContent;
      })()`);
      assert.ok(await aligned(), checkpoint + " 左側題目、右側等大商品格和換牌按鈕必須同框");
      if (name === "歡樂") assert.equal(await evaluate('document.querySelector(".is-featured-product h3").textContent'),"桌燈");
      if (name === "安全") {
        await click(".sales-idea-sheet [data-generic-result-lock]");
        assert.ok(await evaluate('document.querySelector(".sales-next-customer").disabled'));
        await click(".sales-idea-sheet [data-generic-result-lock]");
      }
      if (name === "成就" || name === "便利") {
        await click(".is-product .battle-card:nth-child(4) [data-generic-result-lock]");
        assert.ok(await evaluate('document.querySelector(".is-product .battle-card:nth-child(4) [data-generic-result-lock]").getAttribute("aria-pressed") === "true"'));
        await click(".is-product .battle-card:nth-child(4) [data-generic-result-lock]");
        const next = await evaluate('document.querySelector(".is-product .battle-card:nth-child(3) h3").textContent');
        await click(".is-product .battle-card:nth-child(3) .sales-feature-product");
        assert.equal(await evaluate('document.querySelector(".is-featured-product h3").textContent'), next);
        assert.ok(await aligned(), checkpoint + " 切換主推後未同步");
      }
      assert.ok(scene.hidden,"原始emoji不得顯示"); assert.equal(scene.mask,"none"); assert.equal(scene.overflow,false);
      assert.ok(await evaluate('document.querySelector(".sales-customer-detail summary").getBoundingClientRect().top >= document.querySelector(".sales-reception .card-title").getBoundingClientRect().bottom'), "線索按鈕不可遮住概念標題");
      if (name === "成就") assert.equal(scene.position,"0% 0%","單張插畫不應出現NaN裁位");
      await click(".sales-customer-detail summary");
      assert.ok(await evaluate('document.querySelector(".sales-customer-detail .card-lore").checkVisibility()'));
      assert.ok(await evaluate('!document.body.classList.contains("has-desktop-card-detail")'), "翻閱線索不可誤開舊卡圖");
      assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth + 1'));
      await click(".sales-customer-detail summary");
      await click(".sales-practice > summary");
      await click("[data-sales-next]");
      assert.equal(await evaluate('document.querySelector(".sales-phase-title").textContent'),"顧客追問");
      assert.equal(await evaluate('document.activeElement.className'),"sales-phase-title");
      if (name === "便利" || name === "成就") {
        const chosen = await evaluate('document.querySelector(".is-featured-product h3").textContent');
        if (name === "成就") await click("[data-sales-next]");
        await click(".sales-practice > summary");
        await waitFor(() => evaluate('document.querySelector(".sales-desk").dataset.salesPhase === "0"'));
        assert.ok(await evaluate('!document.querySelector(".is-product .battle-card:not(.is-featured-product) .sales-feature-product").disabled'));
        assert.equal(await evaluate('document.querySelector(".is-featured-product h3").textContent'), chosen);
        await click(".sales-practice > summary");
        await click("[data-sales-next]");
      }
      await click("[data-sales-next]");
      assert.equal(await evaluate('document.querySelector(".sales-phase-title").textContent'),"回應顧慮");
      await click("[data-sales-next]");
      assert.equal(await evaluate('document.querySelector(".sales-phase-title").textContent'),"介紹商品");
      const relation = await evaluate('document.querySelector(".sales-current-product").previousElementSibling.textContent');
      assert.equal(relation, name + " → ", "推銷練習要先顯示需求或概念，再顯示商品");
      if (name === "自由創作") {
        const lock = '[data-generic-result-lock="product-0"]';
        const locked = () => evaluate('document.querySelector(".sales-stock-reroll").disabled');
        const recent = () => evaluate('JSON.parse(localStorage.getItem("debatevision-draw-history"))["sales-command"]');
        const item = await evaluate('document.querySelector(".is-product h3").textContent');
        await click(lock);
        assert.ok(await locked(), "自由創作唯一商品鎖定後不可重抽");
        await waitFor(async () => (await recent())[0]?.meta.salesLocks?.includes("product-0"));
        const before = (await recent()).map(row => row.id);
        // Dispatch directly to exercise the listener guard even though native clicks are disabled.
        assert.ok(await evaluate(`(() => {
          const board = document.querySelector(".sales-shop-counter");
          board.querySelector(".sales-stock-reroll").dispatchEvent(new MouseEvent("click", {bubbles:true}));
          return board.isConnected && !document.querySelector("#drawButton").disabled;
        })()`), "全鎖不應重新抽牌");
        assert.deepEqual((await recent()).map(row => row.id), before, "全鎖不應新增紀錄");
        await click(lock);
        assert.ok(!await locked(), "解鎖後可重抽");
        await click(lock);
        await click('[data-sales-stock-count="2"]');
        assert.ok(!await locked(), "鎖住原商品後仍可增加數量");
        await click(".sales-stock-reroll");
        await waitFor(() => evaluate('document.querySelectorAll(".is-product .battle-card").length === 2 && !document.querySelector("#drawButton").disabled'));
        assert.equal(await evaluate('document.querySelector(".is-product h3").textContent'), item);
        assert.ok(await evaluate('document.querySelector(\'[data-generic-result-lock="product-0"]\').getAttribute("aria-pressed") === "true"'));
        await waitFor(async () => (await recent())[0]?.id !== before[0]);
        const rows = await recent();
        assert.equal(rows[1].id, before[0], "改張數應只新增一局");
        assert.equal(rows[0].cards[0].name, "無概念", "自由創作保留舊資料名稱");
        assert.equal(rows[0].cards[1].name, item);
        await click(lock);
      }
      if (name === "成就" || name === "便利") {
        const before = await evaluate('document.querySelector(".is-featured-product h3").textContent');
        const replacement = variant === "supply" ? "安全" : "榮譽";
        await evaluate(`(() => {
          const api = window.DebateVisionMobileApi, deck = ${JSON.stringify(variant)} === "supply" ? "needs" : "concepts";
          const card = window.DEBATE_DECKS[deck].cards.find(item => item.name === ${JSON.stringify(replacement)});
          const selected = api.selectedKeysForDeck(deck);
          selected.clear();
          selected.add(api.cardKey({...card, deckId:deck}));
        })()`);
        await click(".sales-next-customer");
        await waitFor(() => evaluate(`document.querySelector(".sales-reception h3")?.textContent === ${JSON.stringify(replacement)} && !document.querySelector("#drawButton").disabled`));
        assert.equal(await evaluate('document.querySelector(".is-featured-product h3").textContent'), before, checkpoint + " 換題應保留主推");
        await waitFor(() => evaluate(`(() => {
          const row = JSON.parse(localStorage.getItem("debatevision-draw-history"))["sales-command"][0];
          return row.cards[0].name === ${JSON.stringify(replacement)} && row.meta.salesProductSlot === 2;
        })()`));
      }
    }
    console.log(`銷售場景 ${width}px：左情境右商品 1–4 件等大、桌燈與歡樂、主推切換、單張插畫、自由創作、無emoji、構圖與實點通過。`);
  }
}
