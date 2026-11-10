(() => {
  const room = document.querySelector("#summon-room");
  const api = window.DebateVisionMobileApi;
  if (!room || !api || api.activeMode.id !== "reality-summon") return;

  const book = room.querySelector(".summon-mission-book");
  const altar = room.querySelector(".summon-altar");
  const count = room.querySelector(".summon-count select");
  const settings = room.querySelector(".summon-settings");
  const contract = room.querySelector(".summon-contract strong");
  const challenges = room.querySelector(".summon-challenges");
  const status = room.querySelector(".summon-status");
  const position = room.querySelector(".summon-position");
  const draw = room.querySelector("[data-summon-draw]");
  const accept = room.querySelector("[data-summon-accept]");
  const acceptLabel = accept.querySelector(".summon-accept-label");
  const random = room.querySelector("[data-summon-random]");
  const arrows = [...room.querySelectorAll("[data-summon-step]")];
  const types = [...room.querySelectorAll("[data-summon-type]")];
  const results = document.querySelector("#tabletopPlay");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let missions = [];
  let mission;
  let index = 0;
  let summoning = false;
  let pageTurn;
  let swipe;

  function spread(card, ordinal) {
    const article = document.createElement("article");
    article.className = "summon-mission-card";
    article.dataset.mission = card.name;
    article.setAttribute("aria-label", card.name);
    article.innerHTML = `<div class="summon-mission-image"><span></span></div>
      <div class="summon-mission-copy"><p class="summon-mission-id"></p><h3></h3><p class="summon-mission-description"></p><p class="summon-mission-tag"></p></div>`;
    const photo = article.querySelector(".summon-mission-image");
    photo.querySelector("span").textContent = card.icon;
    const imageUrl = api.summonCardImage(card);
    if (imageUrl) {
      const image = new Image();
      image.alt = "";
      image.decoding = "async";
      image.addEventListener("error", () => image.remove(), { once: true });
      image.src = imageUrl;
      photo.append(image);
    }
    article.querySelector(".summon-mission-id").textContent = `任務 ${String(ordinal + 1).padStart(2, "0")}`;
    article.querySelector("h3").textContent = card.name;
    article.querySelector(".summon-mission-description").textContent = card.lore;
    const tags = Array.isArray(card.tags) ? card.tags : [];
    article.querySelector(".summon-mission-tag").textContent = tags.join(" · ");
    return article;
  }

  function updateControls() {
    const card = missions[index];
    const busy = summoning || Boolean(pageTurn);
    const accepted = Boolean(mission && card?.name === mission.name);
    book.setAttribute("aria-busy", String(Boolean(pageTurn)));
    position.setAttribute("aria-live", pageTurn ? "off" : "polite");
    position.textContent = card ? `${String(index + 1).padStart(2, "0")} / ${missions.length}` : "沒有可選任務";
    arrows[0].disabled = busy || index === 0;
    arrows[1].disabled = busy || index >= missions.length - 1;
    random.disabled = busy || !card;
    accept.disabled = busy || !card;
    acceptLabel.textContent = accepted ? "前往祭壇" : "接受任務";
    contract.textContent = mission?.name || "尚未接受任務";
    challenges.hidden = !mission?.challenges?.length;
    settings.disabled = busy;
    draw.disabled = busy || !mission;
    count.value = api.drawCount.value;
    for (const button of types) button.setAttribute("aria-pressed", String(api.summonCategorySelection.has(button.dataset.summonType)));
    book.firstElementChild?.classList.toggle("is-accepted", accepted);
  }

  function show(indexToShow) {
    index = Math.max(0, Math.min(indexToShow, missions.length - 1));
    const card = missions[index];
    if (card) book.replaceChildren(spread(card, index));
    else book.replaceChildren();
    updateControls();
  }

  function cancelTurn() {
    pageTurn?.abort();
    pageTurn = undefined;
  }

  async function flipTo(next, direction, duration, signal) {
    if (next === index || signal.aborted) return;
    const previous = book.firstElementChild;
    show(next);
    if (motion.matches || !previous || !book.animate) return;

    const turningSide = direction > 0 ? 1 : 0;
    const heldSide = 1 - turningSide;
    const hold = previous.children[heldSide].cloneNode(true);
    hold.classList.add("summon-page-hold", heldSide ? "is-right" : "is-left");
    hold.setAttribute("aria-hidden", "true");
    const leaf = document.createElement("div");
    leaf.className = `summon-page-leaf ${turningSide ? "is-right" : "is-left"}`;
    leaf.setAttribute("aria-hidden", "true");
    leaf.append(previous.children[turningSide].cloneNode(true), book.firstElementChild.children[heldSide].cloneNode(true));
    book.append(hold, leaf);
    const turn = leaf.animate([{ transform: "rotateY(0deg)" }, { transform: `rotateY(${-180 * direction}deg)` }], { duration, easing: "cubic-bezier(.35,.12,.36,1)", fill: "both" });
    const uncover = hold.animate([{ opacity: 1 }, { opacity: 1, offset: .49 }, { opacity: 0, offset: .5 }, { opacity: 0 }], { duration, fill: "both" });
    const cancel = () => { turn.cancel(); uncover.cancel(); };
    signal.addEventListener("abort", cancel, { once: true });
    await Promise.allSettled([turn.finished, uncover.finished]);
    signal.removeEventListener("abort", cancel);
    leaf.remove();
    hold.remove();
  }

  async function turnTo(next, direction, pick = false) {
    if (pageTurn || summoning || !missions[next]) return;
    const controller = new AbortController();
    pageTurn = controller;
    const { signal } = controller;
    updateControls();
    try {
      if (pick && !motion.matches && missions.length > 2) {
        for (const duration of [100, 104, 113, 132, 164]) {
          const following = (index + 1) % missions.length;
          await flipTo(following === next ? (following + 1) % missions.length : following, 1, duration, signal);
          if (signal.aborted) return;
        }
      }
      await flipTo(next, direction, pick ? 230 : 320, signal);
      if (pick && !signal.aborted) {
        restore(missions[next]);
        status.textContent = `已隨機接受「${mission.name}」。`;
      }
    } finally {
      if (pageTurn === controller) pageTurn = undefined;
      updateControls();
    }
  }

  function sync() {
    const next = api.summonMissions;
    if (next.map((card) => card.name).join("\n") !== missions.map((card) => card.name).join("\n")) {
      cancelTurn();
      const previous = missions[index]?.name;
      missions = next;
      if (mission && !missions.some((card) => card.name === mission.name)) {
        mission = undefined;
        status.textContent = "這張任務已從抽選池移除，請選另一張。";
      }
      show(missions.findIndex((card) => card.name === previous));
    }
    updateControls();
  }

  function focusSection(section) {
    section.focus({ preventScroll: true });
    section.scrollIntoView({ block: "start", behavior: motion.matches ? "instant" : "smooth" });
  }

  function restore(card) {
    cancelTurn();
    mission = card;
    challenges.querySelector("ol").replaceChildren(...(card.challenges || []).map((challenge) => {
      const item = document.createElement("li");
      item.textContent = challenge;
      return item;
    }));
    const matched = missions.findIndex((option) => option.name === card.name);
    if (matched >= 0 && matched !== index) show(matched);
    status.textContent = `已選任務「${card.name}」。可在祭壇設定陣容。`;
    updateControls();
  }

  const step = (direction) => turnTo(index + direction, direction);
  book.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    step(event.key === "ArrowRight" ? 1 : -1);
  });
  book.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
    book.setPointerCapture(event.pointerId);
  });
  book.addEventListener("pointerup", (event) => {
    if (swipe?.id !== event.pointerId) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = undefined;
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) step(dx < 0 ? 1 : -1);
  });
  book.addEventListener("lostpointercapture", () => { swipe = undefined; });
  for (const arrow of arrows) arrow.addEventListener("click", () => step(Number(arrow.dataset.summonStep)));
  random.addEventListener("click", () => {
    if (missions.length === 1) { restore(missions[0]); return; }
    const pick = Math.floor(Math.random() * (missions.length - 1));
    turnTo(pick < index ? pick : pick + 1, 1, true);
  });
  accept.addEventListener("click", () => {
    if (!missions[index]) return;
    restore(missions[index]);
    focusSection(altar);
  });
  room.querySelector("[data-summon-return]").addEventListener("click", () => focusSection(room.querySelector(".summon-missions")));
  count.addEventListener("change", () => { api.drawCount.value = count.value; });
  for (const button of types) button.addEventListener("click", () => {
    const category = button.dataset.summonType;
    const selected = api.summonCategorySelection;
    if (selected.has(category) && selected.size === 1) {
      status.textContent = "至少保留一種召喚類型。";
      return;
    }
    if (selected.has(category)) selected.delete(category);
    else selected.add(category);
    status.textContent = `${[...selected].join("、")}剩 ${api.availableSummons} 張可抽。`;
    updateControls();
  });
  room.querySelector("[data-summon-reset]").addEventListener("click", () => {
    api.resetSummonPool();
    status.textContent = `已補回召喚牌。所選類型有 ${api.availableSummons} 張可抽。`;
  });
  draw.addEventListener("click", () => {
    if (!mission || summoning) return;
    summoning = true;
    altar.classList.add("is-summoning");
    status.textContent = "召喚陣啟動中……";
    updateControls();
    window.setTimeout(() => {
      const drawn = mission && api.drawSummon();
      summoning = false;
      altar.classList.remove("is-summoning");
      status.textContent = drawn ? `已召喚 ${count.value} 張。` : "可用召喚牌不足。請調整數量、類型，或補回召喚牌。";
      updateControls();
      if (drawn) focusSection(results);
    }, motion.matches ? 0 : 620);
  });

  const back = document.createElement("button");
  back.type = "button";
  back.className = "summon-secondary summon-back";
  back.textContent = "↑ 回召喚祭壇";
  back.addEventListener("click", () => focusSection(altar));
  const heading = results.querySelector(".section-head");
  heading.append(back);
  const prompt = document.createElement("p");
  prompt.className = "summon-result-prompt";
  prompt.innerHTML = '<span data-ui-surface="mobile">左右滑看召喚卡。 </span>先選一張，說出它能幫誰、第一步怎麼做，以及如何確認真的有效。';
  heading.after(prompt);
  window.DEBATE_SUMMON_ROOM = Object.freeze({ get mission() { return mission; }, restore, sync });
  document.body.dataset.summonReady = "true";
  room.hidden = false;
  sync();
})();
