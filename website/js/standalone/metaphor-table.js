(() => {
  const tables = window.DebateVisionDiscussionTables ||= {};
  function render({ board, desk, api, round, saveRoundResult, cardName, cardLore, setChoices }) {
    const cards = [...board.querySelectorAll(".metaphor-cards .battle-card")];
    const concrete = api.metaphorVariant === "concrete";
    const steps = concrete
      ? ["舉一件生活中的事，說明哪裡相像。", "找出這個比喻不適用的情況。", "加上一個條件，把這句話說得更準確。"]
      : ["說明兩端的意思，再舉一個成立的例子。", "找出兩端都有出現卻不成立的例子。", "加上一個條件，重新說出完整命題。"];
    let phase = 0;
    board.classList.add("metaphor-observatory");
    const apparatus = document.createElement("div");
    apparatus.className = "metaphor-apparatus";
    apparatus.setAttribute("aria-hidden", "true");
    apparatus.innerHTML = '<div class="metaphor-orbit orbit-outer"></div><div class="metaphor-orbit orbit-inner"></div><div class="metaphor-constellation"><i></i><i></i><i></i></div>';
    board.prepend(apparatus);
    const sentence = board.querySelector(".metaphor-sentence");
    board.querySelector(".metaphor-cards").after(sentence);
    desk.innerHTML = `<div class="discussion-brief metaphor-reading"><h3>本輪命題</h3>
        <div class="metaphor-words" role="group" aria-label="命題與卡牌說明"></div>
        <p class="metaphor-card-note" aria-live="polite"></p>
      </div>
      <div class="discussion-play metaphor-turn">
        <div class="discussion-choices" role="group" aria-label="推敲步驟"></div>
        <div class="metaphor-phase-seal" aria-hidden="true"></div>
        <h3 class="metaphor-phase-title" tabindex="-1"></h3>
        <details class="metaphor-reasoning-hint"><summary>提示</summary><p class="discussion-prompt" aria-live="polite"></p></details>
        <label class="metaphor-condition" hidden>留下成立條件（選填）<input maxlength="80" placeholder="也可以只用口頭說明"></label>
        <p class="metaphor-kept-condition" hidden></p>
        <div class="metaphor-turn-actions">
          <button type="button" data-metaphor-back aria-label="回上一步">←</button>
          <button type="button" data-metaphor-next></button>
        </div>
        <div class="metaphor-finish" hidden>
          <button type="button" data-metaphor-retry>↻ 再挑戰同一句</button>
          <button type="button" data-metaphor-new>抽下一句 →</button>
        </div>
        <p class="metaphor-save-status" role="status" hidden></p>
      </div>`;
    const reading = desk.querySelector(".metaphor-words");
    const note = desk.querySelector(".metaphor-card-note");
    setChoices(reading, cards.map(cardName), (index) => {
      const lore = cardLore(cards[index]);
      note.textContent = index === 1 ? lore.replace(/\b[AC]\b/g, (slot) => `「${cardName(cards[slot === "A" ? 0 : 2])}」`) : lore;
      cards.forEach((card, slot) => card.classList.toggle("is-word-in-focus", slot === index));
    });
    cards.forEach((card, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "metaphor-artifact-read";
      button.textContent = "讀牌義";
      button.setAttribute("aria-label", `讀取${cardName(card)}的牌義`);
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        reading.children[index].click();
        note.scrollIntoView({ block: "nearest", behavior: "instant" });
      });
      card.append(button);
    });
    reading.children[1].click();
    const choices = desk.querySelector(".discussion-choices");
    const title = desk.querySelector(".metaphor-phase-title");
    const prompt = desk.querySelector(".discussion-prompt");
    const next = desk.querySelector("[data-metaphor-next]");
    const back = desk.querySelector("[data-metaphor-back]");
    const labels = ["舉例", "找反例", "補上條件"];
    const icons = ["✦", "↔", "✓", "✧"];
    const field = desk.querySelector(".metaphor-condition");
    const condition = field.querySelector("input");
    const kept = desk.querySelector(".metaphor-kept-condition");
    const status = desk.querySelector(".metaphor-save-status");
    condition.value = round?.draft?.condition || "";
    function updateDraft() {
      if (round) {
        round.draft = { phase, condition: condition.value };
        round.checkpoint?.();
      }
    }
    condition.addEventListener("input", updateDraft);
    function showCondition() {
      const saved = round?.result;
      kept.hidden = saved?.kind !== "metaphor" || (phase === 3 && !saved.condition);
      if (kept.hidden) return;
      kept.textContent = phase === 3 ? "成立條件 · " + saved.condition
        : (saved.condition ? "上次的成立條件 · " + saved.condition : "上次已完成命題。") + " 這次完成後才更新紀錄。";
    }
    function showPhase(index, moveFocus = false) {
      phase = index;
      desk.dataset.metaphorPhase = String(phase);
      board.dataset.constellationPhase = String(phase);
      title.textContent = phase === 3 ? "命題完成" : labels[phase];
      prompt.textContent = phase === 3 ? "挑戰同一句，或抽出新的命題。" : steps[phase];
      desk.querySelector(".metaphor-phase-seal").textContent = icons[phase];
      desk.querySelector(".metaphor-reasoning-hint").open = false;
      [...choices.children].forEach((button, slot) => {
        button.disabled = phase === 3;
        button.setAttribute("aria-pressed", String(slot === phase));
        button.classList.toggle("is-complete", slot < phase);
        if (slot === phase) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
      });
      back.disabled = phase === 0 || phase === 3;
      field.hidden = phase !== 2;
      if (phase !== 3) status.hidden = true;
      showCondition();
      next.hidden = phase === 3;
      next.textContent = ["找反例 →", "修正這句話 →", "完成這一輪 ✓"][phase] || "";
      desk.querySelector(".metaphor-finish").hidden = phase !== 3;
      if (moveFocus) title.focus({ preventScroll: true });
    }
    function editPhase(index, moveFocus = true) {
      showPhase(index, moveFocus);
      updateDraft();
    }
    function showStatus(message) {
      status.hidden = phase !== 3 || !message;
      status.textContent = message || "";
    }
    if (round) round.showMetaphorStatus = showStatus;
    setChoices(choices, labels, (index) => editPhase(index, false));
    back.addEventListener("click", () => editPhase(Math.max(0, phase - 1)));
    next.addEventListener("click", async () => {
      if (phase < 2) { editPhase(phase + 1); return; }
      if (phase !== 2) return;
      const result = { version: 1, kind: "metaphor", completedAt: new Date().toISOString() };
      if (condition.value.trim()) result.condition = condition.value.trim();
      if (round) {
        round.result = result;
        delete round.draft;
        round.checkpoint?.();
        round.metaphorStatus = "正在儲存成果…";
      }
      showPhase(3, true);
      showStatus("正在儲存成果…");
      let message;
      try {
        const saved = round && await saveRoundResult(round, result);
        message = saved?.persisted ? "已存入本場紀錄。"
          : saved?.changed ? "成果僅保留在這個分頁，關閉前請匯出紀錄。" : "找不到本場紀錄，成果未能儲存。";
      } catch { message = "成果未能儲存，請保留這個分頁並檢查瀏覽器儲存空間。"; }
      if (!round) showStatus(message);
      else if (round.result === result) {
        round.metaphorStatus = message;
        round.showMetaphorStatus(message);
      }
    });
    desk.querySelector("[data-metaphor-retry]").addEventListener("click", () => { condition.value = ""; editPhase(0); });
    desk.querySelector("[data-metaphor-new]").addEventListener("click", () => {
      document.querySelector('[data-discussion-link="setup"]').click();
      document.querySelector("[data-scene-draw]").click();
    });
    showPhase(round?.draft?.phase ?? (round?.result?.kind === "metaphor" ? 3 : 0));
    showStatus(round?.metaphorStatus);
    return (saved) => {
      if (!round || JSON.stringify(round.result) === JSON.stringify(saved)) return;
      round.result = saved;
      delete round.metaphorStatus;
      if (round.draft) showCondition();
      else showPhase(saved?.kind === "metaphor" ? 3 : 0);
      showStatus();
    };
  }
  tables["metaphor-compass"] = render;
})();
