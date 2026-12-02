(function initialize() {
  const api = window.DebateVisionMobileApi;
  const body = document.body;
  const mode = body.dataset.playMode;
  const desk = document.querySelector(".discussion-desk");
  if (!desk || api?.activeMode.id !== mode) return;

  // Older cached play pages do not yet include their extracted table renderer.
  if (!window.DebateVisionDiscussionTables?.[mode]) {
    const table = { "item-survival": "expedition-table", "metaphor-compass": "metaphor-table", "importance-duel": "duel-table" }[mode];
    if (!table) return;
    const script = document.createElement("script");
    script.src = new URL(`./js/standalone/${table}.js?v=illustrated-journey`, document.baseURI).href;
    script.addEventListener("load", initialize, { once: true });
    document.body.append(script);
    return;
  }

  const grid = document.querySelector("#cardGrid");
  grid.closest(".round-result").after(desk);
  const navigation = document.querySelector(".discussion-navigation");
  const links = [...navigation.querySelectorAll("button")];
  const views = {
    setup: document.querySelector("#tabletopSetup"),
    round: document.querySelector("#tabletopPlay"),
    history: document.querySelector(".history-panel")
  };
  const inlineHistory = views.history.classList.contains("room-inline-history");
  const emptyRound = views.history.querySelector(".room-empty-round");
  const historyShortcut = document.querySelector('[data-mobile-nav="history"]');
  const heading = views.round.querySelector(".section-head");
  const timer = document.querySelector("#floatingTimer");
  const timerDock = timer?.parentElement;
  const boardSelector = {
    "item-survival": ".combo-board, .survival-battle-board",
    "metaphor-compass": ".metaphor-board",
    "importance-duel": ".duel-board"
  }[mode];
  let screen = "setup";
  let beforeHistory = "setup";
  let board;
  let freshDraw = false;
  let activeRound;
  let refreshResult;
  const writing = new Map();
  const recordsResult = ["importance-duel", "metaphor-compass"].includes(mode);
  if (recordsResult) {
    // Capture the promise for this draw before the shared history writer acquires its lock.
    window.DEBATE_DISCUSSION_ROOM = Object.freeze({ pendingRound() {
      let identify;
      const key = new Promise((resolve) => { identify = resolve; });
      const round = activeRound = { key };
      return (id) => { round.id = id; identify(id); };
    } });
  }
  async function saveRoundResult(round, result) {
    const id = round.id || await round.key;
    writing.set(id, result);
    try { return await api.updateSessionResult(id, result); }
    finally { if (writing.get(id) === result) writing.delete(id); }
  }
  window.addEventListener("storage", (event) => {
    if (!refreshResult || !activeRound?.id || (event.key !== null && !["debatevision-draw-history", "debatevision-draw-history-pinned"].includes(event.key))) return;
    refreshResult(writing.get(activeRound.id) || api.getSessionResult(activeRound.id));
  });
  const draftKey = mode === "item-survival" ? "debatevision:expedition-turn-v1" : null;
  function clearTurnDraft() {
    if (draftKey) {
      try { sessionStorage.removeItem(draftKey); } catch { /* The new round remains usable in memory. */ }
    }
  }
  const nativeDraw = document.querySelector("#drawButton");
  function finishDrawIntent() {
    if (!nativeDraw.disabled) freshDraw = false;
  }
  document.addEventListener("click", (event) => {
    if (!event.target.closest("#drawButton, [data-mobile-draw]")) return;
    freshDraw = true;
    setTimeout(finishDrawIntent, 0);
  }, true);
  new MutationObserver(() => queueMicrotask(finishDrawIntent))
    .observe(nativeDraw, { attributes: true, attributeFilter: ["disabled"] });

  function showScreen(requested, moveFocus = true) {
    const page = requested === "round" && !board && !inlineHistory ? "setup" : requested;
    if (page === "history" && screen !== "history") beforeHistory = screen;
    screen = page;
    body.dataset.discussionScreen = page;
    body.classList.toggle("has-mobile-draw-result", page !== "setup");
    api.setMobileHistoryVisible(page === "history");
    const showResult = page === "round" && Boolean(board);
    if (inlineHistory) {
      views.round.hidden = !showResult;
      emptyRound.hidden = Boolean(board);
      historyShortcut?.removeAttribute("aria-pressed");
    }
    if (timer) {
      const dock = showResult ? heading : timerDock;
      if (timer.parentElement !== dock) dock.append(timer);
    }
    for (const link of links) {
      const destination = link.dataset.discussionLink;
      link.disabled = destination === "round" && !board && !inlineHistory;
      if (destination === page) link.setAttribute("aria-current", "step");
      else link.removeAttribute("aria-current");
    }
    if (moveFocus) {
      const target = page === "round" && !showResult ? views.history : views[page];
      target.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }

  const cardName = (card) => card?.querySelector("h3")?.textContent.trim() || "";
  const cardLore = (card) => card?.querySelector(".card-lore")?.textContent.trim() || "";

  function addCardNotes(parent, cards) {
    const notes = document.createElement("details");
    const title = document.createElement("summary");
    title.textContent = "查看卡牌說明";
    notes.append(title);
    for (const card of cards) {
      const lore = cardLore(card);
      if (!lore) continue;
      const entry = document.createElement("details");
      const label = document.createElement("summary");
      const copy = document.createElement("p");
      label.textContent = cardName(card);
      copy.textContent = lore;
      entry.append(label, copy);
      notes.append(entry);
    }
    parent.hidden = notes.childElementCount === 1;
    if (!parent.hidden) parent.append(notes);
  }

  function setChoices(container, labels, onChoose) {
    const buttons = labels.map((label, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.setAttribute("aria-pressed", "false");
      button.addEventListener("click", () => {
        for (const option of buttons) option.setAttribute("aria-pressed", String(option === button));
        onChoose?.(index);
      });
      return button;
    });
    container.replaceChildren(...buttons);
  }

  const render = () => window.DebateVisionDiscussionTables[mode]({
    board, desk, api, cardName, cardLore, addCardNotes, setChoices, round: activeRound, saveRoundResult, saveDuelResult: saveRoundResult
  });
  function syncRound() {
    const again = inlineHistory && views.round.querySelector("[data-mobile-again]");
    if (again) again.textContent = "回開局設定";
    const result = grid.querySelector(boardSelector);
    if (board === result) return;
    board = result;
    desk.hidden = !board;
    if (!board) {
      refreshResult = undefined;
      showScreen(screen, false);
      return;
    }
    if (freshDraw) clearTurnDraft();
    freshDraw = false;
    refreshResult = render();
    if (screen !== "round") showScreen("round");
  }

  navigation.addEventListener("click", (event) => {
    const link = event.target.closest("[data-discussion-link]");
    if (link) showScreen(link.dataset.discussionLink);
  });
  function replayRound(event) {
    if (event.target.closest("button")) return;
    const item = event.target.closest("[data-history-index], [data-pinned-history-index]");
    if (!item) return;
    event.preventDefault();
    event.stopPropagation();
    if (api.restoreHistoryItem(item)) {
      if (recordsResult) {
        const key = item.dataset.historyKey;
        activeRound = { id: key, result: writing.get(key) || api.getSessionResult(key) };
      }
      clearTurnDraft();
      syncRound();
      showScreen("round");
    }
  }
  views.history.addEventListener("click", replayRound, true);
  views.history.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") replayRound(event);
  }, true);
  document.addEventListener("click", (event) => {
    if (event.target.closest('[data-mobile-nav="history"]')) {
      event.stopPropagation();
      if (inlineHistory) {
        if (screen !== "round") showScreen("round", false);
        views.history.focus({ preventScroll: true });
        views.history.scrollIntoView({ block: "start", behavior: "instant" });
      } else showScreen(screen === "history" ? beforeHistory : "history");
    }
    if (event.target.closest("[data-mobile-again]")) {
      event.stopPropagation();
      showScreen("setup");
    }
  }, true);
  views.history.tabIndex = -1;
  heading.querySelector(".eyebrow")?.remove();
  navigation.hidden = false;
  showScreen("setup", false);
  new MutationObserver(syncRound).observe(grid, { childList: true });
  syncRound();
})();
