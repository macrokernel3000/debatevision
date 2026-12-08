(function initializeSummon() {
  const room = document.querySelector("#summon-room");
  const api = window.DebateVisionMobileApi;
  if (!room || !api || api.activeMode.id !== "reality-summon") return;
  if (!window.DebateVisionMissionImages) {
    const script = document.createElement("script");
    script.src = new URL("./js/services/mission-images.js?v=20261208", document.baseURI).href;
    script.addEventListener("load", initializeSummon, { once: true });
    document.body.append(script);
    return;
  }
  const missionImages = window.DebateVisionMissionImages.create(api.summonCardImage);

  const book = room.querySelector(".summon-mission-book");
  const altar = room.querySelector(".summon-altar");
  const count = room.querySelector(".summon-count select");
  const settings = room.querySelector(".summon-settings");
  const challenges = room.querySelector(".summon-challenges");
  const status = room.querySelector(".summon-status");
  const position = room.querySelector(".summon-position");
  const reset = room.querySelector("[data-summon-reset]");
  const random = room.querySelector("[data-summon-random]");
  const arrows = [...room.querySelectorAll("[data-summon-step]")];
  const types = [...room.querySelectorAll("[data-summon-type]")];
  const results = document.querySelector("#tabletopPlay");
  const journey = document.querySelector(".summon-journey");
  const rounds = document.querySelector(".history-panel");
  const emptyResult = rounds.querySelector(".summon-empty-result");
  const library = document.querySelector(".library-band");
  const mobileHistory = document.querySelector('[data-mobile-nav="history"]');
  const table = window.DebateVisionSummonTable.create(results, saveDraft, {
    roundKey: () => roundId,
    readResult: (key) => api.getSessionResult(key),
    complete: (key, value) => api.updateSessionResult(key, value),
    again: () => again.click(),
    newChallenge: () => goTo("mission")
  });
  const timerDock = document.querySelector(".activity-room-tools");
  const classTimer = timerDock?.querySelector("#floatingTimer");
  room.closest("#tabletopSetup").after(timerDock);
  timerDock.prepend(document.querySelector(".play-room-guide"));
  const views = { mission: room.querySelector(".summon-missions"), result: results };
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const storageKey = "debatevision:summon-journey-v1";
  const poolStorageKey = "debatevision:summon-pool-v1";
  let missions = [];
  let mission;
  let index = 0;
  let summonTimer;
  let pageTurn;
  let swipe;
  let didSwipe = false;
  let roundId;
  let resultMission;
  let summonSaving = false;
  let pendingLockWrite;
  let currentPage;
  let resume;
  let initializing = true;

  function readDraft() {
    try { return JSON.parse(sessionStorage.getItem(storageKey)) || {}; }
    catch { return {}; }
  }

  function restorePool() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(poolStorageKey));
      if (!Array.isArray(saved) || saved.some((key) => typeof key !== "string")) return false;
      const remaining = new Set(saved);
      const pool = api.selectedKeysForDeck("summons");
      for (const key of pool) if (!remaining.has(key)) pool.delete(key);
      return true;
    } catch { return false; }
  }

  function savePool() {
    try {
      sessionStorage.setItem(poolStorageKey, JSON.stringify([...api.selectedKeysForDeck("summons")]));
    } catch { /* Continue using the in-memory deck. */ }
  }

  function currentLocks() {
    return [...results.querySelectorAll('[data-generic-result-lock^="card-"][aria-pressed="true"]')]
      .map((button) => button.dataset.genericResultLock);
  }

  function saveDraft() {
    const draft = {
      mission: mission?.name, browsed: missions[index]?.name, count: count.value,
      types: [...api.summonCategorySelection], roundId, locks: currentLocks(), table: table.snapshot()
    };
    history.replaceState({ summonDraft: draft }, "");
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(draft));
    } catch { /* The current round remains available in this tab. */ }
    if (!initializing && hasResult()) resume?.save(draft, [...api.selectedKeysForDeck("summons")]);
  }

  function saveLocks() {
    saveDraft();
    if (!roundId) return;
    const write = api.updateRoundLocks(roundId, "summonLocks", currentLocks());
    pendingLockWrite = write;
    write.finally(() => {
      if (pendingLockWrite === write) pendingLockWrite = undefined;
    });
  }

  function hasResult() {
    return resultMission === mission?.name && Boolean(roundId && results.querySelector(".combo-results .battle-card"));
  }

  function cancelSummon(restorePrevious) {
    if (!summonTimer) return;
    clearTimeout(summonTimer);
    summonTimer = undefined;
    altar.classList.remove("is-summoning");
    // Drawing updates the cards before the history write finishes.
    if (restorePrevious) {
      if (summonSaving) restoreDraft(history.state?.summonDraft || readDraft());
      else table.restore(table.snapshot());
    }
    summonSaving = false;
  }

  function goTo(requested, { replace = false, replay = false } = {}) {
    const focusHistory = requested === "rounds";
    const page = focusHistory || requested === "result" ? "result" : "mission";
    cancelTurn();
    cancelSummon(true);
    currentPage = page;
    const hash = `#${page}`;
    if (location.hash !== hash || replay) {
      const url = new URL(location.href);
      url.hash = hash;
      history[replace ? "replaceState" : "pushState"]({}, "", url);
    }
    const showResult = page === "result" && hasResult();
    document.body.dataset.summonPage = page;
    document.body.classList.toggle("has-mobile-draw-result", page === "result");
    mobileHistory?.removeAttribute("aria-pressed");
    for (const [key, element] of Object.entries(views)) element.hidden = key !== page;
    results.hidden = !showResult;
    emptyResult.hidden = showResult;
    if (showResult) {
      if (classTimer) heading.insertBefore(classTimer, resultActions);
      table.show(mission);
    } else if (classTimer && classTimer.parentElement !== timerDock) {
      timerDock.prepend(classTimer);
    }
    if (page === "mission") status.textContent = `所選類型剩 ${api.availableSummons} 張可抽。`;
    resultStatus.textContent = "";
    updateControls();
    const target = page === "result" && (focusHistory || !showResult) ? rounds : views[page];
    target.focus({ preventScroll: true });
    if (focusHistory) target.scrollIntoView({ block: "start" });
    else window.scrollTo({ top: 0, behavior: "instant" });
    saveDraft();
  }

  const firstInSpread = (cardIndex) => cardIndex - cardIndex % 2;

  function missionPage(card, ordinal) {
    const article = document.createElement("article");
    article.className = "summon-mission-card";
    if (!card) {
      article.classList.add("is-blank");
      article.setAttribute("aria-hidden", "true");
      return article;
    }
    article.dataset.mission = card.name;
    article.setAttribute("aria-label", card.name);
    article.innerHTML = `<div class="summon-mission-image"><span></span></div>
      <div class="summon-mission-copy"><p class="summon-mission-id"></p><h3></h3><p class="summon-mission-description"></p><p class="summon-mission-tag"></p>
        <button type="button" class="summon-primary" data-summon-accept="${ordinal}"></button>
      </div>`;
    const photo = article.querySelector(".summon-mission-image");
    photo.querySelector("span").textContent = card.icon;
    const image = missionImages.image(card);
    if (image) photo.append(image);
    article.querySelector(".summon-mission-id").textContent = `任務 ${String(ordinal + 1).padStart(2, "0")}`;
    article.querySelector("h3").textContent = card.name;
    article.querySelector(".summon-mission-description").textContent = card.lore;
    const tags = Array.isArray(card.tags) ? card.tags : [];
    article.querySelector(".summon-mission-tag").textContent = tags.join(" · ");
    return article;
  }

  function updateControls() {
    const busy = Boolean(summonTimer || pageTurn);
    book.setAttribute("aria-busy", String(Boolean(pageTurn)));
    position.setAttribute("aria-live", pageTurn ? "off" : "polite");
    const spreads = Math.ceil(missions.length / 2);
    position.textContent = spreads ? `${String(index / 2 + 1).padStart(2, "0")} / ${spreads}` : "沒有可選任務";
    arrows[0].disabled = busy || index === 0;
    arrows[1].disabled = busy || index + 2 >= missions.length;
    random.disabled = busy || !spreads;
    for (const button of book.querySelectorAll(".summon-spread [data-summon-accept]")) {
      const card = missions[Number(button.dataset.summonAccept)];
      const accepted = card.name === mission?.name;
      button.disabled = busy;
      button.textContent = "召喚";
      button.setAttribute("aria-label", `為「${card.name}」召喚`);
      button.toggleAttribute("data-summon-draw", accepted);
      button.closest("article").classList.toggle("is-accepted", accepted);
    }
    challenges.hidden = !mission?.challenges?.length;
    settings.disabled = busy;
    reset.disabled = busy;
    again.disabled = busy;
    if (library) library.inert = busy;
    const board = results.querySelector(".combo-board");
    if (board) board.inert = Boolean(summonTimer);
    count.value = api.drawCount.value;
    for (const button of journey.querySelectorAll("[data-summon-page-link]")) {
      const page = button.dataset.summonPageLink;
      if (page === currentPage) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    }
    for (const button of types) button.setAttribute("aria-pressed", String(api.summonCategorySelection.has(button.dataset.summonType)));
  }

  function show(indexToShow) {
    index = firstInSpread(Math.max(0, Math.min(indexToShow, missions.length - 1)));
    if (missions.length) {
      const spread = document.createElement("div");
      spread.className = "summon-spread";
      spread.append(missionPage(missions[index], index), missionPage(missions[index + 1], index + 1));
      book.replaceChildren(spread);
    } else book.replaceChildren();
    updateControls();
  }

  function cancelTurn() {
    if (!pageTurn) return;
    pageTurn.abort();
    pageTurn = undefined;
    delete random.dataset.preparing;
    random.removeAttribute("aria-busy");
    show(missions.indexOf(mission));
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
    hold.inert = true;
    const leaf = document.createElement("div");
    leaf.className = `summon-page-leaf ${turningSide ? "is-right" : "is-left"}`;
    leaf.inert = true;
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

  async function turnTo(next, direction, picked) {
    if (pageTurn || summonTimer || !missions[next]) return;
    if (book.contains(document.activeElement)) book.focus({ preventScroll: true });
    const controller = new AbortController();
    pageTurn = controller;
    const { signal } = controller;
    updateControls();
    try {
      random.dataset.preparing = "true";
      random.setAttribute("aria-busy", "true");
      const prepared = await missionImages.prepare(picked && !motion.matches ? missions : missions.slice(next, next + 2));
      if (signal.aborted) return;
      delete random.dataset.preparing;
      random.removeAttribute("aria-busy");
      const spreadEnd = Math.ceil(missions.length / 2) * 2;
      if (prepared && picked && !motion.matches && spreadEnd > 4) {
        for (const duration of [100, 104, 113, 132, 164]) {
          const following = (index + 2) % spreadEnd;
          await flipTo(following === next ? (following + 2) % spreadEnd : following, 1, duration, signal);
          if (signal.aborted) return;
        }
      }
      if (prepared) await flipTo(next, direction, picked ? 230 : 320, signal);
      if (signal.aborted) return;
      restore(picked || missions[next]);
      saveDraft();
    } finally {
      if (pageTurn === controller) {
        delete random.dataset.preparing;
        random.removeAttribute("aria-busy");
        pageTurn = undefined;
      }
      updateControls();
    }
    if (picked && !signal.aborted) summon();
  }

  function sync() {
    if (api.activeMode.id !== "reality-summon") return;
    savePool();
    const next = api.summonMissions;
    if (next.map((card) => card.name).join("\n") !== missions.map((card) => card.name).join("\n")) {
      cancelTurn();
      const previous = missions[index]?.name;
      missions = next;
      if (mission && !missions.some((card) => card.name === mission.name)) {
        mission = undefined;
        status.textContent = "這張任務已從抽選池移除，請選另一張。";
      }
      const selection = missions.find((card) => card.name === mission?.name)
        || missions.find((card) => card.name === previous) || missions[0];
      show(missions.indexOf(selection));
      if (selection) restore(selection);
      if (document.readyState === "complete") missionImages.warm(missions);
    }
    updateControls();
  }

  function restore(card, savedRoundId) {
    mission = card;
    if (savedRoundId) {
      roundId = savedRoundId;
      resultMission = card.name;
    }
    challenges.querySelector("ol").replaceChildren(...(card.challenges || []).map((challenge) => {
      const item = document.createElement("li");
      item.textContent = challenge;
      return item;
    }));
    const matched = missions.findIndex((option) => option.name === card.name);
    if (matched >= 0 && firstInSpread(matched) !== index) show(matched);
    updateControls();
  }

  const step = (direction) => turnTo(index + direction * 2, direction);
  book.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    step(event.key === "ArrowRight" ? 1 : -1);
  });
  book.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    didSwipe = false;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  book.addEventListener("pointerup", (event) => {
    if (swipe?.id !== event.pointerId) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = undefined;
    didSwipe = Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2;
    if (didSwipe) step(dx < 0 ? 1 : -1);
  });
  book.addEventListener("pointercancel", () => { swipe = undefined; });
  for (const arrow of arrows) arrow.addEventListener("click", () => step(Number(arrow.dataset.summonStep)));
  random.addEventListener("click", () => {
    const choices = missions.length > 1 ? missions.filter((card) => card.name !== mission?.name) : missions;
    const picked = choices[Math.floor(Math.random() * choices.length)];
    if (picked) turnTo(firstInSpread(missions.indexOf(picked)), 1, picked);
  });
  book.addEventListener("click", (event) => {
    const accept = event.target.closest(".summon-spread [data-summon-accept]");
    if (!accept || summonTimer || pageTurn || (didSwipe && event.detail)) return;
    restore(missions[Number(accept.dataset.summonAccept)]);
    saveDraft();
    summon();
  });
  count.addEventListener("change", () => { api.drawCount.value = count.value; saveDraft(); });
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
    saveDraft();
  });
  reset.addEventListener("click", () => {
    api.resetSummonPool();
    status.textContent = `已補回召喚牌。所選類型有 ${api.availableSummons} 張可抽。`;
    saveDraft();
  });
  function summon() {
    if (!mission || summonTimer || pageTurn) return;
    const feedback = currentPage === "result" ? resultStatus : status;
    const cards = [...results.querySelectorAll(".combo-results .battle-card")];
    if (hasResult() && cards.length === Number(count.value) && cards.every((card) =>
      api.summonCategorySelection.has(card.dataset.rarity) &&
      card.querySelector('[data-generic-result-lock][aria-pressed="true"]'))) {
      feedback.textContent = "目前的角色都已鎖定。可到召喚結果解鎖角色，或到任務書調整數量與類型。";
      feedback.scrollIntoView({ block: "nearest" });
      return;
    }
    const previous = history.state?.summonDraft || readDraft();
    table.invalidate();
    altar.classList.add("is-summoning");
    feedback.textContent = "召喚中……";
    const timer = window.setTimeout(async () => {
      summonSaving = true;
      let drawn;
      let failure = "可用召喚牌不足。請到任務書調整數量、類型，或補回召喚牌。";
      try { drawn = await api.drawSummon(); }
      catch { failure = "本輪未能儲存，請再試一次。"; }
      if (summonTimer !== timer) return;
      summonSaving = false;
      summonTimer = undefined;
      altar.classList.remove("is-summoning");
      if (drawn) {
        roundId = drawn;
        resultMission = mission.name;
        table.restore();
        goTo("result", { replay: currentPage === "result" });
      } else {
        restoreDraft(previous);
        goTo(currentPage, { replace: true });
        feedback.textContent = failure;
        feedback.scrollIntoView({ block: "nearest" });
      }
    }, motion.matches ? 0 : 620);
    summonTimer = timer;
    updateControls();
  }

  const heading = results.querySelector(".section-head");
  heading.querySelector(".eyebrow")?.remove();
  heading.querySelector("h2").textContent = "本輪討論";
  const resultActions = document.createElement("div");
  resultActions.className = "summon-result-links";
  resultActions.innerHTML = '<button type="button" class="summon-back" data-summon-again>再召喚</button><button type="button" class="summon-back" data-summon-page-link="mission">換挑戰</button>';
  heading.append(resultActions);
  const again = resultActions.querySelector("[data-summon-again]");
  again.addEventListener("click", summon);
  const resultStatus = document.createElement("p");
  resultStatus.className = "summon-result-status";
  resultStatus.setAttribute("role", "status");
  heading.after(resultStatus);
  rounds.tabIndex = -1;
  document.addEventListener("click", (event) => {
    const page = event.target.closest("[data-summon-page-link]")?.dataset.summonPageLink;
    if (page) goTo(page);
    if (event.target.closest('[data-mobile-nav="history"]')) {
      event.stopPropagation();
      goTo("rounds");
    }
  }, true);

  function replayRound(event) {
    if (event.target.closest("button")) return;
    const item = event.target.closest("[data-history-index], [data-pinned-history-index]");
    if (!item) return;
    event.preventDefault();
    event.stopPropagation();
    cancelTurn();
    cancelSummon(true);
    const sameRoundLocks = item.dataset.historyKey === roundId ? currentLocks() : undefined;
    const restored = api.restoreHistoryItem(item, {
      locks: pendingLockWrite ? sameRoundLocks : undefined,
      fallbackLocks: sameRoundLocks
    });
    if (restored) {
      table.restore({ completed: table.resultFor(roundId) });
      goTo("result", { replay: true });
    }
  }

  rounds.addEventListener("click", replayRound, true);
  rounds.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") replayRound(event);
  }, true);
  function restoreDraft(draft) {
    mission = undefined;
    roundId = undefined;
    resultMission = undefined;
    const savedResult = draft.roundId && table.resultFor(draft.roundId);
    table.restore(savedResult ? { ...draft.table, completed: savedResult } : draft.table);
    if (!draft.roundId || !api.restoreRound(draft.roundId, draft.locks)) api.clearSummonResult();
    const selected = missions.find((card) => card.name === draft.mission) || mission
      || missions.find((card) => card.name === draft.browsed) || missions[0];
    if (selected) restore(selected);
    if (["1", "2", "3", "4", "5", "6"].includes(draft.count)) api.drawCount.value = draft.count;
    const savedTypes = types.filter((button) => Array.isArray(draft.types) && draft.types.includes(button.dataset.summonType));
    if (savedTypes.length) {
      api.summonCategorySelection.clear();
      savedTypes.forEach((button) => api.summonCategorySelection.add(button.dataset.summonType));
    }
  }

  window.addEventListener("popstate", () => {
    cancelTurn();
    cancelSummon(false);
    restoreDraft(history.state?.summonDraft || readDraft());
    goTo(location.hash.slice(1), { replace: true });
  });
  history.scrollRestoration = "manual";
  window.DEBATE_SUMMON_ROOM = Object.freeze({ get mission() { return mission; }, restore, sync, saveLocks });
  document.body.dataset.summonReady = "true";
  room.hidden = false;
  journey.hidden = false;
  const initialDraft = history.state?.summonDraft || readDraft();
  resume = window.DebateVisionSummonResume?.create({ room, results, api,
    restore(snapshot) {
      const pool = api.selectedKeysForDeck("summons");
      pool.clear();
      snapshot.pool.forEach((key) => pool.add(key));
      savePool();
      api.renderAll();
      restoreDraft(snapshot.draft);
      if (!hasResult()) return false;
      goTo("result", { replace: true });
      return true;
    },
    fresh() { goTo("mission", { replace: true }); }
  });
  if (restorePool()) api.renderAll();
  else sync();
  restoreDraft(initialDraft);
  goTo(location.hash.slice(1), { replace: true });
  initializing = false;
  if (document.readyState === "complete") missionImages.warm(missions);
  else window.addEventListener("load", () => { missionImages.warm(missions); }, { once: true });
  if (!initialDraft.roundId) resume?.offer();
})();
