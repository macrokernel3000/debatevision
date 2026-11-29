(() => {
  const api = window.DebateVisionMobileApi;
  const launch = document.querySelector(".illustrated-launch");
  if (!launch || !api) return;
  const mode = document.body.dataset.playMode;
  const kind = { "item-survival": "survival", "sales-command": "sales", "metaphor-compass": "metaphor" }[mode];
  const draw = launch.querySelector("[data-scene-draw]");
  const settings = document.querySelector("[data-scene-settings]");
  const status = document.querySelector(".scene-draw-status");
  const nativeDraw = () => document.querySelector(api.isMobileAppView() ? "[data-mobile-draw]" : "#drawButton");
  function sync() {
    const variant = kind && api[`${kind}Variant`];
    for (const choice of launch.querySelectorAll("[data-scene-variant]")) {
      choice.setAttribute("aria-pressed", String(choice.dataset.sceneVariant === variant));
    }
    const native = nativeDraw();
    const busy = Boolean(document.querySelector("#drawButton")?.disabled || native?.disabled);
    draw.disabled = !native || busy;
    draw.setAttribute("aria-busy", String(busy));
    for (const choice of launch.querySelectorAll("[data-scene-variant]")) choice.disabled = busy;
  }
  launch.addEventListener("click", (event) => {
    const choice = event.target.closest("[data-scene-variant]");
    if (choice) {
      const attribute = api.isMobileAppView() ? `data-mobile-${kind}-variant` : `data-${kind}-variant`;
      document.querySelector(`[${attribute}="${choice.dataset.sceneVariant}"]`)?.click();
      sync();
    }
    if (event.target.closest("[data-scene-draw]")) {
      nativeDraw()?.click();
      sync();
    }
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
    status.textContent = grid.querySelector(".round-warning")?.textContent.trim() || "";
  };
  new MutationObserver(syncStatus).observe(grid, { childList: true, subtree: true });
  syncStatus();
  window.addEventListener("resize", sync);
  sync();
})();
