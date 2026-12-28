(() => {
  const api = window.DebateVisionMobileApi;
  const desk = document.querySelector(".sales-desk");
  if (!desk || api?.activeMode.id !== "sales-command") return;

  const body = document.body;
  const grid = document.querySelector("#cardGrid");
  const practice = document.createElement("details");
  practice.className = "sales-practice";
  const summary = document.createElement("summary");
  summary.textContent = "推銷練習";
  practice.append(summary, desk);
  grid.closest(".round-result").append(practice);
  const navigation = document.querySelector(".sales-navigation");
  const controls = document.createElement("div");
  controls.className = "sales-room-controls";
  const banner = document.querySelector("#play-room");
  banner.before(controls);
  controls.append(banner, navigation, document.querySelector(".play-room-guide"));
  const historyPanel = document.querySelector(".history-panel");
  const emptyRound = historyPanel.querySelector(".room-empty-round");
  const historyShortcut = document.querySelector('[data-mobile-nav="history"]');
  const views = { setup: document.querySelector("#tabletopSetup"), round: document.querySelector("#tabletopPlay") };
  const heading = views.round.querySelector(".section-head");
  const timerDock = document.querySelector(".activity-room-tools");
  const timer = timerDock?.querySelector("#floatingTimer");
  const links = [...navigation.querySelectorAll("[data-sales-screen-link]")];
  const guides = new Map([...desk.querySelectorAll("[data-sales-guide]")].map(({ dataset }) => [dataset.salesGuide, dataset]));
  const picker = desk.querySelector("select");
  const productCopy = desk.querySelector(".sales-product-copy");
  const currentProduct = desk.querySelector(".sales-current-product");
  const productRelation = document.createElement("span");
  currentProduct.before(productRelation);
  const viewProducts = desk.querySelector(".sales-view-products");
  const dialogue = desk.querySelector(".sales-dialogue");
  const progress = [...desk.querySelectorAll(".sales-phase-list li")];
  const title = desk.querySelector(".sales-phase-title");
  const speaker = desk.querySelector(".sales-speaker");
  const prompt = desk.querySelector(".sales-phase-copy");
  const back = desk.querySelector("[data-sales-back]");
  const next = desk.querySelector("[data-sales-next]");
  const storageKey = "debatevision:sales-desk-v1";
  const rounds = new WeakMap();
  const productGallery = document.createElement("div");
  productGallery.className = "sales-product-gallery";
  productGallery.setAttribute("role", "group");
  productGallery.setAttribute("aria-label", "選擇主推商品");
  const productLabel = picker.closest("label");
  productLabel.before(productGallery);
  const productList = document.createElement("details");
  productList.className = "sales-product-list";
  const productSummary = document.createElement("summary");
  productSummary.textContent = "商品清單";
  productLabel.before(productList);
  productList.append(productSummary, productLabel);
  const hint = document.createElement("details");
  hint.className = "sales-round-hint";
  const hintSummary = document.createElement("summary");
  hintSummary.textContent = "需要靈感？";
  prompt.before(hint);
  hint.append(hintSummary, prompt);
  const phases = [
    { speaker: "推銷者", title: "介紹商品", prompt: "pitch", next: "換顧客追問 →" },
    { speaker: "顧客", title: "顧客追問", prompt: "question", next: "換推銷者回應 →" },
    { speaker: "推銷者", title: "回應顧慮", prompt: "reply", next: "交換角色，再試一次" }
  ];
  let screen = "setup";
  let board;
  let products = [];
  let guide;
  let phase = 0;
  let resume;
  let pendingLocks;
  let pendingProduct;

  const renderedBoard = () => grid.querySelector(".sales-result-board, .combo-board");
  const lockedSlots = (result) => [...result.querySelectorAll('[data-generic-result-lock][aria-pressed="true"]')]
    .map((button) => button.dataset.genericResultLock);

  function saveDraft() {
    try {
      const key = board && rounds.get(board)?.key;
      if (key) sessionStorage.setItem(storageKey, JSON.stringify({
        key, phase, screen, product: picker.selectedIndex
      }));
      else if (!board) sessionStorage.removeItem(storageKey);
    } catch { /* The current round can still be played in memory. */ }
  }

  function pendingRound() {
    const result = renderedBoard();
    if (!result) return;
    const round = {};
    // On a challenge swap the existing picker still refers to the previous shelf.
    if (window.DebateSalesShop?.keepingProduct && picker.selectedIndex >= 0 &&
        picker.selectedIndex < result.querySelectorAll('[data-generic-result-lock^="product-"]').length) {
      round.productSlot = picker.selectedIndex;
    }
    rounds.set(result, round);
    const initial = lockedSlots(result).join();
    return (key) => {
      round.key = key;
      if (round.productSlot !== undefined) pendingProduct = api.updateSalesProduct(key, round.productSlot);
      const locks = lockedSlots(result);
      if (locks.join() !== initial) api.updateRoundLocks(key, "salesLocks", locks);
      if (result === board) saveDraft();
    };
  }

  function identify(key, productSlot) {
    const result = renderedBoard();
    if (result) rounds.set(result, { key, productSlot });
  }

  function saveLocks() {
    if (window.DebateSalesShop?.temporaryLocking) return;
    const key = board && rounds.get(board)?.key;
    if (key) pendingLocks = api.updateRoundLocks(key, "salesLocks", lockedSlots(board));
  }

  function chooseProduct(index) {
    if (phase !== 0 || !products[index]) return;
    picker.selectedIndex = index;
    const round = rounds.get(board);
    if (round && round.productSlot !== index) {
      round.productSlot = index;
      if (round.key) pendingProduct = api.updateSalesProduct(round.key, index);
    }
    renderPhase();
  }

  function showStage() {
    const stage = grid.closest(".round-result");
    const controlsBottom = stage.querySelector(".sales-options")?.getBoundingClientRect().bottom;
    if (controlsBottom + window.scrollY <= window.innerHeight) window.scrollTo({ top: 0, behavior: "instant" });
    else stage.scrollIntoView({ block: "start", behavior: "instant" });
  }

  function showScreen(page, moveFocus = true) {
    screen = page;
    const showResult = page === "round" && Boolean(board);
    body.dataset.salesScreen = page;
    body.classList.toggle("has-mobile-draw-result", page === "round");
    views.round.hidden = !showResult;
    emptyRound.hidden = Boolean(board);
    historyShortcut?.removeAttribute("aria-pressed");
    if (timer && showResult) heading.append(timer);
    else if (timer && timer.parentElement !== timerDock) timerDock.prepend(timer);
    for (const link of links) {
      if (link.dataset.salesScreenLink === page) link.setAttribute("aria-current", "step");
      else link.removeAttribute("aria-current");
    }
    if (moveFocus) {
      const view = page === "round" && !showResult ? historyPanel : views[page];
      view.focus({ preventScroll: true });
      if (showResult) showStage();
      else window.scrollTo({ top: 0, behavior: "instant" });
    }
    saveDraft();
  }

  function cardFor(control) {
    const card = control.closest(".battle-card");
    return { card, name: card.querySelector("h3").textContent, detail: card.querySelector(".card-lore").textContent };
  }

  function focusDialogue(block = "nearest") {
    practice.open = true;
    title.focus({ preventScroll: true });
    dialogue.scrollIntoView({ block, behavior: "instant" });
  }

  function renderPhase(moveFocus = false) {
    const step = phases[phase];
    desk.dataset.salesPhase = String(phase);
    if (board) board.dataset.shopPhase = String(phase);
    hint.open = false;
    const product = products[picker.selectedIndex];
    picker.disabled = phase > 0 || products.length === 1;
    viewProducts.hidden = picker.disabled;
    currentProduct.textContent = product?.name || "";
    productCopy.textContent = product?.detail || "";
    for (const entry of products) {
      const selected = entry === product;
      entry.card.classList.toggle("is-featured-product", selected);
      if (board.dataset.salesVariant === "target") entry.button.textContent = selected ? "主推商品" : "選為主推";
      entry.button.setAttribute("aria-pressed", String(selected));
      entry.button.disabled = picker.disabled;
      entry.choice.setAttribute("aria-pressed", String(selected));
      entry.choice.disabled = picker.disabled;
    }
    speaker.textContent = `${step.speaker}發言`;
    speaker.dataset.role = step.speaker;
    title.textContent = step.title;
    prompt.textContent = guide[step.prompt];
    for (const [index, item] of progress.entries()) {
      if (index === phase) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    }
    back.hidden = phase === 0;
    next.textContent = step.next;
    if (moveFocus) focusDialogue();
    saveDraft();
  }

  function renderRound() {
    const result = renderedBoard();
    if (result === board) return;
    board = result;
    if (!board) {
      desk.hidden = true;
      showScreen(screen, false);
      return;
    }
    if (board.classList.contains("combo-board")) {
      const shelf = board.querySelector(".combo-results");
      const counter = document.createElement("section");
      counter.className = "sales-result-slot is-product";
      const label = document.createElement("p");
      label.className = "sales-result-label";
      label.textContent = "我的產品";
      shelf.classList.add("sales-result-cards");
      counter.append(label, shelf);
      board.prepend(counter);
      const customerOrder = board.querySelector(".mobile-stage-lane");
      customerOrder.classList.add("sales-result-slot", "is-challenge");
      const customerCards = document.createElement("div");
      customerCards.className = "sales-result-cards";
      customerCards.append(...customerOrder.children);
      const customerLabel = document.createElement("p");
      customerLabel.className = "sales-result-label";
      customerOrder.append(customerLabel, customerCards);
    }
    board.dataset.salesVariant ||= api.salesVariant;
    board.classList.add("sales-shop-counter");
    const paired = board.dataset.salesVariant !== "target";
    const challenge = cardFor(board.querySelector('[data-generic-result-lock="challenge"]'));
    products = [...board.querySelectorAll('[data-generic-result-lock^="product-"]')].map(cardFor);
    board.dataset.productCount = String(products.length);
    const shelf = board.querySelector(".is-product .sales-result-cards");
    if (shelf && paired) {
      shelf.setAttribute("role", "group");
      shelf.setAttribute("aria-label", "商品，可選為主推");
    } else if (shelf) {
      shelf.tabIndex = 0;
      shelf.setAttribute("aria-label", "商品展示台，可左右捲動");
    }
    productGallery.hidden = products.length < 2;
    productGallery.replaceChildren();
    for (const [index, product] of products.entries()) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "sales-feature-product";
      button.setAttribute("aria-label", `主推${product.name}`);
      button.addEventListener("click", () => {
        chooseProduct(index);
        if (!paired && practice.open && api.isMobileAppView()) focusDialogue("start");
      });
      product.button = button;
      product.card.querySelector(".card-title").after(button);
      const choice = document.createElement("button");
      choice.type = "button";
      choice.className = "sales-product-choice";
      choice.setAttribute("aria-label", `主推${product.name}`);
      const art = product.card.querySelector(".card-art").cloneNode(true);
      art.removeAttribute("style");
      for (const image of art.querySelectorAll("img")) {
        image.alt = "";
        image.removeAttribute("style");
      }
      const label = document.createElement("span");
      label.textContent = product.name;
      choice.append(art, label);
      choice.addEventListener("click", () => {
        chooseProduct(index);
      });
      product.choice = choice;
      productGallery.append(choice);
    }
    window.DebateSalesShop?.mount(board, historyPanel, practice);
    productRelation.textContent = paired ? challenge.card.querySelector("h3").textContent + " → " : "主推：";
    guide = guides.get(board.dataset.salesVariant || api.salesVariant);
    desk.querySelector(".sales-variant-name").textContent = guide.title;
    desk.querySelector(".sales-brief-label").textContent = guide.label;
    desk.querySelector(".sales-challenge-name").textContent = challenge.name;
    desk.querySelector(".sales-challenge-copy").textContent = challenge.detail;
    picker.replaceChildren(...products.map(({ name }) => new Option(name)));
    phase = 0;
    const round = rounds.get(board);
    const restored = resume?.key === round?.key ? resume : undefined;
    resume = undefined;
    if (Number.isInteger(restored?.phase) && phases[restored.phase]) phase = restored.phase;
    // Old receipts remain read-only. A replay starts at the pitch with the last featured item.
    const legacy = round?.key ? api.getSessionResult(round.key) : undefined;
    const slot = restored?.product ?? round?.productSlot ?? (legacy?.kind === "sales" ? legacy.productSlot : undefined);
    if (Number.isInteger(slot) && products[slot]) picker.selectedIndex = slot;
    practice.open = phase > 0;
    desk.hidden = false;
    renderPhase();
    showScreen(Object.hasOwn(views, restored?.screen) ? restored.screen : "round", !restored);
  }

  practice.addEventListener("toggle", () => {
    if (!practice.open && phase > 0 && board) {
      phase = 0;
      renderPhase();
    }
  });
  picker.addEventListener("change", () => chooseProduct(picker.selectedIndex));
  viewProducts.addEventListener("click", () => {
    const product = products[picker.selectedIndex];
    if (!product) return;
    product.button.focus({ preventScroll: true });
    product.card.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" });
  });
  back.addEventListener("click", () => {
    if (phase === 0) return;
    phase--;
    renderPhase(true);
  });
  next.addEventListener("click", () => {
    phase = (phase + 1) % phases.length;
    renderPhase(true);
  });
  document.addEventListener("click", (event) => {
    const link = event.target.closest("[data-sales-screen-link]");
    if (link && !link.disabled) showScreen(link.dataset.salesScreenLink);
    if (event.target.closest('[data-mobile-nav="history"]')) {
      event.stopPropagation();
      if (screen !== "round") showScreen("round", false);
      const drawer = historyPanel.closest("details");
      if (drawer) drawer.open = true;
      historyPanel.focus({ preventScroll: true });
      historyPanel.scrollIntoView({ block: "start", behavior: "instant" });
    }
    if (screen !== "setup" && event.target.closest(".play-room-start")) {
      event.preventDefault();
      showScreen("setup");
    }
  }, true);
  async function replay(event) {
    if (event.target.closest("button")) return;
    const item = event.target.closest("[data-history-index], [data-pinned-history-index]");
    if (!item) return;
    event.preventDefault();
    event.stopPropagation();
    await Promise.all([pendingLocks, pendingProduct]);
    api.restoreHistoryItem(item);
  }
  historyPanel.addEventListener("click", replay, true);
  historyPanel.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") replay(event);
  }, true);
  historyPanel.tabIndex = -1;
  heading.querySelector(".eyebrow")?.remove();
  heading.querySelector("h2").removeAttribute("data-ui-text");
  heading.querySelector("h2").textContent = "本輪推銷";
  navigation.hidden = false;
  try { resume = JSON.parse(sessionStorage.getItem(storageKey)); } catch { /* Start a fresh round. */ }
  window.DEBATE_SALES_ROOM = Object.freeze({ pendingRound, identify, saveLocks });
  showScreen("setup", false);
  new MutationObserver(renderRound).observe(grid, { childList: true });
  if (resume?.key && api.restoreRound(resume.key)) renderRound();
})();
