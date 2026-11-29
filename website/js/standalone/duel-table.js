(() => {
  const tables = window.DebateVisionDiscussionTables ||= {};
  function render({ board, desk, addCardNotes, setChoices }) {
    const cards = [...board.querySelectorAll(".battle-card")];
    const key = JSON.stringify(cards.map((card) => card.dataset.cardKey));
    const storageKey = "debatevision:duel-turn-v1";
    const standards = [
      { icon: "◎", name: "影響範圍", prompt: "誰幫得到更多人？" },
      { icon: "◷", name: "迫切程度", prompt: "現在最不能少了誰？" },
      { icon: "↔", name: "替代難度", prompt: "誰最難被取代？" },
      { icon: "✧", name: "自行發想", prompt: "這次想從哪個面向比較？" }
    ];
    const labels = ["選面向", "紅角", "藍角", "判定", "結果"];
    const names = cards.map((card) => card.querySelector("h3")?.textContent.trim() || "");
    board.classList.add("duel-stage");
    cards.forEach((card, index) => {
      const podium = document.createElement("div");
      podium.className = "duel-podium";
      podium.dataset.corner = index === 0 ? "red" : "blue";
      card.before(podium);
      podium.append(card);
      const ribbon = document.createElement("span");
      ribbon.className = "duel-corner";
      ribbon.textContent = index === 0 ? "紅角" : "藍角";
      podium.append(ribbon);
    });
    const balance = board.querySelector(".vs-badge");
    balance.className = "duel-balance";
    balance.setAttribute("aria-hidden", "true");
    balance.innerHTML = '<div class="duel-beam"><i></i><i></i></div><span></span>';
    board.insertAdjacentHTML("beforeend", '<div class="duel-marquee"><strong></strong></div>');
    let phase = 0;
    let standard = 0;
    let verdict = -1;
    let customStandard = "";
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || "null");
      if (saved?.key === key) {
        customStandard = typeof saved.customStandard === "string" ? saved.customStandard.slice(0, 40) : "";
        standard = Number.isInteger(saved.standard) && standards[saved.standard] ? saved.standard : 0;
        verdict = Number.isInteger(saved.verdict) && saved.verdict >= 0 && saved.verdict < 3 ? saved.verdict : -1;
        phase = Number.isInteger(saved.phase) && labels[saved.phase] ? saved.phase : 0;
        if (phase === 4 && verdict < 0) phase = 3;
      }
    } catch { /* Keep the current match usable if storage is unavailable. */ }
    function save() {
      try { sessionStorage.setItem(storageKey, JSON.stringify({ key, phase, standard, verdict, customStandard })); } catch { /* Keep this match in memory. */ }
    }
    desk.innerHTML = `<div class="discussion-brief duel-judging-bench">
        <h3>考慮面向</h3>
        <div class="duel-standards" role="group" aria-label="考慮面向"></div>
        <label class="discussion-standard duel-standard-fallback" hidden>考慮面向 <select></select></label>
        <label class="duel-custom-standard" hidden><span>自訂面向</span><input type="text" maxlength="40" placeholder="例如：長期影響" /></label>
        <p class="discussion-prompt"></p>
        <div class="discussion-notes" aria-label="卡牌說明"></div>
      </div>
      <div class="discussion-play duel-speaking-desk">
        <ol class="duel-progress" aria-label="對決進度">${labels.map((label) => `<li>${label}</li>`).join("")}</ol>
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
    const customField = desk.querySelector(".duel-custom-standard");
    const customInput = customField.querySelector("input");
    customInput.value = customStandard;
    customInput.addEventListener("input", () => {
      customStandard = customInput.value.slice(0, 40);
      phase = 0;
      verdict = -1;
      update();
    });
    const choices = desk.querySelector(".duel-verdicts");
    setChoices(choices, ["紅角", "藍角", "還需更多理由"], (index) => { verdict = index; phase = 4; update(); desk.querySelector(".duel-turn-title").focus({ preventScroll: true }); });
    const back = desk.querySelector("[data-duel-back]");
    const next = desk.querySelector("[data-duel-next]");
    function update() {
      desk.dataset.duelPhase = phase;
      board.dataset.duelPhase = phase;
      picker.selectedIndex = standard;
      standardButtons.forEach((button, index) => button.setAttribute("aria-pressed", String(index === standard)));
      customField.hidden = standard !== 3;
      const aspect = standard === 3 && customStandard.trim() ? customStandard.trim() : standards[standard].name;
      desk.querySelector(".discussion-prompt").textContent = standard === 3 && customStandard.trim()
        ? `一起比較「${aspect}」。` : standards[standard].prompt;
      [...desk.querySelectorAll(".duel-progress li")].forEach((step, index) => {
        if (index === phase) step.setAttribute("aria-current", "step"); else step.removeAttribute("aria-current");
        step.classList.toggle("is-complete", index < phase);
      });
      cards.forEach((card, index) => {
        card.classList.toggle("is-duel-speaker", phase === index + 1);
        card.classList.toggle("is-duel-winner", phase === 4 && verdict === index);
      });
      board.dataset.verdict = phase === 4 ? ["red", "blue", "open"][verdict] : "";
      board.querySelector(".duel-marquee strong").textContent = ["開場對陣", "紅角發言", "藍角發言", "等待判定", verdict === 2 ? "延長交鋒" : `${verdict === 0 ? "紅角" : "藍角"}勝出`][phase];
      desk.querySelector(".duel-turn-title").textContent = ["選好面向，開始對決", "紅角先說", "換藍角回應", "誰更符合這個面向？", verdict === 2 ? "再給一個理由" : `${verdict === 0 ? "紅角" : "藍角"}勝出`][phase];
      desk.querySelector(".duel-turn-card").textContent = phase === 1 ? names[0] : phase === 2 ? names[1] : "";
      choices.hidden = phase !== 3;
      [...choices.children].forEach((button, index) => button.setAttribute("aria-pressed", String(index === verdict)));
      const outcome = desk.querySelector(".duel-outcome");
      outcome.hidden = phase !== 4;
      outcome.textContent = verdict === 2 ? "同一組牌，再辯一次。" : `依「${aspect}」判定。`;
      back.hidden = phase === 0;
      next.hidden = phase === 3;
      next.textContent = ["紅角開始 →", "換藍角 →", "一起判定 →", "", verdict === 2 ? "繼續交鋒 ↻" : "換面向，再比一次 ↻"][phase];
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
