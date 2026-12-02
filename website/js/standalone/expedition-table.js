(() => {
  const tables = window.DebateVisionDiscussionTables ||= {};
  const storageKey = "debatevision:expedition-turn-v2";
  function stored() {
    try {
      const data = JSON.parse(sessionStorage.getItem(storageKey));
      if (data && Array.isArray(data.drafts)) return data;
    } catch { /* A stale draft cannot identify a round. */ }
    return { active: null, drafts: [] };
  }
  function store(data) {
    try { sessionStorage.setItem(storageKey, JSON.stringify(data)); return true; }
    catch { return false; }
  }

  function render({ board, desk, round, saveRoundResult, cardName, cardLore, addCardNotes, setChoices }) {
    const landscape = board.querySelector(".mobile-stage-lane");
    const environment = landscape.querySelector(".battle-card");
    const resources = [...board.querySelectorAll(".combo-results .battle-card, .survival-mini-list .battle-card")];
    const teams = [...board.querySelectorAll(".survival-group-title strong")];
    const variant = teams.length ? "battle" : "survival";
    const owners = resources.map(card => teams.indexOf(card.closest(".survival-group-card")?.querySelector(".survival-group-title strong")));
    const labels = ["選裝備", "提方案", "遇挑戰", "改方案", "出發"];
    const prompts = ["挑一件隨行裝備", "說出行動的第一步", "隊友提出一項挑戰", "調整你的方案", teams.length ? "選擇出發隊伍" : "準備出發"];
    let phase = 0;
    let selected = -1;
    let team = -1;
    let finished = false;
    const previous = round?.expeditionDraft || ((!round?.result || round.resumeDraft) && round?.id &&
      stored().drafts.find(draft => draft?.id === round.id));
    function restoreResult(result) {
      if (result?.kind !== "expedition" || result.variant !== variant || !resources[result.equipmentSlot] ||
        owners[result.equipmentSlot] !== (result.team === null ? -1 : result.team - 1)) return false;
      selected = result.equipmentSlot;
      team = owners[selected];
      phase = 4;
      finished = true;
      return true;
    }
    if (previous && Number.isInteger(previous.phase) && labels[previous.phase]) {
      selected = Number.isInteger(previous.selected) && resources[previous.selected] ? previous.selected : -1;
      team = Number.isInteger(previous.team) && teams[previous.team] ? previous.team : -1;
      phase = selected >= 0 || (previous.phase === 4 && team >= 0) ? previous.phase : 0;
      if (phase === 4 && team >= 0 && owners[selected] !== team) selected = -1;
    } else restoreResult(round?.result);

    board.classList.add("expedition-field");
    if (!environment) landscape.innerHTML = '<div class="expedition-free-land"><h3>自訂異境</h3></div>';
    landscape.insertAdjacentHTML("beforeend", `<div class="expedition-bearing" aria-hidden="true"><i></i></div>
      <div class="expedition-map-trail" aria-hidden="true">${labels.map(() => "<i></i>").join("")}</div>`);
    const kit = board.querySelector(".combo-results, .survival-group-grid");
    const dock = document.createElement("section");
    dock.className = "expedition-hold";
    dock.innerHTML = '<header><h3>隨行裝備</h3><span></span></header>';
    dock.querySelector("span").textContent = teams.length ? `${teams.length} 組 · ${resources.length} 張` : `${resources.length} 張資源卡`;
    kit.before(dock);
    dock.append(kit);
    for (const list of kit.querySelectorAll(".survival-mini-list")) {
      list.tabIndex = 0;
      list.setAttribute("role", "region");
      list.setAttribute("aria-label", `${list.closest(".survival-group-card").querySelector(".survival-group-title strong").textContent}裝備`);
    }
    const choices = resources.map((card, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "expedition-kit-choice";
      button.setAttribute("aria-label", `選用${cardName(card)}`);
      button.addEventListener("click", () => { selected = index; team = -1; update(); });
      card.append(button);
      return button;
    });
    desk.innerHTML = `<div class="expedition-journey">
        <ol class="expedition-progress" aria-label="探險路線">${labels.map((label) => `<li><button type="button"><i aria-hidden="true"></i>${label}</button></li>`).join("")}</ol>
        <div class="expedition-turn"><div><span class="expedition-current-resource"></span><h3 class="expedition-prompt" tabindex="-1"></h3></div>
        <div class="expedition-actions"><button type="button" data-expedition-back>上一步</button><button type="button" data-expedition-next></button></div></div>
        <div class="discussion-choices expedition-teams" role="group" aria-label="出發隊伍" hidden></div>
        <div class="discussion-choices expedition-team-kit" role="group" aria-label="選取出發隊伍的裝備" hidden></div>
        <p class="expedition-outcome" role="status" hidden></p>
        <p class="expedition-save-status" role="status" hidden></p>
      </div><details class="expedition-log"><summary>探險手記</summary><p></p><div class="discussion-notes"></div></details>`;
    const notes = desk.querySelector(".expedition-log");
    notes.querySelector("p").textContent = cardLore(environment);
    addCardNotes(notes.querySelector(".discussion-notes"), resources);
    notes.hidden = !notes.querySelector("p").textContent && notes.querySelector(".discussion-notes").hidden;
    const teamChoices = desk.querySelector(".expedition-teams");
    const teamKit = desk.querySelector(".expedition-team-kit");
    const status = desk.querySelector(".expedition-save-status");
    function note(message) {
      status.textContent = message || "";
      status.hidden = !message;
    }
    setChoices(teamChoices, teams.map((name) => name.textContent.trim()), index => {
      team = index;
      if (owners[selected] === team) return complete();
      selected = -1;
      finished = false;
      note("");
      update();
      teamKit.querySelector("button")?.focus({ preventScroll:true });
    });
    const stops = [...desk.querySelectorAll(".expedition-progress li")];
    stops.forEach((stop, index) => stop.querySelector("button").addEventListener("click", () => go(index)));
    const pins = [...landscape.querySelectorAll(".expedition-map-trail i")];
    const back = desk.querySelector("[data-expedition-back]");
    const next = desk.querySelector("[data-expedition-next]");
    function persistDraft() {
      if (!round.id) return;
      const data = stored();
      const drafts = data.drafts.filter(item => item?.id !== round.id).slice(-34);
      if (round.expeditionDraft) drafts.push({id:round.id, ...round.expeditionDraft});
      const active = board.isConnected && desk.contains(next);
      if (!store({active:active ? round.id : data.active, drafts}) && active) note("本分頁無法保存續玩進度，重新整理後可能需要重新選擇。");
    }
    if (round) round.identified = persistDraft;
    async function complete() {
      if (finished || selected < 0 || owners[selected] !== team) return;
      finished = true;
      const result = {version:1, kind:"expedition", completedAt:new Date().toISOString(), variant, equipmentSlot:selected, team:team < 0 ? null : team + 1};
      if (round) round.result = result;
      update();
      note("正在儲存出發紀錄…");
      let message;
      try {
        const saved = round && await saveRoundResult(round, result);
        message = saved?.persisted ? "已存入本場紀錄。" : saved?.changed ? "成果僅保留在這個分頁，關閉前請匯出紀錄。" : "找不到本場紀錄，成果未能儲存。";
      } catch { message = "無法保存出發紀錄，請先保留這個分頁。"; }
      if (round?.result === result && finished && desk.contains(next)) note(message);
    }
    function update() {
      desk.dataset.expeditionPhase = phase;
      board.dataset.expeditionPhase = phase;
      desk.querySelector(".expedition-prompt").textContent = phase === 4 && team >= 0 && selected < 0 ? "選一件這一隊的裝備再出發" : prompts[phase];
      desk.querySelector(".expedition-current-resource").textContent = selected >= 0 ? cardName(resources[selected]) : "";
      choices.forEach((button, index) => {
        const picked = index === selected;
        button.setAttribute("aria-pressed", String(picked));
        button.textContent = picked ? "✓ 已選用" : "選用裝備";
        button.disabled = phase > 0;
        resources[index].classList.toggle("is-expedition-resource", picked);
      });
      stops.forEach((stop, index) => {
        if (index === phase) stop.setAttribute("aria-current", "step"); else stop.removeAttribute("aria-current");
        stop.classList.toggle("is-complete", index < phase);
        stop.querySelector("button").disabled = index >= phase;
        pins[index].className = index === phase ? "is-current" : index < phase ? "is-complete" : "";
      });
      teamChoices.hidden = phase !== 4 || !teams.length;
      [...teamChoices.children].forEach((button, index) => button.setAttribute("aria-pressed", String(index === team)));
      teamKit.hidden = phase !== 4 || team < 0 || selected >= 0;
      if (!teamKit.hidden) {
        const slots = resources.map((_, index) => index).filter(index => owners[index] === team);
        setChoices(teamKit, slots.map(index => cardName(resources[index])), index => { selected = slots[index]; complete(); });
      }
      const outcome = desk.querySelector(".expedition-outcome");
      outcome.hidden = !finished;
      outcome.textContent = finished ? `${team >= 0 ? teams[team].textContent.trim() : "探險者"}帶著「${cardName(resources[selected])}」出發！` : "";
      back.hidden = phase === 0;
      next.disabled = phase === 4 ? !finished : selected < 0;
      next.textContent = ["開始提案 →", "隊友追問 →", "回應挑戰 →", "完成方案 →", "換人接力 ↻"][phase];
      if (round) {
        round.expeditionDraft = finished ? null : {phase, selected, team};
        persistDraft();
      }
    }
    function go(index) {
      if (index < 4) { finished = false; note(""); }
      phase = selected < 0 && index < 4 ? 0 : index;
      if (phase === 4 && (!teams.length || (team >= 0 && owners[selected] === team))) complete();
      else update();
      desk.querySelector(".expedition-prompt").focus({ preventScroll: true });
    }
    next.addEventListener("click", () => {
      if (phase < 4) return go(phase + 1);
      selected = team = -1;
      go(0);
      choices[0]?.focus();
    });
    back.addEventListener("click", () => go(Math.max(0, phase - 1)));
    update();
    return saved => {
      if (!round || JSON.stringify(round.result) === JSON.stringify(saved)) return;
      round.result = saved;
      if (finished && restoreResult(saved)) { update(); note(""); }
    };
  }
  render.activeId = () => stored().active;
  render.clearActive = () => {
    const data = stored();
    store({active:null, drafts:data.drafts.filter(draft => draft?.id !== data.active)});
  };
  tables["item-survival"] = render;
})();
