(() => {
  const api = window.DebateVisionMobileApi;
  if (api?.activeMode.id !== "sales-command") return;
  let portraits = {};
  let ideas;
  let current;
  let memory;
  let options;
  let currentRedraw;
  let nextCustomer;
  let temporaryLocks;
  let temporaryLocking = false;
  const prepared = new Map();

  function stockLocked(board) {
    const locks = board.querySelectorAll('[data-generic-result-lock^="product-"]');
    return locks.length === Number(api.drawCount.value) &&
      [...locks].every(lock => lock.getAttribute("aria-pressed") === "true");
  }

  function syncRedraw() {
    if (!currentRedraw?.isConnected) return;
    const label = `抽${Math.min(4, Number(api.drawCount.value) || 1)}件商品`;
    if (currentRedraw.textContent !== label) currentRedraw.textContent = label;
    const locked = stockLocked(current);
    currentRedraw.disabled = locked || document.querySelector("#drawButton").disabled;
    currentRedraw.title = locked ? "請先解鎖商品或調整數量" : "";
    currentRedraw.style.cursor = locked ? "not-allowed" : "";
  }

  function restoreTemporaryLocks(board) {
    if (!temporaryLocks || !board.isConnected) return;
    const slots = temporaryLocks.slots;
    temporaryLocks = undefined;
    for (const slot of slots) {
      const control = board.querySelector(`[data-generic-result-lock="${slot}"]`);
      if (control?.getAttribute("aria-pressed") === "true") control.click();
    }
  }

  function drawKeeping(board, slots, keepProduct = false) {
    const native = document.querySelector(api.isMobileAppView() ? "[data-mobile-draw]" : "#drawButton");
    if (!native || native.disabled) return;
    const changed = [];
    temporaryLocking = true;
    try {
      for (const slot of slots) {
        const control = board.querySelector(`[data-generic-result-lock="${slot}"]`);
        if (control?.getAttribute("aria-pressed") === "false") { control.click(); changed.push(slot); }
      }
    } finally { temporaryLocking = false; }
    temporaryLocks = {board, slots:changed, keepProduct};
    native.click();
    syncRedraw();
  }

  function portrait(board) {
    const card = board.querySelector('.is-challenge .battle-card');
    const art = card?.querySelector('.card-art');
    const entry = card && portraits[`${card.dataset.deckId}:${card.querySelector('h3').textContent}`];
    if (!art || !entry || board.dataset.salesVariant !== "target") return;
    let ready = prepared.get(entry.image);
    if (!ready) {
      ready = new Promise(resolve => {
        const image = new Image();
        image.onload = () => resolve(true);
        image.onerror = () => resolve(false);
        image.src = entry.image;
      });
      prepared.set(entry.image, ready);
    }
    ready.then(loaded => {
      if (!loaded || !art.isConnected) return;
      const x = entry.index % entry.columns, y = Math.floor(entry.index / entry.columns);
      art.style.backgroundImage = `url("${entry.image}")`;
      art.style.backgroundSize = `${entry.columns * 100}% ${entry.rows * 100}%`;
      art.style.backgroundPosition = `${entry.columns > 1 ? x / (entry.columns - 1) * 100 : 0}% ${entry.rows > 1 ? y / (entry.rows - 1) * 100 : 0}%`;
      art.classList.add("sales-customer-portrait");
      art.setAttribute("role", "img");
      art.setAttribute("aria-label", card.querySelector("h3").textContent);
    });
  }

  function ideaArt(board) {
    const card = board.querySelector('.is-challenge .battle-card');
    const art = card?.querySelector('.card-art');
    if (!art) return;
    art.classList.add("sales-idea-art");
    art.setAttribute("role", "img");
    art.setAttribute("aria-label", card.querySelector("h3").textContent);
    if (card.dataset.freeStory === "true") return;
    if (!ideas) {
      ideas = {};
      fetch("../assets/portraits/sales/ideas.json").then(response => response.ok ? response.json() : {})
        .then(value => { ideas = value; if (current?.dataset.salesVariant !== "target") ideaArt(current); }).catch(() => {});
    }
    const name = card.querySelector("h3").textContent;
    const entry = ideas[`${card.dataset.deckId}:${name}`] || ideas[`concepts:${name}`] || ideas[`needs:${name}`];
    if (!entry) return;
    let ready = prepared.get(entry.image);
    if (!ready) {
      ready = new Promise(resolve => {
        const image = new Image();
        image.onload = () => resolve(true);
        image.onerror = () => resolve(false);
        image.src = entry.image;
      });
      prepared.set(entry.image, ready);
    }
    ready.then(loaded => {
      if (!loaded || !art.isConnected) return;
      const x = entry.index % entry.columns, y = Math.floor(entry.index / entry.columns);
      art.style.backgroundImage = `url("${entry.image}")`;
      art.style.backgroundSize = `${entry.columns * 100}% ${entry.rows * 100}%`;
      art.style.backgroundPosition = `${entry.columns > 1 ? x / (entry.columns - 1) * 100 : 0}% ${entry.rows > 1 ? y / (entry.rows - 1) * 100 : 0}%`;
      art.classList.add("is-illustrated");
    });
  }

  function productShowcase(board, shelf, card, label) {
    shelf.querySelector(".sales-stock-tools strong").textContent = "下次抽選";
    shelf.querySelector(".sales-stock-count").setAttribute("aria-label", "下次商品數量");
    label.textContent = board.dataset.salesVariant === "supply" ? "顧客需求" : card.dataset.freeStory ? "故事靈感" : "故事價值";
    card.prepend(label);
    // Keep the native lock/unlock name, followed by the actual card title.
    for (const lock of board.querySelectorAll("[data-generic-result-lock]")) {
      const title = lock.closest(".battle-card").querySelector("h3");
      lock.id = "sales-lock-" + lock.dataset.genericResultLock;
      title.id = lock.id + "-name";
      lock.setAttribute("aria-labelledby", lock.id + " " + title.id);
    }
    const bridge = document.createElement("span");
    bridge.className = "sales-showcase-bridge";
    bridge.setAttribute("aria-hidden", "true");
    bridge.innerHTML = '<svg viewBox="0 0 100 32" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16h90M81 4l14 12-14 12"/></svg>';
    if (nextCustomer) shelf.querySelector(".sales-stock-reroll").before(nextCustomer);
    board.append(bridge);
  }

  function mount(board, history, practice) {
    current = board;
    restoreTemporaryLocks(board);
    const round = board.closest(".round-result");
    round.classList.add("sales-shop-layout");
    round.classList.toggle("sales-showcase", board.dataset.salesVariant !== "target");
    round.dataset.salesScene = board.dataset.salesVariant;
    if (!memory) {
      options = document.createElement("div");
      options.className = "sales-options";
      memory = document.createElement("details");
      memory.className = "sales-shop-memory";
      memory.innerHTML = '<summary><span aria-hidden="true">▤</span> 召回紀錄</summary>';
      memory.open = board.dataset.salesVariant !== "target" && matchMedia("(min-width: 960px)").matches;
      round.append(options, memory);
      memory.append(history);
    }
    const challenge = board.querySelector(".is-challenge");
    board.prepend(challenge);
    const card = challenge.querySelector(".battle-card");
    const freeStory = board.dataset.salesVariant === "story" &&
      (card.dataset.freeStory === "true" || ["無概念", "自由創作"].includes(card.querySelector("h3").textContent));
    if (freeStory) {
      card.dataset.freeStory = "true";
      card.querySelector("h3").textContent = "自由創作";
      card.querySelector(".generic-result-control")?.remove();
    }
    challenge.classList.add("sales-reception");
    challenge.dataset.salesScene = board.dataset.salesVariant;
    const label = challenge.querySelector(".sales-result-label");
    if (label && board.dataset.salesVariant === "target") label.textContent = "今日來客";
    const shelf = board.querySelector(".is-product");
    const tools = document.createElement("div");
    tools.className = "sales-stock-tools";
    tools.innerHTML = '<strong>下次抽選</strong><div class="sales-stock-count" role="group" aria-label="下次商品數量">' + [1,2,3,4].map(n => `<button type="button" data-sales-stock-count="${n}" aria-pressed="false">${n}</button>`).join("") + '</div><button type="button" class="sales-stock-reroll"></button>';
    const redraw = tools.querySelector(".sales-stock-reroll");
    currentRedraw = redraw;
    const count = Math.min(4, Number(api.drawCount.value) || 1);
    const countButtons = [...tools.querySelectorAll("[data-sales-stock-count]")];
    const setCount = value => {
      api.drawCount.value = String(value);
      for (const button of countButtons) button.setAttribute("aria-pressed", String(Number(button.dataset.salesStockCount) === value));
      redraw.textContent = `抽${value}件商品`;
      syncRedraw();
    };
    for (const button of countButtons) button.addEventListener("click", () => setCount(Number(button.dataset.salesStockCount)));
    setCount(count);
    redraw.addEventListener("click", () => {
      if (board !== current || stockLocked(board)) return;
      drawKeeping(board, freeStory ? [] : ["challenge"]);
    });
    shelf.prepend(tools);
    // A free story has no prompt to replace. Don't bind a draw that only duplicates the round.
    nextCustomer = null;
    if (!freeStory) {
      nextCustomer = document.createElement("button");
      nextCustomer.type = "button";
      nextCustomer.className = "sales-next-customer";
      nextCustomer.textContent = board.dataset.salesVariant === "target" ? "下一位顧客" : board.dataset.salesVariant === "story" ? "換靈感" : "換需求";
      nextCustomer.addEventListener("click", () => {
        const productSlots = [...board.querySelectorAll('[data-generic-result-lock^="product-"]')].map(control => control.dataset.genericResultLock);
        drawKeeping(board, productSlots, board.dataset.salesVariant !== "target");
      });
      challenge.append(nextCustomer);
    }
    const details = document.createElement("details");
    details.className = "sales-customer-detail";
    const summary = document.createElement("summary");
    summary.textContent = board.dataset.salesVariant === "target" ? "角色介紹" : board.dataset.salesVariant === "story" ? "翻閱線索" : "需求內容";
    const lore = challenge.querySelector(".card-lore");
    details.append(summary);
    if (lore) details.append(lore);
    options.replaceChildren(details, practice);
    if (board.dataset.salesVariant === "target") portrait(board);
    else {
      card.classList.add("sales-idea-sheet");
      card.addEventListener("click", event => {
        if (!event.target.closest("[data-generic-result-lock]")) event.stopPropagation();
      });
      productShowcase(board, shelf, card, label);
      ideaArt(board);
    }
  }
  window.DebateSalesShop = Object.freeze({
    mount,
    get temporaryLocking() { return temporaryLocking; },
    get keepingProduct() { return temporaryLocks?.keepProduct; }
  });
  new MutationObserver(() => {
    const busy = document.querySelector("#drawButton").disabled;
    if (!busy && temporaryLocks?.board === current) restoreTemporaryLocks(current);
    syncRedraw();
  }).observe(document.querySelector("#drawButton"), {attributes:true, attributeFilter:["disabled"]});
  new MutationObserver(() => {
    syncRedraw();
    if (nextCustomer?.isConnected) {
      nextCustomer.disabled = current.querySelector('[data-generic-result-lock="challenge"]')?.getAttribute("aria-pressed") === "true";
    }
  }).observe(document.querySelector("#cardGrid"), {subtree:true, attributes:true, attributeFilter:["aria-pressed"], childList:true});
  fetch("../assets/portraits/sales/portraits.json").then(response => response.ok ? response.json() : {})
    .then(value => { portraits = value; if (current) portrait(current); }).catch(() => {});
})();
