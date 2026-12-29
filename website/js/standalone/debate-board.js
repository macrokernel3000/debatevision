(() => {
  const panel = document.querySelector("#debateBoardPanel");
  if (!panel) return;

  const storageKey = "debatevision:debate-board";
  const fieldPrefix = storageKey + ":field:";
  // 黑板正式排版規格：每欄 12 字、由上往下讀；整欄貼底並隨輸入向上增長。
  const topicColumnCapacity = 12;
  const defaults = {
    proCount: 3,
    conCount: 3,
    hideNames: false,
    proClosing: 0,
    conClosing: 0,
    topic: "本院認為，人工智慧的發展對教育利大於弊",
    proTeam: "正方隊伍",
    conTeam: "反方隊伍",
    pro1: "正方一辯",
    pro2: "正方二辯",
    pro3: "正方三辯",
    pro4: "正方四辯",
    pro5: "正方五辯",
    con1: "反方一辯",
    con2: "反方二辯",
    con3: "反方三辯",
    con4: "反方四辯",
    con5: "反方五辯"
  };

  function loadState() {
    const loaded = { ...defaults };
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) || "{}");
      for (const key of Object.keys(defaults)) {
        const legacy = stored?.[key] ?? (key.endsWith("Count") ? stored?.speakerCount : undefined);
        if (legacy !== undefined) loaded[key] = legacy;
      }
    } catch { /* A damaged legacy record does not prevent reading newer fields. */ }
    for (const key of Object.keys(defaults)) {
      try {
        const value = localStorage.getItem(fieldPrefix + key);
        if (value !== null) loaded[key] = JSON.parse(value);
      } catch { /* Keep the legacy value for this field. */ }
      if (typeof defaults[key] === "string" && typeof loaded[key] !== "string") loaded[key] = defaults[key];
    }
    for (const side of ["pro", "con"]) {
      const count = side + "Count", closing = side + "Closing";
      loaded[count] = Math.min(5, Math.max(1, Math.trunc(Number(loaded[count])) || 3));
      const seat = Number(loaded[closing]);
      loaded[closing] = Number.isInteger(seat) && seat > 0 && seat <= loaded[count] ? seat : 0;
    }
    loaded.hideNames = Boolean(loaded.hideNames);
    return loaded;
  }

  const state = loadState();
  const unsaved = new Set();
  const speakerFields = [
    ["pro1", "正方一辯", "pro", 1], ["pro2", "正方二辯", "pro", 2], ["pro3", "正方三辯", "pro", 3],
    ["pro4", "正方四辯", "pro", 4], ["pro5", "正方五辯", "pro", 5],
    ["con1", "反方一辯", "con", 1], ["con2", "反方二辯", "con", 2], ["con3", "反方三辯", "con", 3],
    ["con4", "反方四辯", "con", 4], ["con5", "反方五辯", "con", 5]
  ];

  function escapeAttribute(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll('"', "&quot;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  }

  function speakerInput([key, label, side, number]) {
    const isClosing = Number(state[`${side}Closing`]) === number;
    return `
      <div class="debate-speaker-entry">
        <label class="debate-speaker-name"><span>${label}</span><input type="text" data-debate-field="${key}" value="${escapeAttribute(state[key])}" maxlength="12" autocomplete="off" /></label>
        <label class="debate-closing-choice"><input type="checkbox" data-closing-side="${side}" data-closing-number="${number}"${isClosing ? " checked" : ""} /><span>標記結辯</span></label>
      </div>
    `;
  }

  function activeSpeakerFields(side) {
    const count = side === "pro" ? state.proCount : state.conCount;
    return speakerFields.filter(([, , fieldSide, number]) => fieldSide === side && number <= count);
  }

  function speakerColumn(side, number) {
    const chineseNumber = ["", "一", "二", "三", "四", "五"][number];
    const closingMark = Number(state[`${side}Closing`]) === number ? '<em class="debate-closing-mark" aria-label="結辯">結</em>' : "";
    return `<div class="debate-speaker is-${side}" data-speaker="${side}${number}"><b>${chineseNumber}辯</b>${closingMark}<strong></strong></div>`;
  }

  function renderStructure() {
    const nameInputs = panel.querySelector(".debate-name-inputs");
    nameInputs.innerHTML = `
      <section><h3>正方辯士</h3><div>${activeSpeakerFields("pro").map(speakerInput).join("")}</div></section>
      <section><h3>反方辯士</h3><div>${activeSpeakerFields("con").map(speakerInput).join("")}</div></section>
    `;

    const blackboard = panel.querySelector(".debate-blackboard");
    blackboard.className = `debate-blackboard${state.hideNames ? " hide-names" : ""}`;
    const proColumns = Array.from({ length: state.proCount }, (_, index) => speakerColumn("pro", state.proCount - index)).join("");
    const conColumns = Array.from({ length: state.conCount }, (_, index) => speakerColumn("con", index + 1)).join("");
    blackboard.innerHTML = `
      <div class="debate-side-seats is-pro" style="--seat-count:${state.proCount}">${proColumns}</div>
      <div class="debate-team is-pro"><b class="debate-team-label">隊伍</b><b class="debate-side-label">正方</b><strong data-team="proTeam"></strong></div>
      <div class="debate-topic"><small>辯題</small><strong class="debate-topic-copy"></strong></div>
      <div class="debate-team is-con"><b class="debate-team-label">隊伍</b><b class="debate-side-label">反方</b><strong data-team="conTeam"></strong></div>
      <div class="debate-side-seats is-con" style="--seat-count:${state.conCount}">${conColumns}</div>
    `;
  }

  function renderTopic() {
    const topic = state.topic || "請輸入辯題";
    panel.querySelector(".debate-mobile-topic strong").textContent = topic;
    const characters = Array.from(topic.replaceAll("\n", ""));
    const chunks = [];
    while (characters.length) chunks.push(characters.splice(0, topicColumnCapacity));
    const topicCopy = panel.querySelector(".debate-topic-copy");
    topicCopy.replaceChildren(...chunks.map((chunk, index) => {
      const column = document.createElement("span");
      column.className = index === 0 ? "is-first" : "is-following";
      column.dataset.capacity = String(topicColumnCapacity);
      column.textContent = chunk.join("");
      return column;
    }));
  }

  panel.innerHTML = `
    <div class="debate-board-editor">
      <div class="debate-board-editor-head">
        <div><h2>辯論黑板</h2></div>
      </div>
      <div class="debate-format-picker" aria-label="辯論人數制度">
        <label><span>正方人數</span><select data-side-count="pro">${[1, 2, 3, 4, 5].map((count) => `<option value="${count}"${state.proCount === count ? " selected" : ""}>${count} 位</option>`).join("")}</select></label>
        <label><span>反方人數</span><select data-side-count="con">${[1, 2, 3, 4, 5].map((count) => `<option value="${count}"${state.conCount === count ? " selected" : ""}>${count} 位</option>`).join("")}</select></label>
        <label class="debate-hide-names"><input type="checkbox" data-hide-names${state.hideNames ? " checked" : ""} /><span>不顯示名稱</span></label>
      </div>
      <label class="debate-topic-input"><span>本場辯題</span><textarea data-debate-field="topic" rows="2" maxlength="80">${escapeAttribute(state.topic)}</textarea></label>
      <details class="debate-name-editor" ${matchMedia("(min-width: 561px)").matches ? "open" : ""}>
        <summary>隊名、辯士與結辯設定</summary>
        <div class="debate-team-inputs">
          <label><span>正方隊伍名稱</span><input type="text" data-debate-field="proTeam" value="${escapeAttribute(state.proTeam)}" maxlength="12" /></label>
          <label><span>反方隊伍名稱</span><input type="text" data-debate-field="conTeam" value="${escapeAttribute(state.conTeam)}" maxlength="12" /></label>
        </div>
        <div class="debate-name-inputs"></div>
      </details>
      <p class="debate-save-status" role="status"></p>
    </div>
    <div class="debate-view-toolbar">
      <div><strong>本場座位圖</strong><span>設定完成後，切換到投影檢視開始辯論。</span></div>
      <button type="button" data-debate-project aria-pressed="false">開啟投影檢視</button>
      <button type="button" data-stopwatch-open aria-controls="debate-stopwatch" aria-expanded="false">雙方計時器</button>
    </div>
    <div class="debate-mobile-topic" data-ui-surface="mobile"><span>本場辯題</span><strong></strong><small>下方座位圖可左右滑動</small></div>
    <div class="debate-board-scroll" tabindex="0" aria-label="辯論座位黑板預覽">
      <div class="debate-blackboard"></div>
    </div>
  `;
  const dualStopwatch = window.DEBATE_DUAL_STOPWATCH?.create(panel);
  let projected = false;

  function setProjected(value) {
    projected = value;
    panel.classList.toggle("is-projecting", value);
    const button = panel.querySelector("[data-debate-project]");
    button.textContent = value ? "返回本場設定" : "開啟投影檢視";
    button.setAttribute("aria-pressed", String(value));
    panel.querySelector(".debate-board-editor").hidden = value;
    if (value) panel.querySelector(".debate-view-toolbar").scrollIntoView({ block: "start" });
  }

  panel.addEventListener("click", (event) => {
    if (event.target.closest("[data-debate-project]")) setProjected(!projected);
  });
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && projected && !event.target.closest(".debate-dual-stopwatch")) {
      setProjected(false);
      panel.querySelector("[data-debate-project]").focus({ preventScroll: true });
    }
  });

  function saveState(keys) {
    for (const key of keys) unsaved.add(key);
    const status = panel.querySelector(".debate-save-status");
    try {
      // Independent keys let two tabs synchronously edit different fields without replacing each other's work.
      for (const key of unsaved) {
        localStorage.setItem(fieldPrefix + key, JSON.stringify(state[key]));
        unsaved.delete(key);
      }
      status.textContent = "";
    } catch {
      status.textContent = "本場仍可使用，但目前無法儲存設定；重新整理前請保留辯題與名單。";
    }
  }

  function render() {
    renderTopic();
    panel.classList.toggle("hide-debate-names", state.hideNames);
    panel.querySelector(".debate-team-inputs").hidden = state.hideNames;
    panel.querySelector('[data-team="proTeam"]').textContent = state.proTeam || "隊伍名稱";
    panel.querySelector('[data-team="conTeam"]').textContent = state.conTeam || "隊伍名稱";
    for (const [key, label, side, number] of speakerFields) {
      const sideCount = side === "pro" ? state.proCount : state.conCount;
      if (number > sideCount) continue;
      panel.querySelector(`[data-speaker="${key}"] strong`).textContent = state[key] || label;
    }
  }

  panel.addEventListener("change", (event) => {
    const sideSelect = event.target.closest("[data-side-count]");
    const hideNames = event.target.closest("[data-hide-names]");
    const closing = event.target.closest("[data-closing-side]");
    if (!sideSelect && !hideNames && !closing) return;
    const changed = [];
    if (sideSelect) {
      const side = sideSelect.dataset.sideCount;
      changed.push(`${side}Count`);
      state[`${side}Count`] = Number(sideSelect.value);
      if (state[`${side}Closing`] > state[`${side}Count`]) {
        state[`${side}Closing`] = 0;
        changed.push(`${side}Closing`);
      }
    }
    if (hideNames) { state.hideNames = hideNames.checked; changed.push("hideNames"); }
    if (closing) {
      const key = `${closing.dataset.closingSide}Closing`;
      state[key] = closing.checked ? Number(closing.dataset.closingNumber) : 0;
      changed.push(key);
    }
    saveState(changed);
    renderStructure();
    render();
  });

  panel.addEventListener("input", (event) => {
    const input = event.target.closest("[data-debate-field]");
    if (!input) return;
    state[input.dataset.debateField] = input.value.trimStart();
    saveState([input.dataset.debateField]);
    render();
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== null && event.key !== storageKey && !event.key.startsWith(fieldPrefix)) return;
    const latest = loadState();
    const changed = Object.keys(defaults).filter(key => !unsaved.has(key) && state[key] !== latest[key]);
    if (!changed.length) return;
    for (const key of changed) state[key] = latest[key];
    if (changed.some(key => key.endsWith("Count") || key.endsWith("Closing"))) renderStructure();
    for (const input of panel.querySelectorAll("[data-debate-field]")) {
      if (changed.includes(input.dataset.debateField)) input.value = state[input.dataset.debateField];
    }
    for (const select of panel.querySelectorAll("[data-side-count]")) select.value = state[select.dataset.sideCount + "Count"];
    panel.querySelector("[data-hide-names]").checked = state.hideNames;
    render();
  });

  function matchLineup() {
    const lineup = { topic: state.topic };
    for (const side of ["pro", "con"]) {
      lineup[side] = {
        team: state.hideNames ? "" : state[side + "Team"],
        seats: activeSpeakerFields(side).map(([key, label,, number]) => {
          const name = state.hideNames ? label : state[key] || label;
          return name + (state[side + "Closing"] === number ? "（結辯）" : "");
        })
      };
    }
    return lineup;
  }

  function setActive(active) {
    panel.hidden = !active;
    if (!active) setProjected(false);
    dualStopwatch?.setActive(active);
    if (active) render();
  }

  renderStructure();
  render();
  window.DEBATE_BOARD = Object.freeze({ setActive, matchLineup, clock: dualStopwatch });
})();
