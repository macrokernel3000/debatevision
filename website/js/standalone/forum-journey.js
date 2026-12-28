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
      <label hidden data-forum-archive>完場紀錄 <select aria-label="回顧完場紀錄"></select></label>
      <button type="button" class="forum-pro" data-forum-speaker="pro">正方發言 ▶</button>
      <button type="button" class="forum-con" data-forum-speaker="con">反方發言 ▶</button>
      <button type="button" data-forum-next>上場辯論 →</button>
    </div>`;
  const summary = document.createElement("section");
  summary.className = "forum-closing";
  summary.hidden = true;
  summary.innerHTML = `<h2>本場落幕</h2><div class="forum-recap-times"><div>正方 <strong data-forum-time="pro"></strong><small data-forum-lineup="pro"></small></div><div>反方 <strong data-forum-time="con"></strong><small data-forum-lineup="con"></small></div></div><p data-forum-topic></p><small data-forum-saved role="status"></small><button type="button" data-forum-save-again hidden>重試儲存</button><button type="button" data-forum-rematch>同一題，再辯一場 ↻</button>`;
  panel.prepend(summary);
  panel.prepend(journey);
  const clock = window.DEBATE_BOARD?.clock;
  const clockStatus = document.createElement("p");
  clockStatus.setAttribute("role", "status");
  clockStatus.hidden = true;
  journey.append(clockStatus);
  let stage = "prepare";
  let started = false;
  let reviewing = false;
  let currentResult;
  const archivePrefix = "debatevision:debate-board:match:";
  const archive = journey.querySelector("[data-forum-archive]");
  const select = archive.querySelector("select");
  function readArchive() {
    const records = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(archivePrefix)) continue;
      try {
        const item = JSON.parse(localStorage.getItem(key));
        if (item?.version === 1 && Number.isFinite(item.at) && typeof item.topic === "string"
          && ["pro", "con"].every(side => typeof item[side]?.clock === "string" && Array.isArray(item[side].seats))) records.push([key, item]);
      } catch { /* Other completed matches remain readable. */ }
    }
    return records.sort((a, b) => b[1].at - a[1].at || b[0].localeCompare(a[0]));
  }
  function refreshArchive() {
    let records;
    try { records = readArchive(); } catch { records = []; }
    const previous = select.value;
    select.replaceChildren(new Option("選擇一場", ""));
    const now = new Date();
    const today = now.toLocaleDateString("zh-TW");
    for (const [key, item] of records.slice(0, 20)) {
      const date = new Date(item.at);
      const day = date.toLocaleDateString("zh-TW");
      const time = date.toLocaleTimeString("zh-TW", { hour12: false });
      const shortDay = date.getFullYear() === now.getFullYear() ? `${date.getMonth() + 1}/${date.getDate()}` : day;
      const stamp = day === today ? time : shortDay + " " + time.slice(0, 5);
      const topic = item.topic || "未填辯題";
      const letters = Array.from(topic);
      const preview = letters.length > 14 ? letters.slice(0, 14).join("") + "…" : topic;
      const option = new Option(preview + " · " + stamp, key);
      option.title = topic + " · " + day + " " + time;
      select.add(option);
    }
    select.value = previous;
    archive.hidden = !records.length || stage === "debate";
  }
  function displayRecord(record, message) {
    summary.querySelector("[data-forum-topic]").textContent = record.topic || "未填辯題";
    for (const side of ["pro", "con"]) {
      summary.querySelector(`[data-forum-time="${side}"]`).textContent = record[side].clock;
      summary.querySelector(`[data-forum-lineup="${side}"]`).textContent = [record[side].team, ...record[side].seats].filter(Boolean).join(" · ");
    }
    summary.querySelector("[data-forum-saved]").textContent = message;
    summary.querySelector("[data-forum-rematch]").textContent = reviewing ? "返回本場準備" : "同一題，再辯一場 ↻";
  }
  const project = panel.querySelector("[data-debate-project]");
  const timer = panel.querySelector("#debate-stopwatch");
  const toolbar = panel.querySelector(".debate-view-toolbar");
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
  arena.append(toolbar, panel.querySelector(".debate-board-scroll"), podiums, summary);
  panel.append(arena);
  panel.classList.add("forum-room");
  function syncClocks() {
    let active = "none";
    for (const side of ["pro", "con"]) {
      const text = timer?.querySelector(`[data-stopwatch-display="${side}"]`)?.textContent || "00:00.0";
      const clock = arena.querySelector(`[data-forum-clock="${side}"]`);
      if (clock.textContent !== text) clock.textContent = text;
      const running = timer?.querySelector(`[data-stopwatch-side="${side}"]`)?.classList.contains("is-running");
      const button = arena.querySelector(`[data-forum-speaker="${side}"]`);
      const action = running ? "暫停 Ⅱ" : text === "00:00.0" ? "發言 ▶" : "繼續 ▶";
      const label = button.querySelector("small");
      if (label.textContent !== action) label.textContent = action;
      if (button.getAttribute("aria-pressed") !== String(Boolean(running))) {
        button.setAttribute("aria-pressed", String(Boolean(running)));
      }
      if (running) active = side;
    }
    if (arena.dataset.speaker !== active) arena.dataset.speaker = active;
  }
  if (timer) new MutationObserver(syncClocks).observe(timer, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  syncClocks();

  function update() {
    document.body.dataset.forumStage = stage;
    // Dock the optional controls in the arena, keeping the editor's floating clock.
    if (timer && stage === "debate" && timer.parentElement !== arena) toolbar.after(timer);
    if (timer && stage !== "debate" && timer.parentElement === arena) panel.append(timer);
    clock?.setStage(stage, started);
    summary.hidden = stage !== "closing";
    archive.hidden = select.options.length < 2 || (started && stage !== "closing");
    for (const button of journey.querySelectorAll("[data-forum-stage]")) {
      if (button.dataset.forumStage === "closing") button.disabled = !started && stage !== "closing";
      if (button.dataset.forumStage === stage) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    }
    journey.querySelector("[data-forum-next]").textContent = stage === "prepare" ? "上場辯論 →" : stage === "debate" ? "結束本場 ✓" : "調整下一場 →";
  }

  async function saveResult() {
    const retry = summary.querySelector("[data-forum-save-again]");
    const record = currentResult;
    displayRecord(record, "正在儲存本場…");
    try {
      // Old cached pages can receive this script before the new archive dependency.
      if (!window.DEBATE_BOARD_ARCHIVE) await import(new URL("./js/services/board-archive.js?v=20261202", document.baseURI).href);
      const result = await window.DEBATE_BOARD_ARCHIVE.create().save(record);
      if (currentResult === record && !reviewing) {
        retry.hidden = true;
        displayRecord(record, result.cleanupFailed ? "本場已儲存，舊紀錄清理未完成，請保留這個分頁。" : "已儲存本場。");
      }
    } catch {
      if (currentResult === record && !reviewing) {
        retry.hidden = false;
        displayRecord(record, "完場紀錄暫留在此頁，請檢查儲存空間後重試。");
      }
      return;
    }
    refreshArchive();
  }

  function show(next) {
    if (next === "closing" && stage === "closing") return;
    if (stage === "closing" && next !== "closing") {
      for (const side of ["pro", "con"]) timer?.querySelector(`[data-stopwatch-reset="${side}"]`)?.click();
      started = false;
      currentResult = undefined;
      reviewing = false;
      select.value = "";
    }
    stage = next;
    if (stage === "debate") started = true;
    const projected = panel.classList.contains("is-projecting");
    if ((next === "debate") !== projected) project.click();
    if (next === "closing") {
      currentResult = { version: 1, id: crypto.randomUUID?.() || Date.now() + "-" + Math.random().toString(36).slice(2), at: Date.now(), ...window.DEBATE_BOARD.matchLineup() };
      for (const side of ["pro", "con"]) {
        const toggle = timer?.querySelector(`[data-stopwatch-toggle="${side}"]`);
        if (toggle?.textContent === "暫停") toggle.click();
        currentResult[side].clock = timer?.querySelector(`[data-stopwatch-display="${side}"]`)?.textContent || "00:00.0";
      }
      timer?.querySelector("[data-stopwatch-hide]")?.click();
      saveResult();
    }
    update();
    (stage === "debate" ? arena : journey).scrollIntoView({ block: "start", behavior: "instant" });
  }

  select.addEventListener("change", () => {
    let entry;
    try { entry = readArchive().find(([key]) => key === select.value)?.[1]; } catch { /* It may have been removed in another tab. */ }
    if (!entry) { refreshArchive(); return; }
    reviewing = true;
    stage = "closing";
    summary.querySelector("[data-forum-save-again]").hidden = true;
    displayRecord(entry, "已儲存的完場紀錄");
    update();
  });
  window.addEventListener("storage", (event) => {
    if (event.key === null || event.key.startsWith(archivePrefix)) { refreshArchive(); update(); }
  });
  window.addEventListener("debatevision:board-archive-changed", () => { refreshArchive(); update(); });

  document.addEventListener("click", (event) => {
    if (stage === "debate" && event.target.closest("[data-stopwatch-open]") && timer && !timer.hidden) {
      timer.scrollIntoView({ block: "nearest" });
    }
  });

  panel.addEventListener("click", (event) => {
    const tab = event.target.closest("button[data-forum-stage]");
    const speaker = event.target.closest("[data-forum-speaker]");
    if (event.target.closest("[data-forum-save-again]")) { saveResult(); return; }
    if (event.target.closest("[data-forum-rematch]")) { show("prepare"); return; }
    if (tab) show(tab.dataset.forumStage);
    else if (speaker) {
      // Both controls share the same clock. It keeps ticking while hidden in debate.
      const toggle = timer?.querySelector(`[data-stopwatch-toggle="${speaker.dataset.forumSpeaker}"]`);
      if (toggle?.textContent !== "暫停") timer?.querySelector('[data-stopwatch-mode="debate"]')?.click();
      toggle?.click();
    } else if (event.target.closest("[data-forum-next]")) {
      if (stage === "closing") show("prepare");
      else show(stage === "prepare" ? "debate" : "closing");
    }
  });
  new MutationObserver(() => {
    if (stage !== "closing") stage = panel.classList.contains("is-projecting") ? "debate" : "prepare";
    if (stage === "debate") started = true;
    update();
  }).observe(panel, { attributes: true, attributeFilter: ["class"] });
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && stage === "debate" && !panel.classList.contains("is-projecting")) {
      stage = "prepare";
      update();
    }
  });
  const saved = clock?.resume(message => {
    clockStatus.hidden = !message;
    clockStatus.textContent = message;
  });
  if (saved) {
    stage = saved.stage;
    started = saved.started;
    // Previous drafts kept the clock open but visually hidden behind the podium.
    if (timer?.classList.contains("is-podium-clock")) {
      timer.classList.remove("is-podium-clock");
      timer.querySelector("[data-stopwatch-hide]").click();
    }
    if (stage === "debate" && !panel.classList.contains("is-projecting")) project.click();
  }
  refreshArchive();
  update();
})();
