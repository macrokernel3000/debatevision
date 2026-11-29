(() => {
  const tables = window.DebateVisionDiscussionTables ||= {};
  function render({ board, desk, addCardNotes, setChoices }) {
    const cards = [...board.querySelectorAll(".battle-card")];
    const key = JSON.stringify(cards.map((card) => card.dataset.cardKey));
    const storageKey = "debatevision:duel-turn-v1";
    const standards = [
      { icon: "◎", name: "影響範圍", prompt: "誰幫得到更多人？" },
      { icon: "◷", name: "迫切程度", prompt: "現在最不能少了誰？" },
      { icon: "↔", name: "替代難度", prompt: "誰最難被取代？" }
    ];
    const labels = ["選標準", "紅角", "藍角", "判定", "結果"];
    let phase = 0;
    let standard = 0;
    let verdict = -1;
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || "null");
      if (saved?.key === key) {
        standard = Number.isInteger(saved.standard) && standards[saved.standard] ? saved.standard : 0;
        verdict = Number.isInteger(saved.verdict) && saved.verdict >= 0 && saved.verdict < 3 ? saved.verdict : -1;
        phase = Number.isInteger(saved.phase) && labels[saved.phase] ? saved.phase : 0;
        if (phase === 4 && verdict < 0) phase = 3;
      }
    } catch { /* Keep the current match usable if storage is unavailable. */ }
    function save() {
      try { sessionStorage.setItem(storageKey, JSON.stringify({ key, phase, standard, verdict })); } catch { /* Keep this match in memory. */ }
    }
    desk.innerHTML = `<div class="discussion-brief duel-judging-bench">
        <h3>用哪一把尺？</h3>
        <div class="duel-standards" role="group" aria-label="比較標準"></div>
        <label class="discussion-standard duel-standard-fallback" hidden>比較標準 <select></select></label>
        <p class="discussion-prompt"></p>
        <div class="discussion-notes" aria-label="卡牌說明"></div>
      </div>
      <div class="discussion-play duel-speaking-desk">
        <ol class="duel-progress" aria-label="對決進度">${labels.map((label) => `<li>${label}</li>`).join("")}</ol>
        <div class="duel-turn-medallion" aria-hidden="true">⚖</div>
        <h3 class="duel-turn-title" tabindex="-1"></h3>
        <p class="duel-turn-card"></p>
        <div class="discussion-choices duel-verdicts" role="group" aria-label="本輪判定" hidden></div>
        <p class="duel-outcome" role="status" hidden></p>
        <div class="duel-turn-actions"><button type="button" data-duel-back>← 上一步</button><button type="button" data-duel-next></button></div>
      </div>`;
    const standardButtons = standards.map((entry, index) => {
      const button = document.createElement("button");
      button.type = "button";
      const icon = document.createElement("span");
      icon.textContent = entry.icon;
      icon.setAttribute("aria-hidden", "true");
      const label = document.createElement("strong");
      label.textContent = entry.name;
      button.append(icon, label);
      button.addEventListener("click", () => { standard = index; phase = 0; verdict = -1; update(); });
      desk.querySelector(".duel-standards").append(button);
      return button;
    });
    const picker = desk.querySelector("select");
    picker.replaceChildren(...standards.map((entry) => new Option(entry.name)));
    picker.addEventListener("change", () => { standard = picker.selectedIndex; phase = 0; verdict = -1; update(); });
    const choices = desk.querySelector(".duel-verdicts");
    setChoices(choices, ["紅角", "藍角", "還需更多理由"], (index) => { verdict = index; phase = 4; update(); desk.querySelector(".duel-turn-title").focus({ preventScroll: true }); });
    const back = desk.querySelector("[data-duel-back]");
    const next = desk.querySelector("[data-duel-next]");
    function update() {
      desk.dataset.duelPhase = phase;
      board.dataset.duelPhase = phase;
      const names = cards.map((card) => card.querySelector("h3")?.textContent.trim() || "");
      picker.selectedIndex = standard;
      standardButtons.forEach((button, index) => button.setAttribute("aria-pressed", String(index === standard)));
      desk.querySelector(".discussion-prompt").textContent = standards[standard].prompt;
      [...desk.querySelectorAll(".duel-progress li")].forEach((step, index) => {
        if (index === phase) step.setAttribute("aria-current", "step"); else step.removeAttribute("aria-current");
        step.classList.toggle("is-complete", index < phase);
      });
      cards.forEach((card, index) => {
        card.classList.toggle("is-duel-speaker", phase === index + 1);
        card.classList.toggle("is-duel-winner", phase === 4 && verdict === index);
      });
      desk.querySelector(".duel-turn-medallion").textContent = ["⚖", "紅", "藍", "?", verdict === 2 ? "↺" : "★"][phase];
      desk.querySelector(".duel-turn-title").textContent = ["選定標準，開始對決", "紅角先說", "換藍角回應", "誰更符合這把尺？", verdict === 2 ? "再給一個理由" : `${verdict === 0 ? "紅角" : "藍角"}勝出`][phase];
      desk.querySelector(".duel-turn-card").textContent = phase === 1 ? names[0] : phase === 2 ? names[1] : "";
      choices.hidden = phase !== 3;
      [...choices.children].forEach((button, index) => button.setAttribute("aria-pressed", String(index === verdict)));
      const outcome = desk.querySelector(".duel-outcome");
      outcome.hidden = phase !== 4;
      outcome.textContent = verdict === 2 ? "同一組牌，再辯一次。" : `依「${standards[standard].name}」判定。`;
      back.hidden = phase === 0;
      next.hidden = phase === 3;
      next.textContent = ["紅角開始 →", "換藍角 →", "一起判定 →", "", verdict === 2 ? "繼續交鋒 ↻" : "換標準，再比一次 ↻"][phase];
      save();
    }
    next.addEventListener("click", () => {
      if (phase === 4) { phase = verdict === 2 ? 1 : 0; verdict = -1; } else phase++;
      update();
      desk.querySelector(".duel-turn-title").focus({ preventScroll: true });
    });
    back.addEventListener("click", () => { phase = Math.max(0, phase - 1); if (phase < 4) verdict = -1; update(); desk.querySelector(".duel-turn-title").focus({ preventScroll: true }); });
    addCardNotes(desk.querySelector(".discussion-notes"), cards);
    update();
  }
  tables["importance-duel"] = render;
})();
