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
  let activeRound;
  let refreshResult;
  const writing = new Map();
  const expedition = mode === "item-survival" && window.DebateVisionDiscussionTables[mode];
  const resumable = ["importance-duel", "metaphor-compass"].includes(mode);
  const recordsResult = expedition || resumable;
  const draftKey = "debatevision:discussion-draft:" + mode;
  let historyStored = true;
  const notice = document.createElement("p");
  notice.setAttribute("role", "status");
  notice.hidden = true;
  if (resumable) navigation.after(notice);
  function announce(message) {
    notice.hidden = !message;
    if (notice.textContent !== message) notice.textContent = message;
  }
  function setPointer(pointer) {
    history.replaceState({ ...history.state, discussionTurn: pointer }, "");
  }
  function bindDraft(round) {
    round.token = crypto.randomUUID?.() || Date.now() + "-" + Math.random().toString(36).slice(2);
    round.checkpoint = () => checkpoint(round);
    try {
      setPointer({ mode, token: round.token, id: round.id || null });
      sessionStorage.removeItem(draftKey);
      announce(round.id ? "" : "正在建立本場紀錄，請稍候再重新整理。");
    } catch { announce("瀏覽器無法保存本場進度，重新整理前請保留此頁。"); }
  }
  function faces(table) {
    return [...table.querySelectorAll(".battle-card")].map(card => card.dataset.cardKey);
  }
  function lockButtons(table) {
    return [...table.querySelectorAll("[data-generic-result-lock]:not(:disabled)")];
  }
  function checkpoint(round) {
    if (!resumable || !round?.id || round !== activeRound || !board || round.board !== board) return;
    try {
      if (history.state?.discussionTurn?.token !== round.token || history.state.discussionTurn.id !== round.id) {
        setPointer({ mode, token: round.token, id: round.id });
      }
      if (screen !== "round") { sessionStorage.removeItem(draftKey); return; }
      const draft = round.draft?.phase === 4 ? null : round.draft || null;
      const snapshot = { version: 1, mode, id: round.id, token: round.token, cards: faces(board),
        variant: mode === "metaphor-compass" ? api.metaphorVariant : null, draft,
        locks: lockButtons(board).filter(button => button.getAttribute("aria-pressed") === "true").map(button => button.dataset.genericResultLock),
        resultAt: round.result?.completedAt || null };
      sessionStorage.setItem(draftKey, JSON.stringify(snapshot));
      announce(!historyStored ? "本場牌組尚未確認儲存，重新整理可能無法接回。請保留此頁並匯出活動紀錄。"
        : round.lockPersisted === false ? "鎖定狀態尚未儲存，請保留本頁並匯出紀錄。" : "");
    } catch {
      try { setPointer(null); } catch { /* Storage cleanup can still retire the old draft. */ }
      try { sessionStorage.removeItem(draftKey); } catch { /* Keep the in-memory turn usable. */ }
      announce("瀏覽器無法保存本場進度，重新整理前請保留此頁。");
    }
  }
  function validDraft(draft) {
    if (draft === null) return true;
    if (!draft || typeof draft !== "object" || Array.isArray(draft)) return false;
    const index = (value, max) => Number.isInteger(value) && value >= 0 && value <= max;
    const short = (value, max) => typeof value === "string" && value.length <= max && !/[\u0000-\u001f\u007f]/u.test(value);
    if (mode === "metaphor-compass") return Object.keys(draft).length === 2 && index(draft.phase, 2) && short(draft.condition, 80);
    return Object.keys(draft).length === 6 && index(draft.phase, 3) && index(draft.standard, 3) && index(draft.context, 2)
      && draft.verdict === -1 && short(draft.customStandard, 40) && short(draft.customContext, 40);
  }
  function resumeTurn() {
    const pointer = history.state?.discussionTurn;
    if (!pointer || pointer.mode !== mode) return;
    try {
      const raw = sessionStorage.getItem(draftKey);
      if (!raw && pointer.id) return;
      const saved = raw && raw.length <= 4096 && JSON.parse(raw);
      if (!saved || Object.keys(saved).length !== 9 || saved.version !== 1 || typeof saved.token !== "string" || !saved.token || saved.token.length > 80
        || saved.token !== pointer.token || saved.mode !== mode || saved.id !== pointer.id
        || typeof saved.id !== "string" || !saved.id || saved.id.length > 2048 || !validDraft(saved.draft)
        || !Array.isArray(saved.locks) || !Array.isArray(saved.cards) || !(saved.resultAt === null || typeof saved.resultAt === "string")
        || !api.restoreRound(saved.id)) throw new Error();
      const table = grid.querySelector(boardSelector);
      if (!table || saved.variant !== (mode === "metaphor-compass" ? api.metaphorVariant : null)
        || JSON.stringify(saved.cards) !== JSON.stringify(faces(table))) throw new Error();
      const buttons = lockButtons(table);
      if (new Set(saved.locks).size !== saved.locks.length || saved.locks.length > buttons.length
        || !saved.locks.every(slot => buttons.some(b => b.dataset.genericResultLock === slot))) throw new Error();
      const result = api.getSessionResult(saved.id);
      const round = activeRound = { id: saved.id, token: pointer.token, result };
      round.checkpoint = () => checkpoint(round);
      round.draft = saved.resultAt === (result?.completedAt || null) ? saved.draft : null;
      const storedLocks = buttons.filter(button => button.getAttribute("aria-pressed") === "true").map(button => button.dataset.genericResultLock);
      if (storedLocks.length !== saved.locks.length || !storedLocks.every(slot => saved.locks.includes(slot))) round.restoredLocks = [...saved.locks];
      for (const button of buttons) if (saved.locks.includes(button.dataset.genericResultLock) !== (button.getAttribute("aria-pressed") === "true")) button.click();
    } catch {
      try { setPointer(null); sessionStorage.removeItem(draftKey); } catch { /* Storage may be disabled. */ }
      if (grid.querySelector(boardSelector) && typeof pointer.id === "string") activeRound = { id: pointer.id, result: api.getSessionResult(pointer.id) };
      announce("未能還原上次的討論進度，請從活動紀錄核對本場牌組。");
    }
  }
  function saveDiscussionLocks(round, snapshot) {
    if (!resumable || (snapshot === undefined && (round !== activeRound || !board))) return;
    const locks = snapshot || lockButtons(board).filter(button => button.getAttribute("aria-pressed") === "true")
      .map(button => button.dataset.genericResultLock);
    const report = persisted => {
      round.lockPersisted = persisted;
      if (round === activeRound) checkpoint(round);
    };
    const save = id => api.updateRoundLocks(id, "discussionLocks", locks)
      .then(status => report(status?.persisted === true)).catch(() => report(false));
    if (round.id) save(round.id);
    else round.key?.then(save);
  }
  if (recordsResult) {
    // Capture the promise for this draw before the shared history writer acquires its lock.
    window.DEBATE_DISCUSSION_ROOM = Object.freeze({ canDraw() {
      if (!resumable || !board || screen !== "round") return true;
      const locks = [...board.querySelectorAll(".mobile-result-lock:not(:disabled)")];
      const actions = document.querySelector("#mobileResultActions");
      let message = actions.querySelector("[data-draw-notice]");
      if (!locks.length || locks.some(button => button.getAttribute("aria-pressed") !== "true")) {
        message?.remove();
        return true;
      }
      if (!message) {
        message = document.createElement("p");
        message.className = "mobile-result-notice";
        message.dataset.drawNotice = "";
        message.setAttribute("role", "status");
        actions.append(message);
      }
      message.textContent = window.DEBATE_UI_TEXT.text("warning.allLocked");
      if (screen !== "round") announce(message.textContent);
      return false;
    }, pendingRound() {
      let identify;
      const key = new Promise((resolve) => { identify = resolve; });
      const round = activeRound = { key };
      const table = grid.querySelector(boardSelector);
      const initialLocks = resumable && table ? lockButtons(table).filter(button => button.getAttribute("aria-pressed") === "true").map(button => button.dataset.genericResultLock) : [];
      if (resumable) bindDraft(round);
      expedition?.clearActive?.();
      return (id, persisted) => {
        if (round === activeRound) historyStored = persisted === true;
        round.id = id; identify(id); round.identified?.(); round.checkpoint?.();
        saveDiscussionLocks(round, initialLocks);
      };
    } });
  }
  async function saveRoundResult(round, result) {
    const id = round.id || await round.key;
    writing.set(id, result);
    try {
      const saved = await api.updateSessionResult(id, result);
      if (resumable && round === activeRound && round.result === result && saved?.persisted === true) {
        historyStored = true;
        round.lockPersisted = true;
        checkpoint(round);
      }
      return saved;
    }
    finally { if (writing.get(id) === result) writing.delete(id); }
  }
  window.addEventListener("storage", (event) => {
    if (!refreshResult || !activeRound?.id || (event.key !== null && !["debatevision-draw-history", "debatevision-draw-history-pinned"].includes(event.key))) return;
    refreshResult(writing.get(activeRound.id) || api.getSessionResult(activeRound.id));
  });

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
    activeRound?.checkpoint?.();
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
    if (activeRound) activeRound.board = board;
    refreshResult = render();
    if (activeRound?.restoredLocks) {
      const locks = activeRound.restoredLocks;
      delete activeRound.restoredLocks;
      saveDiscussionLocks(activeRound, locks);
    }
    if (screen !== "round") showScreen("round");
    if (mode === "metaphor-compass") {
      const header = document.querySelector(".top-bar");
      const pinned = header && ["sticky", "fixed"].includes(getComputedStyle(header).position);
      grid.style.scrollMarginTop = `${pinned ? header.getBoundingClientRect().height + 12 : 12}px`;
      grid.scrollIntoView({ block: "start", behavior: "instant" });
    }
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
        if (resumable) bindDraft(activeRound);
      }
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
  const drawTrigger = document.querySelector("#drawButton");
  function syncDrawing() {
    const busy = drawTrigger.disabled;
    for (const surface of [desk, grid, document.querySelector("#mobileResultActions")]) {
      surface.inert = busy;
      surface.setAttribute("aria-busy", String(busy));
    }
  }
  new MutationObserver(syncDrawing).observe(drawTrigger, {attributes:true, attributeFilter:["disabled"]});
  syncDrawing();
  if (resumable) {
    // app.js updates the lock on this same bubbling target before this listener.
    document.addEventListener("click", event => {
      const round = activeRound;
      if (grid.contains(event.target) && event.target.closest("[data-generic-result-lock]")) {
        document.querySelector("#mobileResultActions [data-draw-notice]")?.remove();
        round?.checkpoint?.();
        saveDiscussionLocks(round);
      }
    });
    if (performance.getEntriesByType("navigation")[0]?.type === "reload") resumeTurn();
    else if (history.state?.discussionTurn) {
      try { setPointer(null); sessionStorage.removeItem(draftKey); } catch { /* A fresh page starts at setup. */ }
    }
  }
  if (expedition && performance.getEntriesByType("navigation")[0]?.type === "reload") {
    const id = expedition.activeId?.();
    if (id && api.restoreRound(id)) activeRound = { id, result: api.getSessionResult(id), resumeDraft: true };
    else if (id) expedition.clearActive();
  }
  syncRound();
})();
