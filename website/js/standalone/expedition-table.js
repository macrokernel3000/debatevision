(() => {
  const tables = window.DebateVisionDiscussionTables ||= {};
  const storageKey = "debatevision:expedition-turn-v2";
  function stored() {
    try {
      const data = JSON.parse(sessionStorage.getItem(storageKey));
      if (data && Array.isArray(data.drafts)) return data;
    } catch { /* Keep playing when a previous browser session cannot be read. */ }
    return {active:null, drafts:[]};
  }
  function remember(active) {
    try { sessionStorage.setItem(storageKey, JSON.stringify({...stored(), active})); }
    catch { /* The drawn cards and saved history remain usable without a resume pointer. */ }
  }
  function render({board, desk, round, cardLore, addCardNotes}) {
    board.classList.add("expedition-field", "expedition-direct");
    const landscape = board.querySelector(".mobile-stage-lane");
    const environment = landscape.querySelector(".battle-card");
    const resources = [...board.querySelectorAll(".combo-results .battle-card, .survival-mini-list .battle-card")];
    if (!environment) landscape.innerHTML = '<div class="expedition-free-land"><h3>自訂異境</h3></div>';
    const challenge = cardLore(environment);
    if (challenge) {
      const prompt = document.createElement("p");
      prompt.className = "expedition-prompt";
      prompt.textContent = challenge;
      environment.querySelector(".card-title").append(prompt);
    }
    const kit = board.querySelector(".combo-results, .survival-group-grid");
    const dock = document.createElement("section");
    dock.className = "expedition-hold";
    dock.innerHTML = '<header><h3>本局職業與工具</h3><span></span><a class="expedition-history-link" href="#adventure-history">歷史紀錄 ↓</a></header>';
    document.querySelector(".history-panel").id = "adventure-history";
    dock.querySelector(".expedition-history-link").href = location.pathname + location.search + "#adventure-history";
    dock.querySelector("span").textContent = resources.length + " 張";
    if (board.classList.contains("survival-battle-board")) dock.querySelector("h3").textContent = "各隊資源";
    kit.before(dock);
    dock.append(kit);
    for (const list of kit.querySelectorAll(".survival-mini-list")) {
      list.tabIndex = 0;
      list.setAttribute("role", "region");
      list.setAttribute("aria-label", "隊伍卡牌");
    }
    // All drawn cards are ready to use together; no selected-card gate or guided phases.
    desk.innerHTML = '<div class="expedition-log discussion-notes"></div>';
    addCardNotes(desk.querySelector(".discussion-notes"), resources);
    if (round) {
      round.identified = () => { if (board.isConnected) remember(round.id); };
      if (round.id) round.identified();
    }
    return () => {};
  }
  render.activeId = () => stored().active;
  render.clearActive = () => remember(null);
  tables["item-survival"] = render;
})();
