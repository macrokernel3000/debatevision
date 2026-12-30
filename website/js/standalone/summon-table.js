(() => {
  function create(result, save, actions) {
    const brief = result.querySelector(".summon-brief");
    const description = brief.querySelector(".summon-brief-text");
    const conditions = brief.querySelector("details");
    const turn = result.querySelector(".summon-turn");
    const progress = [...turn.querySelectorAll(".summon-turn-steps li")];
    const steps = [...turn.querySelectorAll(".summon-turn-step")];
    const next = turn.querySelector("[data-summon-turn-next]");
    const back = turn.querySelector("[data-summon-turn-back]");
    const roster = document.createElement("section");
    roster.className = "summon-roster";
    roster.innerHTML = '<h3>召喚陣容</h3><details class="summon-challenges"><summary>查看角色能力</summary><ol></ol></details>';
    const abilities = roster.querySelector("details");
    // Keep the task itself before the cards; optional suggestions follow the roster.
    roster.append(conditions);
    const finish = document.createElement("button");
    finish.type = "button";
    finish.className = "summon-back summon-primary";
    finish.dataset.summonComplete = "";
    finish.textContent = "完成本局 ✓";
    next.after(finish);
    const conclusion = document.createElement("section");
    conclusion.className = "summon-conclusion";
    conclusion.hidden = true;
    conclusion.innerHTML = '<span class="summon-completion-seal" aria-hidden="true">✓</span><h3 tabindex="-1">本局完成</h3><p data-summon-finished-mission></p><h4>標記一位角色（可略過）</h4><div class="summon-proposal-options" role="group" aria-label="標記一位角色（可略過）"></div><p role="status" data-summon-save-status></p><div class="summon-turn-actions"><button type="button" class="summon-back summon-primary" data-summon-finish-again>同題再召喚</button><button type="button" class="summon-back" data-summon-finish-new>換挑戰</button></div>';
    turn.append(conclusion);
    let roles = [];
    let phase = 0;
    let turns = 0;
    let completed;
    let saving = false;
    let revision = 0;
    let saveStatus = "";
    const pendingResults = new Map();

    function restore(draft) {
      revision++;
      saving = false;
      saveStatus = "";
      phase = Number.isInteger(draft?.phase) && draft.phase >= 0 ? Math.min(draft.phase, steps.length - 1) : 0;
      turns = Number.isInteger(draft?.turns) ? Math.max(0, Math.min(998, draft.turns)) : 0;
      completed = draft?.completed?.kind === "summon" ? draft.completed : undefined;
    }

    function render() {
      for (const [index, step] of steps.entries()) {
        step.hidden = index !== phase || Boolean(completed);
        if (index === phase) progress[index].setAttribute("aria-current", "step");
        else progress[index].removeAttribute("aria-current");
      }
      progress[0].parentElement.hidden = Boolean(completed);
      back.hidden = phase === 0 || Boolean(completed);
      back.disabled = saving;
      next.hidden = Boolean(completed);
      next.textContent = steps[phase].dataset.next;
      next.disabled = saving;
      finish.hidden = phase !== steps.length - 1 || Boolean(completed);
      finish.disabled = saving;
      conclusion.hidden = !completed;
      if (completed) {
        const options = conclusion.querySelector(".summon-proposal-options");
        options.replaceChildren(...roles.map((card, slot) => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "summon-back";
          button.dataset.summonProposal = String(slot);
          button.textContent = card.querySelector("h3").textContent;
          button.setAttribute("aria-pressed", String(slot === completed.proposalSlot));
          button.disabled = saving;
          return button;
        }));
        for (const button of conclusion.querySelectorAll(".summon-turn-actions button")) button.disabled = saving;
        conclusion.querySelector("[data-summon-save-status]").textContent = saveStatus;
      }
    }

    function show(mission) {
      const board = result.querySelector(".combo-board");
      const lane = board?.querySelector(".mobile-stage-lane");
      const cards = board?.querySelector(".combo-results");
      if (!lane || !cards || !mission) return;
      roles = [...cards.querySelectorAll(".battle-card")];
      description.textContent = mission.lore;
      conclusion.querySelector("[data-summon-finished-mission]").textContent = mission.name;
      const checks = mission.challenges || [];
      conditions.hidden = checks.length === 0;
      conditions.querySelector("ol").replaceChildren(...checks.map((check) => {
        const item = document.createElement("li");
        item.textContent = check;
        return item;
      }));
      abilities.querySelector("ol").replaceChildren(...roles.map((card) => {
        const item = document.createElement("li");
        const name = document.createElement("strong");
        name.textContent = card.querySelector("h3").textContent;
        item.append(name, "　", card.querySelector(".card-lore").textContent);
        return item;
      }));
      const previousCards = roster.querySelector(".combo-results");
      if (previousCards && previousCards !== cards) previousCards.remove();
      roster.insertBefore(cards, abilities);
      board.append(roster, brief, turn);
      brief.hidden = false;
      turn.hidden = false;
      render();
    }

    function changePhase(index) {
      phase = index;
      render();
      steps[phase].querySelector("h3").focus();
      save();
    }

    next.addEventListener("click", () => {
      if (completed || saving) return;
      if (phase < steps.length - 1) {
        changePhase(phase + 1);
        return;
      }
      turns = Math.min(998, turns + 1);
      changePhase(0);
    });
    back.addEventListener("click", () => { if (!completed && !saving && phase > 0) changePhase(phase - 1); });
    async function complete(proposalSlot = null) {
      if (saving) return;
      const ticket = revision;
      const key = actions.roundKey();
      completed = { version: 1, kind: "summon", completedAt: completed?.completedAt || new Date().toISOString(), proposalSlot, turns: completed?.turns || turns + 1 };
      const submitted = completed;
      pendingResults.set(key, submitted);
      saving = true;
      saveStatus = "正在保存本局…";
      render();
      save();
      try {
        const written = await actions.complete(key, submitted);
        if (ticket !== revision) return;
        saveStatus = written.changed && written.persisted ? "已保存在本局紀錄" : "本局已完成，但紀錄未能保存；請先匯出紀錄。";
      } catch {
        if (ticket !== revision) return;
        saveStatus = "本局已完成，但紀錄未能保存；請先匯出紀錄。";
      } finally {
        if (pendingResults.get(key) === submitted) pendingResults.delete(key);
      }
      saving = false;
      render();
      save();
      if (proposalSlot === null) conclusion.querySelector("h3").focus({ preventScroll: true });
      else conclusion.querySelector(`[data-summon-proposal="${proposalSlot}"]`)?.focus({ preventScroll: true });
    }
    finish.addEventListener("click", () => complete());
    conclusion.addEventListener("click", (event) => {
      const proposal = event.target.closest("[data-summon-proposal]");
      if (proposal) complete(Number(proposal.dataset.summonProposal));
      if (event.target.closest("[data-summon-finish-again]")) actions.again();
      if (event.target.closest("[data-summon-finish-new]")) actions.newChallenge();
    });

    return Object.freeze({ show, restore, resultFor: (key) => pendingResults.get(key) || actions.readResult(key),
      invalidate() { revision++; saving = true; render(); },
      // Keep the v1 draft shape. Every role now participates in each turn.
      snapshot: () => ({ roleKey: "", phase, turns, completed }) });
  }

  window.DebateVisionSummonTable = Object.freeze({ create });
})();
