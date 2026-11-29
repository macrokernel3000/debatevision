(() => {
  const tables = window.DebateVisionDiscussionTables ||= {};
  function render({ board, desk, api, cardName, cardLore, setChoices }) {
    const cards = [...board.querySelectorAll(".metaphor-cards .battle-card")];
    const concrete = api.metaphorVariant === "concrete";
    const steps = concrete
      ? ["說一件生活中的事，讓大家聽懂哪裡相像。", "換一人，找出這個比喻不適用的情況。", "加上一個條件，把這句話說得更準確。"]
      : ["說明兩端的意思，再舉一個成立的例子。", "換一人，找出兩端都有出現卻不成立的例子。", "加上一個條件，重新說出完整命題。"];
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
        <div class="metaphor-turn-actions">
          <button type="button" data-metaphor-back aria-label="回上一步">←</button>
          <button type="button" data-metaphor-next></button>
        </div>
        <div class="metaphor-finish" hidden>
          <button type="button" data-metaphor-retry>↻ 換人再說一次</button>
          <button type="button" data-metaphor-new>抽下一句 →</button>
        </div>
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
    function showPhase(index, moveFocus = false) {
      phase = index;
      desk.dataset.metaphorPhase = String(phase);
      board.dataset.constellationPhase = String(phase);
      title.textContent = phase === 3 ? "命題完成" : labels[phase];
      prompt.textContent = phase === 3 ? "換人挑戰同一句，或抽出新的命題。" : steps[phase];
      desk.querySelector(".metaphor-phase-seal").textContent = icons[phase];
      desk.querySelector(".metaphor-reasoning-hint").open = false;
      [...choices.children].forEach((button, slot) => {
        button.setAttribute("aria-pressed", String(slot === phase));
        button.classList.toggle("is-complete", slot < phase);
        if (slot === phase) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
      });
      back.disabled = phase === 0;
      next.hidden = phase === 3;
      next.textContent = ["交給另一人找反例 →", "修正這句話 →", "完成這一輪 ✓"][phase] || "";
      desk.querySelector(".metaphor-finish").hidden = phase !== 3;
      if (moveFocus) title.focus({ preventScroll: true });
    }
    setChoices(choices, labels, (index) => showPhase(index));
    back.addEventListener("click", () => showPhase(Math.max(0, phase - 1), true));
    next.addEventListener("click", () => showPhase(Math.min(3, phase + 1), true));
    desk.querySelector("[data-metaphor-retry]").addEventListener("click", () => showPhase(0, true));
    desk.querySelector("[data-metaphor-new]").addEventListener("click", () => document.querySelector('[data-discussion-link="setup"]').click());
    showPhase(0);
  }
  tables["metaphor-compass"] = render;
})();
