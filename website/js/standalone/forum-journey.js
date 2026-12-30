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
      <div hidden data-forum-archive role="group" aria-label="完場紀錄">
        <button type="button" data-forum-list="recent">最近</button>
        <button type="button" data-forum-list="pinned">釘選</button>
        <select aria-label="回顧完場紀錄"></select>
        <button type="button" data-forum-pin hidden><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m14 3 7 7-2 2-2-1-4 5v3l-8-8h3l5-4-1-2zM9 15l-6 6"/></svg></button>
        <small role="status"></small>
      </div>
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
  let displayedRecord, archiveBusy = false, archiveList = "recent";
  let matches = [], pinnedMatches = [];
  const archive = journey.querySelector("[data-forum-archive]");
  const select = archive.querySelector("select");
  const pin = archive.querySelector("[data-forum-pin]");
  const pinStatus = archive.querySelector("[role=status]");
  async function ensureArchive() {
    // Old cached pages can receive this script before the new archive dependency.
    if (!window.DEBATE_BOARD_ARCHIVE?.pinnedPrefix) await import(new URL("./js/services/board-archive.js?v=board-pins-v2", document.baseURI).href);
    return window.DEBATE_BOARD_ARCHIVE.create();
  }
  function updateArchive() {
    archive.hidden = (!matches.length && !pinnedMatches.length) || (started && stage !== "closing");
    const isCurrent = item => item.id === displayedRecord?.id;
    const pinned = pinnedMatches.some(isCurrent);
    pin.hidden = stage !== "closing";
    pin.disabled = archiveBusy || (!pinned && !matches.some(isCurrent));
    pin.title = pinned ? "取消釘選" : "釘選這場";
    pin.setAttribute("aria-label", pin.title);
    pin.setAttribute("aria-pressed", String(pinned));
  }
  function refreshArchive() {
    const service = window.DEBATE_BOARD_ARCHIVE;
    try { ({ matches, pinnedMatches } = service.create().list()); } catch { matches = []; pinnedMatches = []; }
    const recent = archiveList === "recent";
    const records = recent ? matches : pinnedMatches;
    for (const button of archive.querySelectorAll("[data-forum-list]")) {
      button.setAttribute("aria-pressed", String(button.dataset.forumList === archiveList));
    }
    const previous = select.value;
    select.disabled = !records.length;
    select.replaceChildren(new Option(records.length ? "選擇一場" : recent ? "尚無最近紀錄" : "尚無釘選", ""));
    const now = new Date();
    const today = now.toLocaleDateString("zh-TW");
    for (const item of records) {
      const key = (recent ? service.prefix : service.pinnedPrefix) + item.id;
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
      if (key === previous) option.selected = true;
    }
    updateArchive();
  }
  function displayRecord(record, message) {
    displayedRecord = record;
    pinStatus.textContent = "";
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
    updateArchive();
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
      const service = await ensureArchive();
      const result = await service.save(record);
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
      displayedRecord = undefined;
      pinStatus.textContent = "";
      reviewing = false;
      select.value = "";
    }
    stage = next;
    if (stage === "debate") started = true;
    const projected = panel.classList.contains("is-projecting");
    if ((next === "debate") !== projected) project.click();
    if (next === "closing") {
      if (archiveList !== "recent") { archiveList = "recent"; refreshArchive(); }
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

  archive.addEventListener("click", event => {
    const list = event.target.closest("[data-forum-list]")?.dataset.forumList;
    if (!list) return;
    archiveList = list;
    pinStatus.textContent = "";
    refreshArchive();
  });
  pin.addEventListener("click", async () => {
    const record = displayedRecord;
    const desired = pin.getAttribute("aria-pressed") !== "true";
    archiveBusy = pin.disabled = true;
    pinStatus.textContent = "";
    try {
      const service = await ensureArchive();
      const result = await service.setPinned(record, desired);
      if (result.needsConfirmation && displayedRecord === record && window.confirm("這場已不在最近紀錄，取消釘選會刪除最後一份紀錄。確定取消？")) {
        await service.setPinned(record, false, true);
        if (displayedRecord === record) displayRecord(record, "已取消釘選，這場僅留在此頁。");
      }
    } catch (error) {
      if (displayedRecord === record) pinStatus.textContent = error.name === "Error" ? error.message : "釘選未更新，請檢查儲存空間。";
    } finally {
      archiveBusy = false;
      refreshArchive();
    }
  });
  select.addEventListener("change", () => {
    refreshArchive();
    const entry = (archiveList === "recent" ? matches : pinnedMatches)[select.selectedIndex - 1];
    if (!entry) return;
    reviewing = true;
    stage = "closing";
    summary.querySelector("[data-forum-save-again]").hidden = true;
    displayRecord(entry, "已儲存的完場紀錄");
    update();
  });
  window.addEventListener("storage", (event) => {
    const service = window.DEBATE_BOARD_ARCHIVE;
    if (event.key === null || event.key.startsWith(service?.prefix) || event.key.startsWith(service?.pinnedPrefix)) refreshArchive();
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
  const loadArchive = () => ensureArchive().then(refreshArchive).catch(() => {});
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", loadArchive, { once: true });
  else loadArchive();
  update();
})();
