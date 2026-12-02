(() => {
  const view = document.currentScript?.dataset.startupView;
  let failed = false;
  let checked = false;
  function ready() {
    if (view !== "island") return Boolean(window.DebateVisionMobileApi);
    const mission = document.querySelector("#island-mission");
    if (mission && !mission.hidden) {
      return Boolean(document.querySelector("#mission-title")?.textContent.trim() &&
        document.querySelector("#mission-list li") && document.querySelector("#island-items button"));
    }
    const map = document.querySelector("#island-map");
    const destinations = window.DEBATE_ISLAND_LOCATIONS?.length || 0;
    return Boolean(map && !map.hidden && destinations &&
      document.querySelectorAll("#island-directory button").length === destinations &&
      document.querySelectorAll("#island-regions button").length === destinations);
  }
  const markFailure = (event) => {
    if (checked) return;
    if (event.target instanceof HTMLScriptElement ||
        (event.target instanceof HTMLLinkElement && event.target.rel === "stylesheet") ||
        event instanceof ErrorEvent) failed = true;
  };
  window.addEventListener("error", markFailure, true);
  function check() {
    checked = true;
    window.removeEventListener("error", markFailure, true);
    if (!failed && ready()) return;
    const dialog = document.createElement("dialog");
    dialog.className = "startup-recovery";
    dialog.setAttribute("role", "alertdialog");
    dialog.setAttribute("aria-labelledby", "startup-recovery-title");
    dialog.setAttribute("aria-describedby", "startup-recovery-copy");
    dialog.innerHTML = `<span aria-hidden="true">↻</span><h1 id="startup-recovery-title">還差一步，就能開始</h1>
      <p id="startup-recovery-copy">遊戲沒有完整載入。請確認連線後再試一次。</p>
      <button type="button" autofocus>重新載入</button><a>活動選單</a>`;
    dialog.querySelector("button").addEventListener("click", () => location.reload());
    dialog.querySelector("a").href = new URL("./", document.baseURI).href;
    // Reloading is reversible; never clear a player's saved rounds to recover startup.
    dialog.addEventListener("cancel", (event) => event.preventDefault());
    dialog.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); }
    });
    document.body.append(dialog);
    dialog.showModal();
  }
  // Deferred game scripts finish before DOMContentLoaded; decorative images need not.
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", check, { once: true });
  else check();
})();
