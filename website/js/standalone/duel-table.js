(() => {
  const tables = window.DebateVisionDiscussionTables ||= {};
  function render({ board, desk, round, saveDuelResult, addCardNotes, setChoices }) {
    const cards = [...board.querySelectorAll(".battle-card")];
    const standards = [
      { icon: "◎", name: "影響範圍", prompt: "哪一方影響的人更多？" },
      { icon: "◷", name: "迫切程度", prompt: "眼前更不能少了哪一方？" },
      { icon: "↔", name: "替代難度", prompt: "哪一方更難被取代？" },
      { icon: "✧", name: "自行發想", prompt: "這次想從哪個面向比較？" }
    ];
    const labels = ["選面向", "紅角", "藍角", "判定", "結果"];
    const contexts = ["城市生活", "救援現場", "自行設定"];
    const verdictIds = ["red", "blue", "more-reasons"];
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
    let { phase = 0, standard = 0, verdict = -1, customStandard = "", context = 0, customContext = "" } = round?.draft || {};
    if (!round?.draft && round?.result?.kind === "duel") {
      verdict = verdictIds.indexOf(round.result.verdict);
      if (verdict >= 0) {
        phase = 4;
        standard = standards.findIndex((item) => item.name === round.result.aspect);
        if (standard === -1) { standard = 3; customStandard = round.result.aspect; }
        context = contexts.slice(0, 2).indexOf(round.result.context);
        if (context === -1 && round.result.context) {
          context = 2;
          customContext = round.result.context === "口頭約定" ? "" : round.result.context;
        }
      }
    }
    const aspectName = () => standard === 3 && customStandard.trim() ? customStandard.trim() : standards[standard].name;
    const contextName = () => context === 2 ? customContext.trim() || "口頭約定" : contexts[context] || "自由比較";
    desk.innerHTML = `<div class="discussion-brief duel-judging-bench">
        <details class="duel-comparison-settings"><summary><strong class="duel-comparison-summary"></strong><span>修改</span></summary>
        <fieldset class="duel-context-field"><legend>共同情境</legend><div class="duel-contexts"></div>
          <label class="duel-custom-context" hidden>自訂情境（選填）<input maxlength="40" placeholder="例如：地震後的第一晚"></label>
        </fieldset>
        <h3>考慮面向</h3>
        <div class="duel-standards" role="group" aria-label="考慮面向"></div>
        <label class="discussion-standard duel-standard-fallback" hidden>考慮面向 <select></select></label>
        <label class="duel-custom-standard" hidden><span>自訂面向</span><input type="text" maxlength="40" placeholder="例如：長期影響" /></label>
        </details>
        <p class="discussion-prompt"></p>
        <div class="discussion-notes" aria-label="卡牌說明"></div>
      </div>
      <div class="discussion-play duel-speaking-desk">
        <h3 class="duel-turn-title" tabindex="-1"></h3>
        <div class="discussion-choices duel-verdicts" role="group" aria-label="本輪判定" hidden></div>
        <p class="duel-outcome" role="status" hidden></p>
        <p class="duel-save-status" role="status" hidden></p>
        <details class="duel-speaking-guide"><summary>輪流發言</summary>
          <ol class="duel-progress" aria-label="對決進度">${labels.map((label) => `<li>${label}</li>`).join("")}</ol>
          <p class="duel-turn-card"></p>
          <div class="duel-turn-actions"><button type="button" data-duel-back>← 上一步</button><button type="button" data-duel-next></button></div>
        </details>
        <button type="button" data-duel-retry hidden>同卡再辯 ↻</button>
      </div>`;
    const comparisonSettings = desk.querySelector(".duel-comparison-settings");
    comparisonSettings.open = Boolean(round?.draft && (phase > 0 || context === 2 || standard === 3));
    const contextChoices = desk.querySelector(".duel-contexts");
    const contextField = desk.querySelector(".duel-custom-context");
    const contextInput = contextField.querySelector("input");
    contextInput.value = customContext;
    function reviseComparison() {
      phase = 0;
      verdict = -1;
      update();
    }
    setChoices(contextChoices, contexts, (index) => {
      if (index === context || phase === 4) return;
      context = index;
      reviseComparison();
    });
    contextInput.addEventListener("input", () => {
      customContext = contextInput.value.slice(0, 40);
      reviseComparison();
    });
    const standardButtons = standards.map((entry, index) => {
      const button = document.createElement("button");
      button.type = "button";
      const icon = document.createElement("span");
      icon.textContent = entry.icon;
      icon.setAttribute("aria-hidden", "true");
      const label = document.createElement("strong");
      label.textContent = entry.name;
      button.append(icon, label);
      button.addEventListener("click", () => { standard = index; reviseComparison(); });
      desk.querySelector(".duel-standards").append(button);
      return button;
    });
    const picker = desk.querySelector("select");
    picker.replaceChildren(...standards.map((entry) => new Option(entry.name)));
    picker.addEventListener("change", () => { standard = picker.selectedIndex; reviseComparison(); });
    const customField = desk.querySelector(".duel-custom-standard");
    const customInput = customField.querySelector("input");
    customInput.value = customStandard;
    customInput.addEventListener("input", () => {
      customStandard = customInput.value.slice(0, 40);
      reviseComparison();
    });
    const choices = desk.querySelector(".duel-verdicts");
    const saveStatus = desk.querySelector(".duel-save-status");
    setChoices(choices, ["紅角", "藍角", "暫不分勝負"], async (index) => {
      if (phase === 4) return;
      verdict = index;
      phase = 4;
      const result = { version: 1, kind: "duel", completedAt: new Date().toISOString(), context: contextName(), aspect: aspectName(), verdict: verdictIds[index] };
      if (round) round.result = result;
      update();
      saveStatus.textContent = "正在儲存判定…";
      saveStatus.hidden = false;
      const title = desk.querySelector(".duel-turn-title");
      title.focus({ preventScroll: true });
      title.scrollIntoView({ block: "center", behavior: "instant" });
      let message;
      try {
        const saved = round && await saveDuelResult(round, result);
        message = saved?.persisted ? "判定已存入本場活動紀錄。"
          : saved?.changed ? "判定僅保留在這個分頁，請在關閉前匯出紀錄。" : "找不到本場紀錄，判定僅顯示在本頁。";
      } catch { message = "判定未能儲存，請保留這個分頁並檢查瀏覽器儲存空間。"; }
      if (phase === 4 && round?.result === result) saveStatus.textContent = message;
      else if (!round) saveStatus.textContent = message;
    });
    const guide = desk.querySelector(".duel-speaking-guide");
    // Old unfinished drafts keep their speaking position; new rounds need no guide.
    guide.open = phase > 0 && phase < 4;
    const retry = desk.querySelector("[data-duel-retry]");
    const back = desk.querySelector("[data-duel-back]");
    const next = desk.querySelector("[data-duel-next]");
    function update() {
      desk.dataset.duelPhase = phase;
      board.dataset.duelPhase = phase;
      [...contextChoices.children].forEach((button, index) => {
        button.setAttribute("aria-pressed", String(index === context));
        button.disabled = phase === 4;
      });
      contextField.hidden = context !== 2;
      contextInput.readOnly = phase === 4;
      picker.selectedIndex = standard;
      standardButtons.forEach((button, index) => {
        button.setAttribute("aria-pressed", String(index === standard));
        button.disabled = phase === 4;
      });
      picker.disabled = phase === 4;
      customInput.readOnly = phase === 4;
      customField.hidden = standard !== 3;
      const aspect = aspectName();
      desk.querySelector(".duel-comparison-summary").textContent = `${contextName()} · ${aspect}`;
      comparisonSettings.querySelector("summary > span").textContent = phase === 4 ? "查看" : "修改";
      const premise = context < 0 ? "自由比較" : `在「${contextName()}」的情境下`;
      const question = standard === 3 && customStandard.trim() ? `哪一方更符合「${aspect}」？` : standards[standard].prompt;
      desk.querySelector(".discussion-prompt").textContent = `${premise}，${question}`;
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
      desk.querySelector(".duel-turn-title").textContent = ["記錄判定", "記錄判定", "記錄判定", "記錄判定", verdict === 2 ? "再給一個理由" : `${verdict === 0 ? "紅角" : "藍角"}勝出`][phase];
      desk.querySelector(".duel-turn-card").textContent = phase === 1 ? names[0] : phase === 2 ? names[1] : "";
      choices.hidden = phase === 4;
      guide.hidden = phase === 4;
      retry.hidden = phase !== 4;
      [...choices.children].forEach((button, index) => button.setAttribute("aria-pressed", String(index === verdict)));
      const outcome = desk.querySelector(".duel-outcome");
      outcome.hidden = phase !== 4;
      outcome.textContent = `${contextName()} · 依「${aspect}」判定${verdict === 2 ? "，暫不分勝負：兩方相當，或需要更多理由。" : "。"}`;
      if (phase !== 4) saveStatus.hidden = true;
      back.hidden = phase === 0 || phase === 4;
      next.hidden = phase === 3;
      next.textContent = ["紅角開始 →", "換藍角 →", "一起判定 →", "", verdict === 2 ? "繼續交鋒 ↻" : "同卡再辯 ↻"][phase];
      if (round) {
        round.draft = { phase, standard, verdict, customStandard, context, customContext };
        round.checkpoint?.();
      }
    }
    retry.addEventListener("click", () => {
      if (context < 0) context = 0;
      phase = 0;
      verdict = -1;
      guide.open = false;
      update();
      desk.querySelector(".duel-turn-title").focus({ preventScroll: true });
    });
    next.addEventListener("click", () => {
      if (phase === 4) {
        if (context < 0) context = 0;
        phase = verdict === 2 ? 1 : 0;
        verdict = -1;
      } else phase++;
      update();
      desk.querySelector(".duel-turn-title").focus({ preventScroll: true });
    });
    back.addEventListener("click", () => { phase = Math.max(0, phase - 1); if (phase < 4) verdict = -1; update(); desk.querySelector(".duel-turn-title").focus({ preventScroll: true }); });
    addCardNotes(desk.querySelector(".discussion-notes"), cards);
    update();
  }
  tables["importance-duel"] = render;
})();
