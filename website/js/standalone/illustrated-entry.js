(() => {
  const api = window.DebateVisionMobileApi;
  const launch = document.querySelector(".illustrated-launch");
  if (!launch || !api) return;
  const mode = document.body.dataset.playMode;
  if (mode === "item-survival") {
    const decks = document.createElement("div");
    decks.className = "scene-survival-decks";
    decks.setAttribute("role", "group");
    decks.setAttribute("aria-label", "選擇職業與工具");
    decks.innerHTML = '<button type="button" data-scene-survival-deck="roles">職業</button><button type="button" data-scene-survival-deck="items">工具</button>';
    const count = launch.querySelector(".scene-count-control");
    launch.querySelector("[data-scene-draw]").before(decks, count);
    decks.addEventListener("click", event => {
      const choice = event.target.closest("[data-scene-survival-deck]");
      if (!choice) return;
      const key = choice.dataset.sceneSurvivalDeck;
      document.querySelector(api.isMobileAppView() ? `[data-mobile-deck-toggle="${key}"]` : `[data-primary-variant="${key}"]`)?.click();
      sync();
    });
  }
  const kind = { "item-survival": "survival", "sales-command": "sales", "metaphor-compass": "metaphor" }[mode];
  const draw = launch.querySelector("[data-scene-draw]");
  const settings = document.querySelector("[data-scene-settings]");
  const status = document.querySelector(".scene-draw-status");
  const dialog = document.querySelector(".scene-deck-dialog");
  let choosingSide;
  let renderedMobile = api.isMobileAppView();
  const nativeDecks = (side) => [...document.querySelectorAll(`#fixedPools [data-importance-${side}]`)];
  const nativeDraw = () => document.querySelector(api.isMobileAppView() ? "[data-mobile-draw]" : "#drawButton");
  function sync() {
    const mobile = api.isMobileAppView();
    const desktopDraw = document.querySelector("#drawButton");
    if (mobile !== renderedMobile && !desktopDraw.disabled) {
      renderedMobile = mobile;
      if (dialog?.open) dialog.close();
      // Each viewport owns different native controls. Rendering during a draw cancels it.
      api.renderAll();
    }
    const variant = kind && api[`${kind}Variant`];
    if (mode === "item-survival") draw.firstChild.textContent = variant === "battle" ? "開始探險" : "開始求生";
    for (const choice of launch.querySelectorAll("[data-scene-variant]")) {
      choice.setAttribute("aria-pressed", String(choice.dataset.sceneVariant === variant));
    }
    const native = nativeDraw();
    const busy = Boolean(desktopDraw.disabled || native?.disabled);
    draw.disabled = !native || busy;
    draw.setAttribute("aria-busy", String(busy));
    for (const choice of launch.querySelectorAll("[data-scene-variant], [data-scene-deck]")) choice.disabled = busy;
    launch.dataset.drawing = String(busy);
    for (const button of launch.querySelectorAll("[data-scene-survival-deck]")) {
      button.closest(".scene-survival-decks").hidden = api.survivalVariant !== "survival";
      button.disabled = busy;
      button.setAttribute("aria-pressed", String(api.survivalDeckSelection.has(button.dataset.sceneSurvivalDeck)));
    }
    if (busy && dialog?.open) dialog.close();
    const count = mode === "item-survival" && api.survivalVariant === "battle" ? api.survivalGroupCount : Number(api.drawCount.value);
    const maximum = mode === "sales-command" ? 4 : mode === "item-survival" && api.survivalVariant === "battle" ? 8 : 6;
    const amount = launch.querySelector("[data-scene-count]");
    if (amount) {
      amount.value = String(count);
      launch.querySelector('[data-scene-count-step="-1"]').disabled = busy || count <= 1;
      launch.querySelector('[data-scene-count-step="1"]').disabled = busy || count >= maximum;
      if (mode === "item-survival") launch.querySelector("[data-scene-count-label]").textContent = api.survivalVariant === "battle" ? "探險隊伍" : "抽選數量";
    }
    const mobilePools = launch.querySelector(".scene-duel-mobile-pools");
    if (mobilePools) mobilePools.hidden = true;
    const sharedPools = mobile ? [...document.querySelectorAll('#mobileSurvivalDashboard [data-mobile-generic-deck-toggle][aria-pressed="true"]')] : [];
    const sharedNames = sharedPools.map(button => button.closest(".mobile-deck-card").querySelector("strong").textContent);
    for (const seat of launch.querySelectorAll("[data-scene-deck]")) {
      if (mobile) {
        seat.querySelector("strong").textContent = sharedNames.length > 2 ? `${sharedNames.length} 種共用牌池` : sharedNames.join("、") || "名人";
        seat.querySelector("small").textContent = "換共用牌池 ↗";
        const current = seat.querySelector(".scene-seat-art");
        const signature = sharedNames.join("|");
        if (current.dataset.deck !== signature) {
          const art = sharedPools[0]?.closest(".mobile-deck-card").querySelector(".mobile-deck-visual-art");
          current.replaceChildren(...(art ? [...art.childNodes].map(node => node.cloneNode(true)) : []));
          current.dataset.deck = signature;
        }
        continue;
      }
      seat.querySelector("small").textContent = "換牌池 ↗";
      const selected = nativeDecks(seat.dataset.sceneDeck).find((option) => option.getAttribute("aria-pressed") === "true");
      if (!selected) continue;
      seat.querySelector("strong").textContent = selected.querySelector("strong").textContent;
      const art = selected.querySelector(".deck-option-art");
      const current = seat.querySelector(".scene-seat-art");
      if (current.dataset.deck !== selected.getAttribute(`data-importance-${seat.dataset.sceneDeck}`)) {
        current.replaceChildren(...[...art.childNodes].map((node) => node.cloneNode(true)));
        current.dataset.deck = selected.getAttribute(`data-importance-${seat.dataset.sceneDeck}`);
      }
    }
  }
  launch.addEventListener("click", (event) => {
    const choice = event.target.closest("[data-scene-variant]");
    if (choice) {
      const attribute = api.isMobileAppView() ? `data-mobile-${kind}-variant` : `data-${kind}-variant`;
      document.querySelector(`[${attribute}="${choice.dataset.sceneVariant}"]`)?.click();
      sync();
    }
    const step = event.target.closest("[data-scene-count-step]");
    if (step) {
      const teams = mode === "item-survival" && api.survivalVariant === "battle";
      const current = teams ? api.survivalGroupCount : Number(api.drawCount.value);
      const count = Math.max(1, Math.min(mode === "sales-command" ? 4 : teams ? 8 : 6, current + Number(step.dataset.sceneCountStep)));
      if (teams) api.survivalGroupCount = count;
      api.drawCount.value = String(count);
      api.renderAll();
      sync();
    }
    const pool = event.target.closest("[data-scene-pool]");
    if (pool) {
      document.querySelector(`#mobileSurvivalDashboard [data-mobile-generic-deck-toggle="${pool.dataset.scenePool}"]`)?.click();
      sync();
      launch.querySelector(`[data-scene-pool="${pool.dataset.scenePool}"]`)?.focus({ preventScroll: true });
    }
    const seat = event.target.closest("[data-scene-deck]");
    if (seat && api.isMobileAppView()) {
      if (settings.getAttribute("aria-expanded") !== "true") settings.click();
      else document.querySelector("#mobileSurvivalDashboard")?.scrollIntoView({ block: "start", behavior: "instant" });
    } else if (seat && dialog) {
      choosingSide = seat.dataset.sceneDeck;
      dialog.querySelector("h2").textContent = `${choosingSide === "red" ? "紅角" : "藍角"}牌池`;
      const options = nativeDecks(choosingSide).map((native) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.sceneDeckOption = native.getAttribute(`data-importance-${choosingSide}`);
        button.setAttribute("aria-pressed", native.getAttribute("aria-pressed"));
        button.append(native.querySelector(".deck-option-art").cloneNode(true), native.querySelector("strong").cloneNode(true));
        return button;
      });
      dialog.querySelector(".scene-deck-options").replaceChildren(...options);
      dialog.showModal();
    }
    if (event.target.closest("[data-scene-draw]")) {
      nativeDraw()?.click();
      sync();
    }
  });
  dialog?.addEventListener("click", (event) => {
    const option = event.target.closest("[data-scene-deck-option]");
    if (option) {
      document.querySelector(`#fixedPools [data-importance-${choosingSide}="${option.dataset.sceneDeckOption}"]`)?.click();
      dialog.close();
      sync();
    }
    if (event.target.closest("[data-scene-deck-close]")) dialog.close();
  });
  settings.addEventListener("click", () => {
    const open = settings.getAttribute("aria-expanded") !== "true";
    settings.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("scene-settings-open", open);
    if (open) document.querySelector(api.isMobileAppView() ? "#mobileSurvivalDashboard" : "#tabletopSetup .selector-row")?.scrollIntoView({ block: "nearest", behavior: "instant" });
  });
  const setup = document.querySelector("#tabletopSetup");
  new MutationObserver((changes) => {
    if (changes.some(({ target }) => !launch.contains(target) && !settings.contains(target) && target !== status)) sync();
  }).observe(setup, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
  const grid = document.querySelector("#cardGrid");
  const syncStatus = () => {
    const warning = grid.querySelector(".round-warning");
    if (status.dataset.warning === String(Boolean(warning))) return;
    status.dataset.warning = String(Boolean(warning));
    status.innerHTML = warning?.innerHTML || "";
  };
  new MutationObserver(syncStatus).observe(grid, { childList: true, subtree: true });
  syncStatus();
  window.addEventListener("resize", () => {
    if (renderedMobile !== api.isMobileAppView()) sync();
  });
  sync();
})();
