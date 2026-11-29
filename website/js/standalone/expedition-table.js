(() => {
  const tables = window.DebateVisionDiscussionTables ||= {};
  function render({ board, desk, cardName, cardLore, addCardNotes, setChoices }) {
    const environment = board.querySelector(".mobile-stage-lane .battle-card");
    const resources = [...board.querySelectorAll(".combo-results .battle-card, .survival-mini-list .battle-card")];
    const teams = [...board.querySelectorAll(".survival-group-title strong")];
    const key = JSON.stringify([environment?.dataset.cardKey, ...resources.map((card) => card.dataset.cardKey)]);
    const storageKey = "debatevision:expedition-turn-v1";
    const labels = ["選裝備", "提方案", "遇挑戰", "改方案", "出發"];
    const prompts = ["先選一張帶上路", "你會先做什麼？", "哪一步可能失敗？", "你要改哪一步？", teams.length ? "哪一隊出發？" : "方案準備好了"];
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
    desk.innerHTML = `<div class="discussion-brief expedition-mission"><h3></h3><p></p>
        <div class="expedition-cargo" role="group" aria-label="選一張資源"></div>
        <div class="discussion-notes" aria-label="卡牌說明"></div></div>
      <div class="discussion-play expedition-journey">
        <ol class="expedition-progress" aria-label="探險進度">${labels.map((label) => `<li>${label}</li>`).join("")}</ol>
        <div class="expedition-waypoint" aria-hidden="true">⌖</div>
        <h3 class="expedition-prompt" tabindex="-1"></h3>
        <p class="expedition-current-resource"></p>
        <div class="discussion-choices expedition-teams" role="group" aria-label="出發隊伍" hidden></div>
        <p class="expedition-outcome" role="status" hidden></p>
        <div class="expedition-actions"><button type="button" data-expedition-back>← 上一步</button><button type="button" data-expedition-next></button></div>
      </div>`;
    desk.querySelector(".discussion-brief h3").textContent = cardName(environment) || "自訂場景";
    desk.querySelector(".discussion-brief > p").textContent = cardLore(environment);
    const cargo = desk.querySelector(".expedition-cargo");
    const choices = resources.map((card, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "expedition-kit-choice";
      const art = card.querySelector(".card-art img");
      const image = document.createElement(art ? "img" : "span");
      if (art) { image.src = art.currentSrc || art.src; image.alt = ""; image.loading = "lazy"; }
      else image.textContent = card.querySelector(".card-art span")?.textContent || "◇";
      const name = document.createElement("strong");
      name.textContent = cardName(card);
      button.append(image, name);
      button.addEventListener("click", () => { selected = index; phase = 0; team = -1; update(); });
      cargo.append(button);
      return button;
    });
    addCardNotes(desk.querySelector(".discussion-notes"), resources);
    const teamChoices = desk.querySelector(".expedition-teams");
    setChoices(teamChoices, teams.map((name) => name.textContent.trim()), (index) => { team = index; update(); });
    const back = desk.querySelector("[data-expedition-back]");
    const next = desk.querySelector("[data-expedition-next]");
    function update() {
      desk.dataset.expeditionPhase = phase;
      board.dataset.expeditionPhase = phase;
      desk.querySelector(".expedition-prompt").textContent = prompts[phase];
      desk.querySelector(".expedition-waypoint").textContent = ["⌖", "➜", "?", "↺", "⚑"][phase];
      desk.querySelector(".expedition-current-resource").textContent = selected >= 0 ? cardName(resources[selected]) : "";
      choices.forEach((button, index) => {
        button.setAttribute("aria-pressed", String(index === selected));
        button.disabled = phase > 0;
        resources[index].classList.toggle("is-expedition-resource", index === selected);
      });
      [...desk.querySelectorAll(".expedition-progress li")].forEach((step, index) => {
        if (index === phase) step.setAttribute("aria-current", "step"); else step.removeAttribute("aria-current");
        step.classList.toggle("is-complete", index < phase);
      });
      teamChoices.hidden = phase !== 4 || !teams.length;
      [...teamChoices.children].forEach((button, index) => button.setAttribute("aria-pressed", String(index === team)));
      const outcome = desk.querySelector(".expedition-outcome");
      outcome.hidden = phase !== 4 || (teams.length > 0 && team < 0);
      outcome.textContent = team >= 0 ? `${teams[team].textContent.trim()}出發！` : "帶著你的方案出發！";
      back.hidden = phase === 0;
      next.disabled = selected < 0 || (phase === 4 && teams.length > 0 && team < 0);
      next.textContent = ["用這張提案 →", "交給隊友追問 →", "回應挑戰 →", "完成方案 →", "換人接力 ↻"][phase];
      save();
    }
    next.addEventListener("click", () => {
      if (next.disabled) return;
      if (phase === 4) { phase = 0; selected = -1; team = -1; } else phase++;
      update();
      desk.querySelector(".expedition-prompt").focus({ preventScroll: true });
    });
    back.addEventListener("click", () => { phase = Math.max(0, phase - 1); update(); desk.querySelector(".expedition-prompt").focus({ preventScroll: true }); });
    update();
  }
  tables["item-survival"] = render;
})();
