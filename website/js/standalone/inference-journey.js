(() => {
  if (document.body.dataset.playMode !== "where-am-i") return;
  const play = document.querySelector("#tabletopPlay");
  const grid = document.querySelector("#cardGrid");
  if (!play || !grid) return;
  const journey = document.createElement("section");
  journey.className = "inference-journey";
  journey.setAttribute("aria-label", "推理解密流程");
  journey.innerHTML = `<nav aria-label="推理進度">
    <button type="button" data-inference-stage="keeper"><span aria-hidden="true">◈</span> 封存答案</button>
    <button type="button" data-inference-stage="clues"><span aria-hidden="true">⌕</span> 調查線索</button>
    <button type="button" data-inference-stage="result"><span aria-hidden="true">✦</span> 揭曉</button>
    </nav><div class="case-console">
      <div class="case-envelope" aria-hidden="true"><span></span><b>密封</b></div>
      <div class="case-counter"><span>候選線索</span><strong data-case-count>—</strong></div>
      <div class="inference-action-bar">
      <strong class="inference-state" role="status"></strong>
      <button type="button" class="inference-primary" data-inference-next></button>
    </div></div>`;
  play.prepend(journey);
  play.classList.add("case-room");
  let stage = "keeper";

  function validAnswer() {
    const input = grid.querySelector("#secretAnswerIndex");
    const value = Number(input?.value);
    return Boolean(input?.value && Number.isInteger(value) && value >= 1 && value <= Number(input.max));
  }

  function update() {
    const revealed = Boolean(grid.querySelector(".secret-board.is-revealed"));
    if (revealed) stage = "result";
    else if (!validAnswer()) stage = "keeper";
    else if (stage === "result") stage = "keeper";
    document.body.dataset.inferenceStage = stage;
    for (const button of journey.querySelectorAll("[data-inference-stage]")) {
      const target = button.dataset.inferenceStage;
      button.disabled = target === "clues" ? revealed || !validAnswer() : target === "result" && !revealed && !validAnswer();
      if (target === stage) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    }
    const next = journey.querySelector("[data-inference-next]");
    next.disabled = stage === "keeper" && !validAnswer();
    next.textContent = stage === "keeper" ? "封存，開始調查 →" : stage === "result" ? "再開一案 ↻" : "我要猜答案 →";
    const marking = grid.querySelector("[data-secret-mark-mode]")?.getAttribute("aria-pressed") === "true";
    journey.querySelector(".inference-state").textContent = stage === "keeper"
      ? validAnswer() ? "答案已封存" : "主持人選一張秘密卡"
      : stage === "result" ? "案件解開了" : marking ? "排除模式 · 點卡片作記號" : "猜測模式 · 點卡片作答";
    const candidates = [...grid.querySelectorAll(".secret-place-option")];
    const remaining = candidates.filter((card) => !card.classList.contains("is-wrong")).length;
    journey.querySelector("[data-case-count]").textContent = `${remaining} / ${candidates.length}`;
    journey.querySelector(".case-envelope b").textContent = stage === "keeper" ? "密封" : stage === "clues" ? "調查" : "結案";
    grid.dataset.caseMode = marking ? "exclude" : "guess";
    const banner = grid.querySelector(".secret-banner h2");
    if (banner && stage !== "result") banner.textContent = stage === "keeper" ? "秘密檔案" : "線索板";
  }

  function startClues() {
    if (!validAnswer()) return;
    const show = grid.querySelector("#secretShowAnswerNumber");
    if (show?.checked) {
      show.checked = false;
      show.dispatchEvent(new Event("change", { bubbles: true }));
    }
    stage = "clues";
    const mode = grid.querySelector("[data-secret-mark-mode]");
    if (mode?.getAttribute("aria-pressed") !== "true") mode?.click();
    update();
    grid.querySelector(".secret-place-option")?.focus({ preventScroll: true });
    journey.scrollIntoView({ block: "start", behavior: "instant" });
  }

  journey.addEventListener("click", (event) => {
    const target = event.target.closest("button[data-inference-stage]")?.dataset.inferenceStage;
    if (target === "keeper") {
      if (stage === "result") grid.querySelector("[data-restart-secret]")?.click();
      stage = "keeper";
      update();
      grid.querySelector("#secretAnswerIndex")?.focus();
    } else if (target === "clues") startClues();
    else if (target === "result") grid.querySelector("[data-reveal-secret]")?.click();
    else if (event.target.closest("[data-inference-next]")) {
      if (stage === "keeper") startClues();
      else if (stage === "result") grid.querySelector("[data-restart-secret]")?.click();
      else {
        const mode = grid.querySelector("[data-secret-mark-mode]");
        if (mode?.getAttribute("aria-pressed") === "true") mode.click();
        update();
        grid.querySelector(".secret-place-option:not(.is-wrong)")?.focus();
      }
    }
  });
  grid.addEventListener("click", (event) => {
    const card = event.target.closest(".secret-place-option");
    if (!card || stage !== "keeper") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const cards = [...grid.querySelectorAll(".secret-place-option")];
    const input = grid.querySelector("#secretAnswerIndex");
    input.value = String(cards.indexOf(card) + 1);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    update();
    journey.querySelector("[data-inference-next]").focus({ preventScroll: true });
  }, true);
  grid.addEventListener("input", update);
  new MutationObserver(update).observe(grid, { childList: true });
  update();
})();
