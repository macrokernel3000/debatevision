(() => {
  "use strict";

  const locations = window.DEBATE_ISLAND_LOCATIONS;
  const islandTools = window.DEBATE_ISLAND_TOOLS;
  const allTools = Object.keys(islandTools);
  const byId = (id) => document.getElementById(id);
  const activityLinks = byId("island-activity-links");
  for (const mode of window.DEBATE_MODES) {
    const link = document.createElement("a");
    link.href = `./play/${encodeURIComponent(mode.id)}/`;
    link.textContent = mode.title;
    activityLinks.append(link);
  }
  const missionPage = byId("island-mission");
  const itemList = byId("island-items");
  const results = byId("island-results");
  const count = byId("island-tool-count");
  const draw = byId("draw-items");
  const status = byId("island-status");
  const toolCards = new Map(window.DEBATE_DECKS.items.cards.map((card) => [card.name, card]));
  const historyScope = "wonder-island";
  const historyService = window.DEBATE_HISTORY_SERVICE.create({
    storageKey: "debatevision.island.history.v2"
  });
  const historyContainer = byId("island-history-list");
  const historyStatus = byId("island-history-status");
  const historyView = window.DebateVisionHistory.create({
    container: historyContainer,
    historyService,
    cardLabel: ({ name }) => name
  });
  const params = new URLSearchParams(location.search);
  const destinationName = params.get("destination");
  const replayId = params.get("replay");

  function rememberAdventure(destination, tools, id, drawCount, locks = []) {
    return historyService.remember(historyScope, {
      id,
      drawCount,
      meta: { islandLocks: locks },
      cards: [{ name: destination }, ...tools.map((name) => ({ name }))]
    });
  }

  async function migrateLegacyHistory() {
    try {
      const legacyKey = "debatevision.island.history.v1";
      const stored = JSON.parse(localStorage.getItem(legacyKey));
      if (Array.isArray(stored)) {
        const writes = [];
        for (const [index, entry] of [...stored.slice(0, 20).entries()].reverse()) {
          if (!locations.some(({ name }) => name === entry?.destination) || !Array.isArray(entry.tools)) continue;
          writes.push(rememberAdventure(entry.destination, entry.tools.filter((name) => toolCards.has(name)), `legacy-${index}`));
        }
        await Promise.all(writes);
        if (!historyService.storageUnavailable) localStorage.removeItem(legacyKey);
        historyView.render(historyScope);
      }
    } catch {
      // Keep playing when the old history cannot be read.
    }
  }
  migrateLegacyHistory();
  let spinning = false;
  let selected = [];
  let locked = new Set();
  let currentAdventure = Promise.resolve(null);
  let currentAdventureId = null;

  function button(label, action) {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = label;
    element.addEventListener("click", action);
    return element;
  }

  function toolArt(name) {
    const card = toolCards.get(name);
    if (window.DEBATE_ITEM_ART?.has(name)) {
      const art = document.createElement("span");
      art.className = "card-illustration";
      art.dataset.cardArt = encodeURIComponent("items:" + name);
      if (card?.iconAsset) art.dataset.artFallback = card.iconAsset;
      art.setAttribute("aria-hidden", "true");
      return art;
    }
    const source = card?.image || card?.iconAsset;
    if (!source) return null;
    const image = document.createElement("img");
    image.src = source;
    image.alt = "";
    return image;
  }

  function renderBackpack(message) {
    const drawCount = Number(count.value);
    for (const option of count.options) option.disabled = Number(option.value) < locked.size;
    itemList.replaceChildren(...allTools.map((name) => {
      const control = button(name, () => {
        if (locked.has(name)) return;
        if (selected.includes(name)) selected = selected.filter((item) => item !== name);
        else if (selected.length < drawCount) selected.push(name);
        renderBackpack();
        [...itemList.children].find((item) => item.textContent === name)?.focus();
      });
      control.setAttribute("aria-pressed", selected.includes(name));
      control.setAttribute("aria-disabled", locked.has(name) || (selected.length >= drawCount && !selected.includes(name)));
      return control;
    }));

    results.replaceChildren(...selected.map((name) => {
      const tile = document.createElement("article");
      const artwork = toolArt(name);
      const details = button(name, () => {
        const preview = byId("island-tool-art");
        preview.replaceChildren();
        const enlarged = toolArt(name);
        if (enlarged) preview.append(enlarged);
        byId("island-tool-title").textContent = name;
        const { feature, hint } = islandTools[name];
        byId("island-tool-lore").textContent = feature;
        byId("island-tool-hint").textContent = hint;
        byId("island-tool-dialog").showModal();
      });
      details.className = "island-tool-details";
      details.setAttribute("aria-label", `查看${name}的特色`);
      details.setAttribute("aria-haspopup", "dialog");
      if (artwork) details.prepend(artwork);
      const title = document.createElement("h4");
      title.append(details);
      tile.append(title);
      const lock = button(locked.has(name) ? "已鎖定" : "鎖定", () => {
        if (locked.has(name)) locked.delete(name);
        else locked.add(name);
        renderBackpack();
        const locks = [...locked];
        currentAdventure.then((entry) => {
          if (entry) return historyService.updateRoundLocks(historyScope, historyService.entryKey(entry), "islandLocks", locks);
        });
        results.children[selected.indexOf(name)].querySelector("[aria-pressed]").focus();
      });
      lock.setAttribute("aria-label", `${locked.has(name) ? "解鎖" : "鎖定"}${name}`);
      lock.setAttribute("aria-pressed", locked.has(name));
      tile.append(lock);
      return tile;
    }));
    status.textContent = message || `已選 ${selected.length}／${drawCount} 件。鎖定的道具會留在背包。`;
    draw.disabled = locked.size >= drawCount;
    history.replaceState({ islandBackpack: backpackSnapshot() }, "");
  }

  function backpackSnapshot() {
    return { count: Number(count.value), tools: selected, locks: [...locked], adventureId: currentAdventureId };
  }

  function visit(index, keepBackpack = false) {
    if (spinning) return;
    const url = new URL(location.href);
    url.searchParams.set("destination", locations[index].name);
    url.searchParams.delete("replay");
    url.searchParams.delete("backpack");
    if (keepBackpack) {
      url.searchParams.set("backpack", JSON.stringify(backpackSnapshot()));
    }
    location.assign(url);
  }

  historyContainer.addEventListener("click", async (event) => {
    const recent = event.target.closest("[data-history-pin-index]");
    const pinned = event.target.closest("[data-pinned-unpin-index]");
    if (!recent && !pinned) {
      if (!event.target.closest("button")) replayHistoryItem(event.target.closest(".history-item"));
      return;
    }
    const key = (recent || pinned).closest(".history-item").dataset.historyKey;
    const result = await (recent ? historyService.togglePin(historyScope, key) : historyService.unpin(historyScope, key));
    historyStatus.hidden = !result.full;
    historyStatus.textContent = result.full ? "釘選已滿，請先取消一筆釘選。" : "";
    if (!result.changed) return;
    historyView.render(historyScope);
    if (recent) {
      historyContainer.querySelector(`[data-history-key="${key}"] [data-history-pin-index]`)?.focus();
    } else {
      historyContainer.querySelector("[data-pinned-unpin-index], [data-history-pin-index]")?.focus();
    }
  });

  historyContainer.addEventListener("keydown", (event) => {
    if (!event.target.matches(".history-item") || !["Enter", " "].includes(event.key)) return;
    event.preventDefault();
    replayHistoryItem(event.target);
  });

  function replayHistoryItem(item) {
    if (!item || spinning) return;
    const key = item.dataset.historyKey;
    const entry = item.matches("[data-pinned-history-index]")
      ? historyService.pinnedEntry(historyScope, key)
      : historyService.entry(historyScope, key);
    if (!entry?.cards?.length) return;
    const url = new URL(location.href);
    url.searchParams.set("destination", entry.cards[0].name);
    url.searchParams.delete("backpack");
    url.searchParams.set("replay", entry.id);
    location.assign(url);
  }

  function showMission({ name, story, residentsTitle = "認識住民", residentArt, residents = [], missions, tile, art: [artX, artY] = [] }) {
    const art = missionPage.querySelector(".mission-landmark");
    art.classList.toggle("has-tile", Boolean(tile));
    art.querySelector("img").src = tile ? tile.image : mapImage.src;
    art.style.setProperty("--art-x", (artX ?? 50) + "%");
    art.style.setProperty("--art-y", (artY ?? 50) + "%");
    byId("mission-title").textContent = name;
    byId("island-place-story").textContent = story;
    byId("island-residents").hidden = !residents.length;
    byId("island-residents-title").textContent = residentsTitle;
    byId("island-resident-list").replaceChildren(...residents.map((resident) => {
      const card = document.createElement("li");
      const portrait = document.createElement("div");
      portrait.className = "island-resident-portrait";
      portrait.style.backgroundImage = `url("../assets/icons/worlds/${residentArt.file}")`;
      portrait.style.backgroundSize = residentArt.size;
      portrait.style.backgroundPosition = resident.portrait;
      const label = document.createElement("strong");
      const role = window.DEBATE_DECKS[resident.deck || "roles"].cards
        .find(({ name }) => name === resident.card);
      label.textContent = role.name;
      const identity = document.createElement("p");
      identity.className = "island-resident-identity";
      const kind = resident.deck === "summons" ? role.rarity
        : role.tags.includes("情境身分") ? "身分" : "職業";
      identity.textContent = kind + " ・ " + resident.name;
      const trait = document.createElement("p");
      trait.textContent = role.lore;
      const note = document.createElement("p");
      note.textContent = resident.note;
      card.append(portrait, label, identity, trait, note);
      return card;
    }));
    byId("mission-list").replaceChildren(...missions.map((task) => {
      const item = document.createElement("li");
      item.textContent = task;
      return item;
    }));
    const back = byId("island-back");
    back.href = "./island.html";
    back.textContent = "← 返回奇想島";
    document.title = name + "｜奇想島｜辯論世界";
    byId("reroll-region").addEventListener("click", () => {
      const options = locations.map((region, index) => ({ region, index }))
        .filter(({ region }) => region.name !== name);
      visit(options[Math.floor(Math.random() * options.length)].index, true);
    });
    missionPage.hidden = false;
    const replay = replayId && [
      ...historyService.entries(historyScope), ...historyService.pinnedEntries(historyScope)
    ].find((entry) => entry.id === replayId && entry.cards[0]?.name === name);
    if (restoreBackpack(history.state?.islandBackpack)) {
      const entry = [...historyService.entries(historyScope), ...historyService.pinnedEntries(historyScope)]
        .find((item) => item.id === currentAdventureId);
      currentAdventure = Promise.resolve(entry || null);
      renderBackpack("已恢復這一頁的探險背包。");
    } else if (replay) {
      selected = replay.cards.slice(1).map(({ name }) => name).filter((name) => toolCards.has(name));
      count.value = replay.drawCount || Math.max(1, Math.min(6, selected.length || 3));
      locked = new Set((replay.meta?.islandLocks || []).filter((name) => selected.includes(name)));
      currentAdventure = Promise.resolve(replay);
      currentAdventureId = replay.id;
      renderBackpack(`已叫回第 ${replay.roundNumber} 場的道具。`);
    } else if (restoreBackpack(readTravelBackpack())) {
      renderBackpack("已帶著原有道具抵達新區域。");
      recordBackpack();
    } else {
      drawTools();
    }
  }

  const regions = byId("island-regions");
  const mapImage = document.querySelector(".island-board > img");
  regions.style.setProperty("--map-art", `url("${mapImage.src}")`);
  const svgNamespace = "http://www.w3.org/2000/svg";

  function readTravelBackpack() {
    try {
      return JSON.parse(params.get("backpack"));
    } catch {
      return null;
    }
  }

  function restoreBackpack(saved) {
    if (!Number.isInteger(saved?.count) || saved.count < 1 || saved.count > 6 ||
        !Array.isArray(saved.tools) || !Array.isArray(saved.locks)) return false;
    count.value = saved.count;
    selected = [...new Set(saved.tools)].filter((name) => allTools.includes(name)).slice(0, saved.count);
    locked = new Set(saved.locks.filter((name) => selected.includes(name)));
    currentAdventureId = saved.adventureId || null;
    return true;
  }

  draw.addEventListener("click", drawTools);
  count.addEventListener("change", drawTools);

  function drawTools() {
    const kept = selected.filter((name) => locked.has(name));
    const alternatives = allTools.filter((name) => !selected.includes(name));
    const fallback = allTools.filter((name) => selected.includes(name) && !locked.has(name));
    for (const group of [alternatives, fallback]) {
      while (kept.length < Number(count.value) && group.length) {
        kept.push(...group.splice(Math.floor(Math.random() * group.length), 1));
      }
    }
    selected = kept;
    renderBackpack(`抽到 ${selected.join("、")}。`);
    recordBackpack();
  }

  async function recordBackpack() {
    currentAdventureId = null;
    const pendingAdventure = rememberAdventure(destinationName, [...selected], undefined, Number(count.value), [...locked]);
    currentAdventure = pendingAdventure;
    const entry = await pendingAdventure;
    if (currentAdventure === pendingAdventure) {
      currentAdventureId = entry?.id || null;
      history.replaceState({ islandBackpack: backpackSnapshot() }, "");
    }
    historyView.render(historyScope);
  }

  historyView.render(historyScope);
  const missionLocation = locations.find(({ name }) => name === destinationName);
  if (missionLocation) {
    showMission(missionLocation);
    return;
  }

  byId("island-map").hidden = false;
  for (const [index, { name, pin: [pinX, pinY], boundary, tile }] of locations.entries()) {
    const control = button(name, () => visit(index));
    control.setAttribute("aria-label", name);
    const label = document.createElement("span");
    label.textContent = name;
    control.replaceChildren(label);
    byId("island-directory").append(button(name, () => visit(index)));
    control.style.setProperty("--x", pinX + "%");
    control.style.setProperty("--y", pinY + "%");
    const region = document.createElement("div");
    region.className = "island-region";
    region.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "mouse") region.classList.add("is-pointed");
    });
    region.addEventListener("pointerleave", () => region.classList.remove("is-pointed"));
    const area = document.createElement("div");
    area.className = "island-region-area";
    area.setAttribute("aria-hidden", "true");
    const points = boundary.split(", ").map((point) => point.split(" ").map((axis) => axis + "%").join(" "));
    region.style.setProperty("--region-shape", `polygon(${points.join(", ")})`);
    area.addEventListener("click", () => control.click());
    const terrain = document.createElement("div");
    terrain.className = "island-region-terrain";
    terrain.setAttribute("aria-hidden", "true");
    const outline = document.createElementNS(svgNamespace, "svg");
    outline.setAttribute("class", "island-region-outline");
    outline.setAttribute("viewBox", "0 0 100 100");
    outline.setAttribute("preserveAspectRatio", "none");
    outline.setAttribute("aria-hidden", "true");
    const border = document.createElementNS(svgNamespace, "polygon");
    border.setAttribute("points", boundary);
    border.setAttribute("vector-effect", "non-scaling-stroke");
    outline.append(border);
    if (tile) {
      region.classList.add("has-tile");
      const tileImage = document.createElement("img");
      const [left, top, width, height] = tile.bounds;
      tileImage.className = "island-region-tile";
      tileImage.src = tile.image;
      tileImage.alt = "";
      tileImage.style.left = left + "%";
      tileImage.style.top = top + "%";
      tileImage.style.width = width + "%";
      tileImage.style.height = height + "%";
      terrain.append(tileImage);
    }
    terrain.append(outline);
    region.append(terrain, area, control);
    regions.append(region);
  }
  const departure = byId("random-region");
  departure.addEventListener("click", () => {
    if (spinning) return;
    const destination = Math.floor(Math.random() * locations.length);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      visit(destination);
      return;
    }

    spinning = true;
    departure.setAttribute("aria-disabled", "true");
    const tiles = [...regions.children];
    const steps = tiles.length + 4;
    let highlighted;
    for (let step = 0; step <= steps; step++) {
      // A longer interval between each stop makes the wheel slow down.
      const progress = step / steps;
      const delay = 1300 * (progress * .4 + progress * progress * .6);
      setTimeout(() => {
        highlighted?.classList.remove("is-spinning");
        const index = (destination + step - 4 + tiles.length) % tiles.length;
        highlighted = tiles[index];
        highlighted.classList.add("is-spinning");
        departure.textContent = locations[index].name;
      }, delay);
    }
    setTimeout(() => {
      highlighted.classList.remove("is-spinning");
      departure.textContent = "✦ 隨機出發";
      departure.removeAttribute("aria-disabled");
      spinning = false;
      visit(destination);
    }, 1500);
  });
})();
