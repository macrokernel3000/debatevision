(() => {
  const tables = window.DebateVisionDiscussionTables ||= {};
  // The three bearings match the positions of the actual buttons around the dial.
  const bearings = [
    { label: "舉例", icon: '<circle cx="10" cy="10" r="5.6"/><path d="m14.3 14.3 6 6"/>' },
    { label: "找反例", icon: '<path d="m13.8 2-9 11h6.4L9.8 22l9.4-13H13z"/>' },
    { label: "補上條件", icon: '<path d="m12 3 9 5-9 5-9-5zM4 12l8 4.6 8-4.6M4 16l8 4.6 8-4.6"/>' }
  ];
  const glyph = path => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  const dial = `<div class="metaphor-dial">
    <div class="metaphor-dial-face" aria-hidden="true">
      <svg class="metaphor-dial-chart" viewBox="0 0 200 200" fill="none">
        <g stroke="#dec28a" opacity=".46"><circle cx="100" cy="100" r="71"/><circle cx="100" cy="100" r="51"/>
          <path d="M100 26v148M26 100h148M48 48l104 104m0-104L48 152M100 30l60.6 105H39.4z"/>
        </g>
        <g stroke="#d5bd87" fill="#a68b60"><path d="m100 57 6 37 37 6-37 6-6 37-6-37-37-6 37-6z"/><path fill="#3d6770" d="m100 57 6 37-6 6zm43 43-37 6-6-6zm-43 43-6-37 6-6zm-43-43 37-6 6 6z"/></g>
        <g class="metaphor-needle"><path d="m100 44 8 56-8 34-8-34z" fill="#724b3e" stroke="#fae9ad"/><path d="m100 44 8 56-8-3z" fill="#fff1b9"/><path d="m100 44-8 56 8-3z" fill="#bd8c4d"/><circle cx="100" cy="100" r="6" fill="#f6de9d" stroke="#493826" stroke-width="2"/></g>
      </svg>
    </div>
    <div class="discussion-choices" role="group" aria-label="選擇羅盤方位與推敲步驟"></div>
  </div>`;
  function render({ board, desk, api, round, saveRoundResult, cardName, cardLore, setChoices }) {
    const cards = [...board.querySelectorAll(".metaphor-cards .battle-card")];
    const concrete = api.metaphorVariant === "concrete";
    const steps = concrete
      ? ["舉一件生活中的事，說明哪裡相像。", "找出這個比喻不適用的情況。", "加上一個條件，把這句話說得更準確。"]
      : ["說明兩端的意思，再舉一個成立的例子。", "找出兩端都有出現卻不成立的例子。", "加上一個條件，重新說出完整命題。"];
    let phase = 0;
    board.classList.add("metaphor-observatory");
    const cardGroup = board.querySelector(".metaphor-cards");
    const sentence = board.querySelector(".metaphor-sentence");
    sentence.classList.add("metaphor-words");
    sentence.setAttribute("role", "group");
    sentence.setAttribute("aria-label", "本輪命題，選取詞語查看牌義");
    const reading = document.createElement("div");
    reading.className = "metaphor-reading";
    reading.hidden = true;
    reading.id = "metaphor-reading";
    reading.innerHTML = '<strong></strong><p class="metaphor-card-note" aria-live="polite"></p>';
    cardGroup.after(reading);
    const note = reading.querySelector("p");
    desk.innerHTML = `<div class="discussion-play metaphor-turn">
        ${dial}
        <div class="metaphor-course">
        <h3 class="metaphor-phase-title" tabindex="-1"></h3>
        <p class="discussion-prompt" aria-live="polite"></p>
        <label class="metaphor-condition" hidden>成立條件（選填）<input maxlength="80" placeholder="在什麼情況下成立？"></label>
        <p class="metaphor-kept-condition" hidden></p>
        <div class="metaphor-turn-actions">
          <button type="button" data-metaphor-back aria-label="回上一步">←</button>
          <button type="button" data-metaphor-next></button>
        </div>
        <div class="metaphor-finish" hidden>
          <button type="button" data-metaphor-retry>↻ 再挑戰同一句</button>
          <button type="button" data-metaphor-new>抽下一句 →</button>
        </div>
        <p class="metaphor-save-status" role="status" hidden></p></div>
      </div>`;
    let openWord = -1;
    setChoices(sentence, cards.map(cardName), (index) => {
      openWord = openWord === index ? -1 : index;
      reading.hidden = openWord < 0;
      cards.forEach((card, slot) => {
        const active = slot === openWord;
        card.classList.toggle("is-word-in-focus", active);
        card.querySelector(".metaphor-artifact-read").setAttribute("aria-expanded", String(active));
        sentence.children[slot].setAttribute("aria-pressed", String(active));
      });
      if (reading.hidden) return;
      reading.querySelector("strong").textContent = cardName(cards[index]);
      const lore = cardLore(cards[index]);
      note.textContent = index === 1 ? lore.replace(/\b[AC]\b/g, (slot) => `「${cardName(cards[slot === "A" ? 0 : 2])}」`) : lore;
    });
    cards.forEach((card, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "metaphor-artifact-read";
      button.innerHTML = `${glyph('<path d="M3 5.5q4-1.6 9 1.2 5-2.8 9-1.2v13q-4-1.6-9 1.2-5-2.8-9-1.2zM12 7v12"/>')}<span>牌義</span>`;
      button.setAttribute("aria-label", `讀取${cardName(card)}的牌義`);
      sentence.children[index].setAttribute("aria-controls", reading.id);
      button.setAttribute("aria-controls", reading.id);
      button.setAttribute("aria-expanded", "false");
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        sentence.children[index].click();
      });
      card.append(button);
    });
    const choices = desk.querySelector(".discussion-choices");
    const title = desk.querySelector(".metaphor-phase-title");
    const prompt = desk.querySelector(".discussion-prompt");
    const next = desk.querySelector("[data-metaphor-next]");
    const back = desk.querySelector("[data-metaphor-back]");
    const labels = bearings.map(bearing => bearing.label);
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
      prompt.hidden = phase === 3;
      prompt.textContent = steps[phase] || "";
      [...choices.children].forEach((button, slot) => {
        button.disabled = phase === 3;
        button.setAttribute("aria-pressed", String(slot === phase));
        button.classList.toggle("is-complete", slot < phase);
        if (slot === phase) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
      });
      back.disabled = phase === 0 || phase === 3;
      back.parentElement.hidden = phase === 3;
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
    [...choices.children].forEach((button, index) => {
      button.innerHTML = `${glyph(bearings[index].icon)}<span>${labels[index]}</span>`;
    });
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
