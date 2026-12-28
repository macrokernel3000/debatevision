(() => {
  if (document.body.dataset.playMode !== "where-am-i") return;
  const play = document.querySelector("#tabletopPlay");
  const grid = document.querySelector("#cardGrid");
  if (!play || !grid) return;
  const hostDialog = document.createElement("dialog");
  hostDialog.className = "case-host-confirm";
  hostDialog.setAttribute("aria-labelledby", "case-host-title");
  hostDialog.innerHTML = '<h3 id="case-host-title" data-ui-text="secret.host.title"></h3><p data-ui-text="secret.host.notice"></p><div><button type="button" data-host-cancel data-ui-text="secret.host.cancel"></button><button type="button" data-host-open data-ui-text="secret.host.open"></button></div>';
  window.DEBATE_UI_TEXT.renderStatic(hostDialog);
  play.append(hostDialog);
  function openHost() {
    if (stage === "result") grid.querySelector("[data-restart-secret]")?.click();
    stage = "keeper";
    update();
    grid.querySelector("#secretAnswerIndex")?.focus();
  }
  hostDialog.addEventListener("click", event => {
    const confirm = event.target.closest("[data-host-open]");
    if (!confirm && !event.target.closest("[data-host-cancel]")) return;
    hostDialog.close();
    if (confirm) openHost();
  });
  const questionLimit = 5;
  const journey = document.createElement("section");
  journey.className = "inference-journey";
  journey.setAttribute("aria-label", "推理解密流程");
  journey.innerHTML = `<nav aria-label="推理進度">
    <button type="button" data-inference-stage="keeper"><span aria-hidden="true">◈</span> 封存答案</button>
    <button type="button" data-inference-stage="clues"><span aria-hidden="true">⌕</span> 調查線索</button>
    <button type="button" data-inference-stage="result"><span aria-hidden="true">✦</span> 揭曉</button>
    </nav>
    <fieldset class="case-rules"><legend>本案規則</legend>
      <label><input type="radio" name="case-rule" value="practice" checked> 練習（不限猜）</label>
      <label><input type="radio" name="case-rule" value="challenge"> 挑戰（3 次猜測）</label>
      <small>猜錯 3 次揭曉；排除不扣次</small>
    </fieldset>
    <div class="case-console">
      <div class="case-envelope" aria-hidden="true"><span></span><b>密封</b></div>
      <div class="case-counter"><span>候選線索</span><strong data-case-count>—</strong></div>
      <div class="inference-action-bar">
      <strong class="inference-state" role="status"></strong>
      <button type="button" class="inference-primary" data-inference-next></button>
    </div></div><p class="case-save-status" data-case-save role="status" hidden></p>
    <section class="case-questions" aria-labelledby="case-question-prompt" hidden>
      <h3 id="case-question-prompt">主持人回答</h3>
      <p class="case-question-status" role="status"></p>
      <ol class="case-clue-marks" aria-label="本案五次提問">
        ${Array.from({length: questionLimit}, (_, i) => `<li><b>${i + 1}</b><span>未問</span></li>`).join("")}
      </ol>
      <div class="case-replies" role="group" aria-label="記下主持人的回答">
        <button type="button" data-clue-reply="是">是</button>
        <button type="button" data-clue-reply="否">否</button>
        <button type="button" data-clue-reply="不確定">不確定</button>
        <button type="button" data-clue-undo>撤回上次回答</button>
      </div>
    </section>`;
  play.prepend(journey);
  play.classList.add("case-room");
  const header = document.querySelector(".top-bar");
  if (header) new ResizeObserver(() => {
    play.style.setProperty("--case-header-height", `${header.offsetHeight}px`);
  }).observe(header);
  let stage = "keeper";
  let caseKey = null;
  let sealed = false;
  let mistakes = 0;
  let outcome = "revealed";
  let finished;
  const rules = journey.querySelector(".case-rules");
  const challenge = rules.querySelector('[value="challenge"]');
  const replies = [];
  const questions = journey.querySelector(".case-questions");
  const api = window.DebateVisionMobileApi;
  const boardDraft = api?.secretDraft;
  const draftKey = "debatevision:where-am-i:unfinished-v1";
  let draftId = null;
  let savedDraft = "";
  let draftNotice = "";

  function discardDraft() {
    draftId = null;
    savedDraft = "";
    try {
      if (history.state?.inferenceCase) history.replaceState({ ...history.state, inferenceCase:null }, "");
    } catch { /* The session copy is also removed independently. */ }
    try { sessionStorage.removeItem(draftKey); } catch { /* An obsolete case ID cannot resume. */ }
  }

  function checkpoint() {
    if (stage === "result" || (!caseKey && !challenge.checked)) {
      if (draftId) discardDraft();
      return;
    }
    if (!boardDraft) {
      draftNotice = "這一版無法暫存未結案件。仍可繼續遊玩，請在重新整理前結案。";
      return;
    }
    try {
      draftId ||= crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
      const value = JSON.stringify({ version:1, id:draftId, stage, sealed, challenge:challenge.checked,
        replies, mistakes, board:boardDraft.snapshot() });
      if (value !== savedDraft) sessionStorage.setItem(draftKey, value);
      if (history.state?.inferenceCase !== draftId) history.replaceState({ ...history.state, inferenceCase:draftId }, "");
      savedDraft = value;
      draftNotice = "";
    } catch {
      discardDraft();
      draftNotice = "瀏覽器無法暫存這一案。仍可繼續遊玩，請在重新整理前結案。";
    }
  }

  function validProgress(draft) {
    if (draft?.version !== 1 || typeof draft.id !== "string" || !draft.id || draft.id !== history.state?.inferenceCase) return false;
    if (!["keeper","clues"].includes(draft.stage) || typeof draft.sealed !== "boolean" || typeof draft.challenge !== "boolean") return false;
    if (!Array.isArray(draft.replies) || draft.replies.length > questionLimit ||
        !draft.replies.every(reply => ["是","否","不確定"].includes(reply))) return false;
    if (!Number.isInteger(draft.mistakes) || draft.mistakes < 0 || draft.mistakes > (draft.challenge ? 2 : 0)) return false;
    if (draft.challenge && draft.board?.wrong?.length > draft.mistakes) return false;
    if (draft.sealed) return Boolean(draft.board?.answer);
    return draft.stage === "keeper" && !draft.replies.length && !draft.mistakes &&
      !draft.board?.marking && !draft.board?.excluded?.length && !draft.board?.wrong?.length;
  }

  function selectDeck(deck) {
    if (deck === api.activeLibrary) return;
    api.activeLibrary = api.activePreview = deck;
    api.renderAll();
  }

  function resume() {
    if (performance.getEntriesByType("navigation")[0]?.type !== "reload") {
      discardDraft();
      return;
    }
    try {
      const raw = sessionStorage.getItem(draftKey);
      if (!raw && !history.state?.inferenceCase) return;
      if (!raw || raw.length > 256000) throw new Error();
      const draft = JSON.parse(raw);
      if (!validProgress(draft) || !boardDraft?.restore(draft.board, selectDeck)) throw new Error();
      draftId = draft.id;
      savedDraft = raw;
      stage = draft.stage;
      sealed = draft.sealed;
      mistakes = draft.mistakes;
      rules.querySelector(draft.challenge ? '[value="challenge"]' : '[value="practice"]').checked = true;
      replies.push(...draft.replies);
      caseKey = draft.board.pool[draft.board.answer - 1] || null;
    } catch {
      discardDraft();
      draftNotice = "上次的案件資料無法核對，可能是牌池或版本已更換。請主持人重新選牌開案。";
    }
  }

  function updateQuestions(selected, marking) {
    // The core replaces the board when a card is marked; its card key survives that redraw.
    const key = selected?.dataset.cardKey || null;
    if (key !== caseKey) {
      if (caseKey && draftId) discardDraft();
      replies.length = 0;
      caseKey = key;
      mistakes = 0;
      sealed = false;
      outcome = "revealed";
    }
    questions.hidden = stage !== "clues";
    if (questions.hidden) return;
    const remaining = questionLimit - replies.length;
    const status = questions.querySelector(".case-question-status");
    const message = remaining ? `還可問 ${remaining} 次`
      : marking ? "五次已問完，可以切換到猜答案。" : "五次已問完，點一張候選牌猜答案。";
    if (status.textContent !== message) status.textContent = message;
    questions.querySelectorAll("li").forEach((mark, i) => {
      mark.toggleAttribute("data-answered", i < replies.length);
      mark.querySelector("span").textContent = replies[i] || "未問";
    });
    for (const button of questions.querySelectorAll("[data-clue-reply]")) button.disabled = !remaining;
    questions.querySelector("[data-clue-undo]").disabled = !replies.length;
  }

  // Capture the result before the shared writer waits for its lock. A late completion
  // may belong to a case that has already been closed or replaced with a replay.
  window.DEBATE_INFERENCE_ROOM = Object.freeze({
    finishRound() {
      discardDraft();
      const result = { version:1, kind:"inference", completedAt:new Date().toISOString(),
        challenge:challenge.checked, outcome, questions:replies.length, guesses:mistakes };
      const current = finished = { result };
      return { result, confirm(id, persisted) {
        current.id = id;
        current.persisted = persisted;
        if (finished === current) update();
      } };
    },
    restore(id, result, persisted) {
      discardDraft();
      finished = { id, result:result?.kind === "inference" ? result : null, persisted };
    }
  });

  function validAnswer() {
    const input = grid.querySelector("#secretAnswerIndex");
    const value = Number(input?.value);
    return Boolean(input?.value && Number.isInteger(value) && value >= 1 && value <= Number(input.max));
  }

  function update() {
    const revealed = Boolean(grid.querySelector(".secret-board.is-revealed"));
    if (!revealed && finished) {
      finished = null;
      rules.querySelector('[value="practice"]').checked = true;
    }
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
    const labels = { solved:"成功破案", exhausted:"三次猜測用盡，未破案", revealed:"主持人揭曉答案" };
    const result = finished?.result;
    const clueState = marking ? "排除模式 · 點卡片作記號" : "猜測模式 · 點卡片作答";
    journey.querySelector(".inference-state").textContent = stage === "keeper"
      ? validAnswer() ? "答案已封存" : "主持人選一張秘密卡"
      : stage === "result" ? (labels[result?.outcome] || "答案揭曉") : clueState;
    if (finished?.id) journey.dataset.caseRound = finished.id;
    else delete journey.dataset.caseRound;
    const candidates = [...grid.querySelectorAll(".secret-place-option")];
    const selected = candidates[Number(grid.querySelector("#secretAnswerIndex")?.value) - 1];
    for (const candidate of candidates) {
      const hostChoice = stage === "keeper" && !sealed && candidate === selected;
      candidate.classList.toggle("is-host-choice", hostChoice);
      if (stage === "keeper") candidate.setAttribute("aria-pressed", String(hostChoice));
      else if (marking) candidate.setAttribute("aria-pressed", String(candidate.classList.contains("is-wrong")));
      else candidate.removeAttribute("aria-pressed");
    }
    updateQuestions(selected, marking);
    checkpoint();
    const save = journey.querySelector("[data-case-save]");
    const message = stage !== "result" ? draftNotice : finished?.persisted !== false ? "" :
      finished.id ? "瀏覽器暫時無法保存紀錄，關閉前可到活動紀錄匯出。" : "本局未能加入活動紀錄。";
    save.hidden = !message;
    save.textContent = message;
    rules.hidden = stage !== "keeper";
    rules.disabled = sealed;
    const remaining = candidates.filter((card) => !card.classList.contains("is-wrong")).length;
    journey.querySelector("[data-case-count]").textContent = `${remaining} / ${candidates.length}`;
    journey.querySelector(".case-envelope b").textContent = stage === "keeper" ? "密封" : stage === "clues" ? "調查"
      : result?.outcome === "exhausted" ? "未破案" : "結案";
    grid.dataset.caseMode = marking ? "exclude" : "guess";
    const toggle = grid.querySelector("[data-secret-mark-mode]");
    if (stage === "clues" && toggle) {
      toggle.textContent = marking ? "切換到猜答案" : "切換到排除";
      const hint = marking ? "點牌排除／恢復" : "點牌猜答案";
      grid.querySelector(".secret-candidate-hint").textContent = challenge.checked ? `${hint} · 剩 ${3 - mistakes} 次猜測` : hint;
    }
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
    sealed = true;
    const mode = grid.querySelector("[data-secret-mark-mode]");
    if (mode?.getAttribute("aria-pressed") !== "true") mode?.click();
    update();
    questions.querySelector("[data-clue-reply]:not(:disabled)")?.focus({ preventScroll: true });
    journey.scrollIntoView({ block: "start", behavior: "instant" });
  }

  journey.addEventListener("click", (event) => {
    const reply = event.target.closest("[data-clue-reply]");
    if (stage === "clues" && (reply || event.target.closest("[data-clue-undo]"))) {
      if (!reply) replies.pop();
      else if (replies.length < questionLimit) replies.push(reply.dataset.clueReply);
      update();
      if (reply?.disabled) questions.querySelector("[data-clue-undo]").focus({ preventScroll: true });
      else if (!reply && !replies.length) questions.querySelector("[data-clue-reply]").focus({ preventScroll: true });
      return;
    }
    const target = event.target.closest("button[data-inference-stage]")?.dataset.inferenceStage;
    if (target === "keeper") {
      if (sealed && stage === "clues") hostDialog.showModal();
      else openHost();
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
    if (card && stage === "clues" && grid.querySelector("[data-secret-mark-mode]")?.getAttribute("aria-pressed") === "false") {
      if (card.dataset.cardKey === caseKey) outcome = "solved";
      else if (challenge.checked) {
        mistakes += 1;
        if (mistakes === 3) {
          outcome = "exhausted";
          // Finish the bubbling click first so the board records the wrong card.
          const exhaustedCase = caseKey;
          setTimeout(() => {
            if (stage === "clues" && caseKey === exhaustedCase && mistakes === 3) grid.querySelector("[data-reveal-secret]")?.click();
          }, 0);
        }
      }
      return;
    }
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
  rules.addEventListener("change", update);
  window.addEventListener("hashchange", update);
  new MutationObserver(update).observe(grid, { childList: true });
  resume();
  update();
})();
