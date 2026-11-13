(() => {
  const api = window.DebateVisionMobileApi;
  const body = document.body;
  const mode = body.dataset.playMode;
  const desk = document.querySelector(".discussion-desk");
  if (!desk || api?.activeMode.id !== mode) return;

  const grid = document.querySelector("#cardGrid");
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
  let signature;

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

  function renderSurvival() {
    const environment = board.querySelector(".mobile-stage-lane .battle-card");
    const teams = [...board.querySelectorAll(".survival-group-title strong")];
    desk.innerHTML = `<div class="discussion-brief"><h3></h3><p></p></div>
      <div class="discussion-play"><h3>${teams.length ? "選出發隊伍" : "提出一個生存方案"}</h3>
        <ol>${teams.length
          ? "<li>各隊指出同一個異境最難通過的一關，再用自己的隊伍卡提出做法。</li><li>選出最有把握過關的隊伍。投票前，請另一隊指出方案還缺哪一項資源。</li>"
          : "<li>選一張資源卡，說出你會先處理哪個困難，以及會怎麼用這張卡。</li><li>請另一人指出什麼變化會讓這個做法失效，再說說你會改哪一步。</li>"}</ol>
        <div class="discussion-choices" role="group" aria-label="出發隊伍" hidden></div>
        <div class="discussion-notes" aria-label="卡牌說明"></div>
      </div>`;
    desk.querySelector(".discussion-brief h3").textContent = cardName(environment) || "自訂場景";
    desk.querySelector(".discussion-brief p").textContent = cardLore(environment) || "先約定你們在哪裡、現在最缺什麼，再用抽到的資源提出行動。";
    if (teams.length) {
      const choices = desk.querySelector(".discussion-choices");
      choices.hidden = false;
      setChoices(choices, teams.map((name) => name.textContent.trim()));
    }
    addCardNotes(desk.querySelector(".discussion-notes"), board.querySelectorAll(".combo-results .battle-card, .survival-mini-list .battle-card"));
  }

  function renderMetaphor() {
    const cards = [...board.querySelectorAll(".metaphor-cards .battle-card")];
    const concrete = api.metaphorVariant === "concrete";
    const steps = concrete
      ? ["說出一件真實發生過的事，讓大家聽懂這兩端哪一點相像。", "另一人舉出一種這個比喻不適用的情況。兩端在哪裡開始不一樣？", "補上一個條件，把比喻改成一句在那個條件下說得通的話。"]
      : ["先說明兩端的詞在這句話中各指什麼，再用具體情境說明這段關係。", "另一人提出一個兩端都出現、這段關係卻不成立的例子。", "把反例用來改寫這句話，說出關係在什麼條件下成立。"];
    desk.innerHTML = `<div class="discussion-brief metaphor-reading"><h3>本輪命題</h3>
        <p class="metaphor-reading-hint">點詞語看牌義。</p>
        <div class="metaphor-words" role="group" aria-label="命題與卡牌說明"></div>
        <p class="metaphor-card-note" aria-live="polite"></p>
      </div>
      <div class="discussion-play"><h3>從例子到修正</h3>
        <div class="discussion-choices" role="group" aria-label="推敲步驟"></div>
        <p class="discussion-prompt" aria-live="polite"></p>
      </div>`;
    const reading = desk.querySelector(".metaphor-words");
    const note = desk.querySelector(".metaphor-card-note");
    setChoices(reading, cards.map(cardName), (index) => {
      const lore = cardLore(cards[index]);
      note.textContent = index === 1 ? lore.replace(/\b[AC]\b/g, (slot) => `「${cardName(cards[slot === "A" ? 0 : 2])}」`) : lore;
      cards.forEach((card, slot) => card.classList.toggle("is-word-in-focus", slot === index));
    });
    reading.children[1].click();
    const prompt = desk.querySelector(".discussion-prompt");
    const choices = desk.querySelector(".discussion-choices");
    setChoices(choices, ["舉例", "找反例", "補上條件"], (index) => { prompt.textContent = steps[index]; });
    choices.firstElementChild.click();
  }

  function renderDuel() {
    const cards = [...board.querySelectorAll(".battle-card")];
    const standards = new Map([
      ["影響範圍", "各說明這張牌能影響誰、影響會有多大。"],
      ["迫切程度", "各說明少了這張牌，什麼問題會先出現。"],
      ["替代難度", "各提出一個替代方案，再說明它能做到多少。"]
    ]);
    desk.innerHTML = `<div class="discussion-brief"><h3>先訂一把尺</h3>
        <label class="discussion-standard">比較標準 <select></select></label>
        <p class="discussion-prompt" aria-live="polite"></p>
        <div class="discussion-notes" aria-label="卡牌說明"></div>
      </div>
      <div class="discussion-play"><h3>哪邊更符合這個標準？</h3>
        <p>先約定比較的情境。紅角、藍角各說一個理由，再一起判定。想比較結果會不會翻轉，可以保留兩張牌，換一把尺再來一次。</p>
        <div class="discussion-choices" role="group" aria-label="本輪判定"></div>
      </div>`;
    const picker = desk.querySelector("select");
    picker.replaceChildren(...[...standards.keys()].map((name) => new Option(name)));
    const choices = desk.querySelector(".discussion-choices");
    setChoices(choices, ["紅角", "藍角", "還需更多理由"]);
    function changeStandard() {
      desk.querySelector(".discussion-prompt").textContent = standards.get(picker.value);
      for (const choice of choices.children) choice.setAttribute("aria-pressed", "false");
    }
    picker.addEventListener("change", changeStandard);
    changeStandard();
    addCardNotes(desk.querySelector(".discussion-notes"), cards);
  }

  const render = { "item-survival": renderSurvival, "metaphor-compass": renderMetaphor, "importance-duel": renderDuel }[mode];
  function syncRound() {
    const again = inlineHistory && views.round.querySelector("[data-mobile-again]");
    if (again) again.textContent = "回開局設定";
    const result = grid.querySelector(boardSelector);
    if (board === result) return;
    board = result;
    desk.hidden = !board;
    if (!board) {
      signature = undefined;
      showScreen(screen, false);
      return;
    }
    const nextSignature = JSON.stringify([board.className, ...[...board.querySelectorAll(".battle-card")].map((card) => card.dataset.cardKey)]);
    if (nextSignature !== signature || screen !== "round") {
      signature = nextSignature;
      render();
      if (screen !== "round") showScreen("round");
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
    if (api.restoreHistoryItem(item) && inlineHistory) {
      signature = undefined;
      syncRound();
      showScreen("round");
    }
  }
  if (inlineHistory) views.history.addEventListener("click", replayRound, true);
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
