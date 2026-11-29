(() => {
  if (document.body.dataset.playMode !== "debate-board") return;
  const panel = document.querySelector("#debateBoardPanel");
  if (!panel) return;
  const journey = document.createElement("section");
  journey.className = "forum-journey";
  journey.setAttribute("aria-label", "辯論流程");
  journey.innerHTML = `<nav aria-label="本場進度">
    <button type="button" data-forum-stage="prepare"><span aria-hidden="true">✎</span> 本場準備</button>
    <button type="button" data-forum-stage="debate"><span aria-hidden="true">◉</span> 開始交鋒</button>
    <button type="button" data-forum-stage="closing"><span aria-hidden="true">✓</span> 本場收尾</button>
    </nav><div class="forum-actions">
      <button type="button" class="forum-pro" data-forum-speaker="pro">正方發言 ▶</button>
      <button type="button" class="forum-con" data-forum-speaker="con">反方發言 ▶</button>
      <button type="button" data-forum-next>上場辯論 →</button>
    </div>`;
  const summary = document.createElement("section");
  summary.className = "forum-closing";
  summary.hidden = true;
  summary.innerHTML = `<h2>本場落幕</h2><div class="forum-recap-times"><div>正方 <strong data-forum-time="pro"></strong></div><div>反方 <strong data-forum-time="con"></strong></div></div><p data-forum-topic></p><button type="button" data-forum-rematch>同一題，再辯一場 ↻</button>`;
  panel.prepend(summary);
  panel.prepend(journey);
  let stage = "prepare";
  const project = panel.querySelector("[data-debate-project]");
  const timer = panel.querySelector("#debate-stopwatch");
  const arena = document.createElement("section");
  arena.className = "forum-stage";
  arena.setAttribute("aria-label", "辯論舞台");
  const podiums = document.createElement("div");
  podiums.className = "forum-podiums";
  for (const side of ["pro", "con"]) {
    const button = journey.querySelector(`[data-forum-speaker="${side}"]`);
    button.innerHTML = `<span>${side === "pro" ? "正方" : "反方"}</span><strong data-forum-clock="${side}">00:00.0</strong><small>發言 ▶</small>`;
    button.setAttribute("aria-label", `${side === "pro" ? "正方" : "反方"}發言`);
    podiums.append(button);
  }
  arena.append(panel.querySelector(".debate-view-toolbar"), panel.querySelector(".debate-board-scroll"), podiums, summary);
  panel.append(arena);
  panel.classList.add("forum-room");
  function syncClocks() {
    let active = "none";
    for (const side of ["pro", "con"]) {
      const text = timer?.querySelector(`[data-stopwatch-display="${side}"]`)?.textContent || "00:00.0";
      const clock = arena.querySelector(`[data-forum-clock="${side}"]`);
      if (clock.textContent !== text) clock.textContent = text;
      const running = timer?.querySelector(`[data-stopwatch-side="${side}"]`)?.classList.contains("is-running");
      arena.querySelector(`[data-forum-speaker="${side}"]`).setAttribute("aria-pressed", String(Boolean(running)));
      if (running) active = side;
    }
    arena.dataset.speaker = active;
  }
  if (timer) new MutationObserver(syncClocks).observe(timer, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  syncClocks();

  function update() {
    document.body.dataset.forumStage = stage;
    summary.hidden = stage !== "closing";
    for (const button of journey.querySelectorAll("[data-forum-stage]")) {
      if (button.dataset.forumStage === stage) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    }
    journey.querySelector("[data-forum-next]").textContent = stage === "prepare" ? "上場辯論 →" : stage === "debate" ? "結束本場 ✓" : "調整下一場 →";
  }

  function show(next) {
    stage = next;
    const projected = panel.classList.contains("is-projecting");
    if ((next === "debate") !== projected) project.click();
    if (next === "closing") {
      for (const side of ["pro", "con"]) {
        const toggle = timer?.querySelector(`[data-stopwatch-toggle="${side}"]`);
        if (toggle?.textContent === "暫停") toggle.click();
        summary.querySelector(`[data-forum-time="${side}"]`).textContent = timer?.querySelector(`[data-stopwatch-display="${side}"]`)?.textContent || "00:00.0";
      }
      timer?.querySelector("[data-stopwatch-hide]")?.click();
      summary.querySelector("[data-forum-topic]").textContent = panel.querySelector('[data-debate-field="topic"]').value;
    }
    update();
    journey.scrollIntoView({ block: "start", behavior: "instant" });
  }

  function newMatch() {
    for (const side of ["pro", "con"]) timer?.querySelector(`[data-stopwatch-reset="${side}"]`)?.click();
    show("prepare");
  }

  panel.addEventListener("click", (event) => {
    if (event.target.closest("[data-stopwatch-open]") && timer?.classList.contains("is-podium-clock")) {
      timer.hidden = true;
      timer.classList.remove("is-podium-clock");
    }
  }, true);

  panel.addEventListener("click", (event) => {
    const tab = event.target.closest("button[data-forum-stage]");
    const speaker = event.target.closest("[data-forum-speaker]");
    if (event.target.closest("[data-forum-rematch]")) { newMatch(); return; }
    if (tab) show(tab.dataset.forumStage);
    else if (speaker) {
      show("debate");
      // Keep the native clock rendering while the podium carries its display.
      if (timer?.hidden) {
        panel.querySelector(".debate-view-toolbar [data-stopwatch-open]").click();
        timer.classList.add("is-podium-clock");
        speaker.focus({ preventScroll: true });
      }
      timer?.querySelector('[data-stopwatch-mode="debate"]')?.click();
      const toggle = timer?.querySelector(`[data-stopwatch-toggle="${speaker.dataset.forumSpeaker}"]`);
      if (toggle?.textContent !== "暫停") toggle?.click();
    } else if (event.target.closest("[data-forum-next]")) {
      if (stage === "closing") newMatch();
      else show(stage === "prepare" ? "debate" : "closing");
    }
  });
  new MutationObserver(() => {
    if (stage !== "closing") stage = panel.classList.contains("is-projecting") ? "debate" : "prepare";
    update();
  }).observe(panel, { attributes: true, attributeFilter: ["class"] });
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && stage === "debate" && !panel.classList.contains("is-projecting")) {
      stage = "prepare";
      update();
    }
  });
  update();
})();
