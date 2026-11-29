(() => {
  const tables = window.DebateVisionDiscussionTables ||= {};

  function render({ board, desk, cardName, cardLore, addCardNotes, setChoices }) {
    const landscape = board.querySelector(".mobile-stage-lane");
    const environment = landscape.querySelector(".battle-card");
    const resources = [...board.querySelectorAll(".combo-results .battle-card, .survival-mini-list .battle-card")];
    const teams = [...board.querySelectorAll(".survival-group-title strong")];
    const key = JSON.stringify([environment?.dataset.cardKey, ...resources.map((card) => card.dataset.cardKey)]);
    const storageKey = "debatevision:expedition-turn-v1";
    const labels = ["選裝備", "提方案", "遇挑戰", "改方案", "出發"];
    const prompts = ["挑一件隨行裝備", "說出行動的第一步", "隊友提出一項挑戰", "調整你的方案", teams.length ? "選擇出發隊伍" : "準備出發"];
    let phase = 0;
    let selected = -1;
    let team = -1;
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || "null");
      if (saved?.key === key) {
        selected = Number.isInteger(saved.selected) && resources[saved.selected] ? saved.selected : -1;
        phase = selected >= 0 && Number.isInteger(saved.phase) && labels[saved.phase] ? saved.phase : 0;
        team = Number.isInteger(saved.team) && teams[saved.team] ? saved.team : -1;
      }
    } catch { /* An unsaved round remains playable. */ }
    function save() {
      try { sessionStorage.setItem(storageKey, JSON.stringify({ key, phase, selected, team })); } catch { /* Keep this turn in memory. */ }
    }

    board.classList.add("expedition-field");
    if (!environment) landscape.innerHTML = '<div class="expedition-free-land"><h3>自訂異境</h3></div>';
    landscape.insertAdjacentHTML("beforeend", `<div class="expedition-bearing" aria-hidden="true"><i></i></div>
      <div class="expedition-map-trail" aria-hidden="true">${labels.map(() => "<i></i>").join("")}</div>`);
    const kit = board.querySelector(".combo-results, .survival-group-grid");
    const dock = document.createElement("section");
    dock.className = "expedition-hold";
    dock.innerHTML = '<header><h3>隨行裝備</h3><span></span></header>';
    dock.querySelector("span").textContent = teams.length ? `${teams.length} 組 · ${resources.length} 張` : `${resources.length} 張資源卡`;
    kit.before(dock);
    dock.append(kit);
    for (const list of kit.querySelectorAll(".survival-mini-list")) {
      list.tabIndex = 0;
      list.setAttribute("role", "region");
      list.setAttribute("aria-label", `${list.closest(".survival-group-card").querySelector(".survival-group-title strong").textContent}裝備`);
    }
    const choices = resources.map((card, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "expedition-kit-choice";
      button.setAttribute("aria-label", `選用${cardName(card)}`);
      button.addEventListener("click", () => { selected = index; team = -1; update(); });
      card.append(button);
      return button;
    });
    desk.innerHTML = `<div class="expedition-journey">
        <ol class="expedition-progress" aria-label="探險路線">${labels.map((label) => `<li><button type="button"><i aria-hidden="true"></i>${label}</button></li>`).join("")}</ol>
        <div class="expedition-turn"><div><span class="expedition-current-resource"></span><h3 class="expedition-prompt" tabindex="-1"></h3></div>
        <div class="expedition-actions"><button type="button" data-expedition-back>上一步</button><button type="button" data-expedition-next></button></div></div>
        <div class="discussion-choices expedition-teams" role="group" aria-label="出發隊伍" hidden></div>
        <p class="expedition-outcome" role="status" hidden></p>
      </div><details class="expedition-log"><summary>探險手記</summary><p></p><div class="discussion-notes"></div></details>`;
    const notes = desk.querySelector(".expedition-log");
    notes.querySelector("p").textContent = cardLore(environment);
    addCardNotes(notes.querySelector(".discussion-notes"), resources);
    notes.hidden = !notes.querySelector("p").textContent && notes.querySelector(".discussion-notes").hidden;
    const teamChoices = desk.querySelector(".expedition-teams");
    setChoices(teamChoices, teams.map((name) => name.textContent.trim()), (index) => { team = index; update(); });
    const stops = [...desk.querySelectorAll(".expedition-progress li")];
    stops.forEach((stop, index) => stop.querySelector("button").addEventListener("click", () => go(index)));
    const pins = [...landscape.querySelectorAll(".expedition-map-trail i")];
    const back = desk.querySelector("[data-expedition-back]");
    const next = desk.querySelector("[data-expedition-next]");
    function update() {
      desk.dataset.expeditionPhase = phase;
      board.dataset.expeditionPhase = phase;
      desk.querySelector(".expedition-prompt").textContent = prompts[phase];
      desk.querySelector(".expedition-current-resource").textContent = selected >= 0 ? cardName(resources[selected]) : "";
      choices.forEach((button, index) => {
        const picked = index === selected;
        button.setAttribute("aria-pressed", String(picked));
        button.textContent = picked ? "✓ 已選用" : "選用裝備";
        button.disabled = phase > 0;
        resources[index].classList.toggle("is-expedition-resource", picked);
      });
      stops.forEach((stop, index) => {
        if (index === phase) stop.setAttribute("aria-current", "step"); else stop.removeAttribute("aria-current");
        stop.classList.toggle("is-complete", index < phase);
        stop.querySelector("button").disabled = index >= phase;
        pins[index].className = index === phase ? "is-current" : index < phase ? "is-complete" : "";
      });
      teamChoices.hidden = phase !== 4 || !teams.length;
      [...teamChoices.children].forEach((button, index) => button.setAttribute("aria-pressed", String(index === team)));
      const outcome = desk.querySelector(".expedition-outcome");
      outcome.hidden = phase !== 4 || (teams.length > 0 && team < 0);
      outcome.textContent = team >= 0 ? `${teams[team].textContent.trim()}出發！` : "帶著你的方案出發！";
      back.hidden = phase === 0;
      next.disabled = selected < 0 || (phase === 4 && teams.length > 0 && team < 0);
      next.textContent = ["開始提案 →", "隊友追問 →", "回應挑戰 →", "完成方案 →", "換人接力 ↻"][phase];
      save();
    }
    function go(index) {
      phase = index;
      update();
      desk.querySelector(".expedition-prompt").focus({ preventScroll: true });
    }
    next.addEventListener("click", () => {
      if (phase < 4) return go(phase + 1);
      selected = team = -1;
      go(0);
      choices[0]?.focus();
    });
    back.addEventListener("click", () => go(Math.max(0, phase - 1)));
    update();
  }
  tables["item-survival"] = render;
})();
