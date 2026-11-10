(() => {
  const room = document.querySelector("#summon-room");
  const api = window.DebateVisionMobileApi;
  if (!room || !api || api.activeMode.id !== "reality-summon") return;

  const strip = room.querySelector(".summon-mission-strip");
  const altar = room.querySelector(".summon-altar");
  const count = room.querySelector(".summon-count select");
  const settings = room.querySelector(".summon-settings");
  const contract = room.querySelector(".summon-contract strong");
  const challenges = room.querySelector(".summon-challenges");
  const status = room.querySelector(".summon-status");
  const position = room.querySelector(".summon-position");
  const draw = room.querySelector("[data-summon-draw]");
  const accept = room.querySelector("[data-summon-accept]");
  const random = room.querySelector("[data-summon-random]");
  const arrows = [...room.querySelectorAll("[data-summon-step]")];
  const types = [...room.querySelectorAll("[data-summon-type]")];
  const results = document.querySelector("#tabletopPlay");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let missions = [];
  let mission;
  let index = 0;
  let summoning = false;
  let frame;

  function slide(card, ordinal) {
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
      image.loading = ordinal === 0 ? "eager" : "lazy";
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
    position.textContent = card ? `${String(index + 1).padStart(2, "0")} / ${missions.length}` : "沒有可選任務";
    arrows[0].disabled = summoning || index === 0;
    arrows[1].disabled = summoning || index >= missions.length - 1;
    random.disabled = summoning || !card;
    accept.disabled = summoning || !card;
    contract.textContent = mission?.name || "尚未接受任務";
    challenges.hidden = !mission?.challenges?.length;
    settings.disabled = summoning;
    draw.disabled = summoning || !mission;
    count.value = api.drawCount.value;
    for (const button of types) button.setAttribute("aria-pressed", String(api.summonCategorySelection.has(button.dataset.summonType)));
    for (const item of strip.children) item.classList.toggle("is-accepted", item.dataset.mission === mission?.name);
  }

  function show(indexToShow) {
    index = Math.max(0, Math.min(indexToShow, missions.length - 1));
    const card = strip.children[index];
    if (card) strip.scrollLeft = card.offsetLeft;
    updateControls();
  }

  function sync() {
    const next = api.summonMissions;
    if (next.map((card) => card.name).join("\n") !== missions.map((card) => card.name).join("\n")) {
      const previous = missions[index]?.name;
      missions = next;
      strip.replaceChildren(...missions.map(slide));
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
    mission = card;
    challenges.querySelector("ol").replaceChildren(...(card.challenges || []).map((challenge) => {
      const item = document.createElement("li");
      item.textContent = challenge;
      return item;
    }));
    const matched = missions.findIndex((option) => option.name === card.name);
    if (matched >= 0) show(matched);
    status.textContent = `已選任務「${card.name}」。可在祭壇設定陣容。`;
    updateControls();
  }

  strip.addEventListener("scroll", () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      if (!strip.firstElementChild) return;
      const first = strip.firstElementChild;
      const gap = strip.children[1]?.offsetLeft - first.offsetLeft;
      index = gap > 0 ? Math.min(missions.length - 1, Math.max(0, Math.round(strip.scrollLeft / gap))) : 0;
      updateControls();
    });
  }, { passive: true });

  strip.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    if (!summoning) show(index + (event.key === "ArrowRight" ? 1 : -1));
  });
  strip.addEventListener("click", (event) => {
    const card = event.target.closest(".summon-mission-card");
    if (card && !summoning) show(missions.findIndex((missionCard) => missionCard.name === card.dataset.mission));
  });
  for (const arrow of arrows) arrow.addEventListener("click", () => show(index + Number(arrow.dataset.summonStep)));
  random.addEventListener("click", () => {
    const choices = missions.filter((card) => missions.length === 1 || card.name !== missions[index]?.name);
    restore(choices[Math.floor(Math.random() * choices.length)]);
    status.textContent = `已隨機接受「${mission.name}」。`;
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
