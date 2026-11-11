(() => {
  function create(result, save) {
    const brief = result.querySelector(".summon-brief");
    const description = brief.querySelector(".summon-brief-text");
    const conditions = brief.querySelector("details");
    const turn = result.querySelector(".summon-turn");
    const progress = [...turn.querySelectorAll(".summon-turn-steps li")];
    const steps = [...turn.querySelectorAll(".summon-turn-step")];
    const focus = turn.querySelector(".summon-role-focus");
    const next = turn.querySelector("[data-summon-turn-next]");
    const back = turn.querySelector("[data-summon-turn-back]");
    const roster = document.createElement("section");
    roster.className = "summon-roster";
    roster.innerHTML = '<h3>召喚陣容</h3><p>選一張卡，看它的能力，再開始提案。</p>';
    let roles = [];
    let roleKey = "";
    let phase = 0;

    function restore(draft) {
      roleKey = typeof draft?.roleKey === "string" ? draft.roleKey : "";
      phase = Number.isInteger(draft?.phase) && steps[draft.phase] ? draft.phase : 0;
    }

    function render() {
      const role = roles.find((card) => card.dataset.cardKey === roleKey);
      for (const card of roles) {
        const selected = card === role;
        const choice = card.querySelector("[data-summon-role]");
        card.classList.toggle("is-summon-selected", selected);
        choice.setAttribute("aria-pressed", String(selected));
        choice.textContent = selected ? "本輪角色" : "選用角色";
        choice.disabled = phase > 0;
      }
      focus.hidden = !role;
      focus.querySelector("strong").textContent = role?.querySelector("h3").textContent || "";
      focus.querySelector("p").textContent = role?.querySelector(".card-lore").textContent || "";
      for (const [index, step] of steps.entries()) {
        step.hidden = index !== phase;
        if (index === phase) progress[index].setAttribute("aria-current", "step");
        else progress[index].removeAttribute("aria-current");
      }
      back.hidden = phase === 0;
      next.textContent = steps[phase].dataset.next;
      next.disabled = !role;
    }

    function show(mission) {
      const board = result.querySelector(".combo-board");
      const lane = board?.querySelector(".mobile-stage-lane");
      const cards = board?.querySelector(".combo-results");
      if (!lane || !cards || !mission) return;
      roles = [...cards.querySelectorAll(".battle-card")];
      if (!roles.some((card) => card.dataset.cardKey === roleKey)) {
        roleKey = roles.length === 1 ? roles[0].dataset.cardKey : "";
        phase = 0;
      }
      description.textContent = mission.lore;
      const checks = mission.challenges || [];
      conditions.hidden = checks.length === 0;
      conditions.querySelector("ol").replaceChildren(...checks.map((check) => {
        const item = document.createElement("li");
        item.textContent = check;
        return item;
      }));
      for (const card of roles) {
        if (card.querySelector("[data-summon-role]")) continue;
        const choice = document.createElement("button");
        choice.type = "button";
        choice.className = "summon-role-choice";
        choice.dataset.summonRole = "";
        choice.setAttribute("aria-label", `選用${card.querySelector("h3").textContent}`);
        card.append(choice);
      }
      lane.append(brief);
      const previousCards = roster.querySelector(".combo-results");
      if (previousCards && previousCards !== cards) previousCards.remove();
      roster.append(cards);
      board.append(roster, turn);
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

    result.addEventListener("click", (event) => {
      const choice = event.target.closest("[data-summon-role]");
      if (!choice || phase !== 0) return;
      roleKey = choice.closest(".battle-card").dataset.cardKey;
      render();
      save();
    });
    next.addEventListener("click", () => {
      if (phase < steps.length - 1) {
        changePhase(phase + 1);
        return;
      }
      roleKey = roles.length === 1 ? roles[0].dataset.cardKey : "";
      changePhase(0);
      if (!roleKey) roles[0]?.querySelector("[data-summon-role]").focus();
    });
    back.addEventListener("click", () => changePhase(phase - 1));

    return Object.freeze({ show, restore, snapshot: () => ({ roleKey, phase }) });
  }

  window.DebateVisionSummonTable = Object.freeze({ create });
})();
