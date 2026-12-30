(() => {
  if (document.body.dataset.playMode !== "card-dictionary") return;
  const panel = document.querySelector("#tabletopDictionary");
  const strip = document.querySelector("#cardDictionary");
  const result = document.querySelector("#dictionaryResult");
  if (!panel || !strip || !result) return;
  const journey = document.createElement("section");
  journey.className = "dictionary-journey";
  journey.setAttribute("aria-label", "卡片工作室流程");
  journey.innerHTML = `<nav aria-label="組牌進度">
    <button type="button" data-dictionary-stage="pools"><span aria-hidden="true">▦</span> 選卡池</button>
    <button type="button" data-dictionary-stage="cards"><span aria-hidden="true">✦</span> 挑卡片</button>
    <button type="button" data-dictionary-stage="table"><span aria-hidden="true">▣</span> 本場牌桌</button>
    </nav><div class="dictionary-stage-actions">
      <strong role="status" data-dictionary-journey-count>選一個卡池</strong>
      <button type="button" data-dictionary-library aria-expanded="false">載入收藏</button>
      <button type="button" data-dictionary-journey-next>開始挑牌 →</button>
    </div>`;
  panel.querySelector(".section-head").after(journey);
  panel.classList.add("catalogue-room");
  let stage = strip.dataset.dictionaryDraftStage || "pools";

  function update() {
    const pools = strip.querySelectorAll("[data-dictionary-deck]:checked").length;
    const cards = strip.querySelectorAll("[data-remove-dictionary-card]").length;
    const saved = Boolean(result.querySelector(".battle-card"));
    if (!pools) stage = "pools";
    else if (stage === "table" && !saved) stage = "cards";
    document.body.dataset.dictionaryStage = stage;
    if (strip.dataset.dictionaryDraftStage !== stage) {
      strip.dataset.dictionaryDraftStage = stage;
      strip.dispatchEvent(new Event("dictionary-stage-change"));
    }
    for (const button of journey.querySelectorAll("[data-dictionary-stage]")) {
      const target = button.dataset.dictionaryStage;
      button.disabled = target === "cards" ? !pools : target === "table" && !saved;
      if (target === stage) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    }
    journey.querySelector("[data-dictionary-journey-count]").textContent = pools ? `${pools} 個卡池 · ${cards} 張已選` : "選一個卡池";
    const library = journey.querySelector("[data-dictionary-library]");
    library.textContent = cards ? "收藏組合" : "載入收藏";
    const hasPresets = strip.querySelector("[data-dictionary-preset-select]")?.options.length > 1;
    library.hidden = !cards && !hasPresets;
    if (library.hidden) {
      library.setAttribute("aria-expanded", "false");
      document.body.dataset.dictionaryLibrary = "false";
    }
    panel.dataset.dictionaryHasCards = String(Boolean(cards));
    const next = journey.querySelector("[data-dictionary-journey-next]");
    next.disabled = stage === "pools" ? !pools : stage === "cards" && !cards;
    const draw = document.querySelector("#drawDictionaryCards");
    next.textContent = stage === "pools" ? "開始挑牌 →" : stage === "cards" ? draw.textContent : "再加幾張 ＋";
    draw.disabled = !cards;
  }

  function show(next) {
    stage = next;
    update();
    const target = stage === "table" ? result : stage === "cards" ? strip.querySelector("[data-dictionary-search]") : strip.querySelector("[data-dictionary-deck]");
    if (target) {
      if (target === result) target.tabIndex = -1;
      target.focus({ preventScroll: true });
    }
    journey.scrollIntoView({ block: "start", behavior: "instant" });
  }

  journey.addEventListener("click", (event) => {
    const tab = event.target.closest("button[data-dictionary-stage]");
    if (tab) show(tab.dataset.dictionaryStage);
    else if (event.target.closest("button[data-dictionary-library]")) {
      const button = journey.querySelector("[data-dictionary-library]");
      const open = button.getAttribute("aria-expanded") !== "true";
      button.setAttribute("aria-expanded", String(open));
      document.body.dataset.dictionaryLibrary = String(open);
    } else if (event.target.closest("[data-dictionary-journey-next]")) {
      if (stage === "pools") show("cards");
      else if (stage === "cards") document.querySelector("#drawDictionaryCards").click();
      else show("cards");
    }
  });
  strip.addEventListener("change", (event) => {
    if (event.target.matches("[data-dictionary-deck]") && event.target.checked) show("cards");
    else update();
  });
  document.querySelector("#drawDictionaryCards").addEventListener("click", () => {
    if (result.querySelector(".battle-card")) show("table");
  });
  document.addEventListener("keydown", (event) => {
    if ((event.key !== "Enter" && event.key !== " ") || event.target.closest("button")) return;
    const item = event.target.closest("[data-history-index], [data-pinned-history-index]");
    const api = window.DebateVisionMobileApi;
    if (!item || !api?.isMobileAppView()) return;
    event.preventDefault();
    api.restoreHistoryItem(item, { mobileResult: true });
  });
  new MutationObserver(update).observe(strip, { childList: true, subtree: true });
  function prepareTable() {
    for (const card of result.querySelectorAll(".battle-card")) {
      if (card.querySelector("[data-dictionary-inspect]")) continue;
      const inspect = document.createElement("button");
      inspect.type = "button";
      inspect.dataset.dictionaryInspect = "";
      inspect.className = "dictionary-inspect";
      inspect.textContent = "翻看牌義";
      inspect.setAttribute("aria-expanded", "false");
      card.append(inspect);
    }
  }
  result.addEventListener("click", (event) => {
    const button = event.target.closest("[data-dictionary-inspect]");
    if (!button) return;
    const card = button.closest(".battle-card");
    const open = card.classList.toggle("is-study-open");
    button.setAttribute("aria-expanded", String(open));
    button.textContent = open ? "收起牌義" : "翻看牌義";
  });
  new MutationObserver(() => {
    prepareTable();
    if (result.querySelector(".battle-card") && stage !== "table") show("table");
    else update();
  }).observe(result, { childList: true });
  prepareTable();
  update();
})();
