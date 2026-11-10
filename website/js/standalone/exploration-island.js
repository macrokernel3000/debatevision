(() => {
  "use strict";

  // Each landmark has an illustration center and a separate map label position.
  const locations = [
    { name: "無人島", art: [84, 77], pin: [84, 87], boundary: "70 79, 75 70, 81 65, 90 65, 96 71, 99 79, 94 88, 82 90, 73 87" },
    { name: "中世紀城堡", art: [30, 18], pin: [33, 25], boundary: "20 20, 24 11, 30 8, 36 12, 39 20, 36 26, 27 27" },
    { name: "豪華郵輪", art: [69, 52], pin: [69, 60], boundary: "56 56, 57 53, 60 51, 63 50, 65 48, 67 47, 69 46, 71 47, 72 49, 73 50, 74 52, 73 54, 71 56, 68 57, 65 58, 64 60, 61 60, 59 59" },
    { name: "雲端城市", art: [85, 16], pin: [85, 29], boundary: "74 17, 78 10, 86 5, 94 8, 98 16, 96 24, 91 30, 81 28, 76 24" },
    { name: "遊戲世界", art: [48, 66], pin: [48, 65], boundary: "39 68, 41 61, 48 58, 54 61, 58 68, 54 73, 43 73" },
    { name: "棉花糖花園", art: [19, 33], pin: [17, 39], boundary: "9 34, 13 28, 19 25, 25 28, 29 36, 24 41, 14 42" },
    { name: "彩虹車站", art: [48, 43], pin: [49, 42], boundary: "40 45, 44 40, 50 39, 56 38, 62 36, 61 43, 56 47, 46 49" },
    { name: "蘑菇小鎮", art: [14, 53], pin: [14, 62], boundary: "6 55, 10 49, 16 47, 21 52, 22 58, 17 62, 8 61" },
    { name: "泡泡海灣", art: [49, 85], pin: [48, 88], boundary: "36 87, 40 81, 46 78, 54 78, 60 83, 62 88, 55 94, 44 94" },
    { name: "企鵝冰店", art: [86, 47], pin: [87, 55], boundary: "79 48, 82 42, 87 41, 92 45, 95 51, 92 55, 85 56, 80 53" },
    { name: "月亮郵局", art: [57, 26], pin: [65, 33], boundary: "51 28, 54 21, 60 20, 64 24, 67 31, 62 35, 54 33" },
    { name: "音樂森林", art: [26, 70], pin: [30, 77], boundary: "16 70, 20 64, 27 62, 34 65, 36 72, 32 77, 23 78, 17 75" }
  ];
  const categories = {
    "固定與搬運": ["繩索", "膠帶", "背包", "垃圾袋"],
    "標記與照明": ["粉筆", "防水筆", "筆記本", "手電筒"],
    "遮擋與保護": ["雨傘", "鋁箔紙", "睡袋", "水壺"]
  };
  const byId = (id) => document.getElementById(id);
  const dialog = byId("island-mission");
  const filter = byId("item-filter");
  const itemList = byId("island-items");
  const results = byId("island-results");
  const draw = byId("draw-items");
  const status = byId("island-status");
  const allTools = Object.values(categories).flat();
  const toolCards = new Map(window.DEBATE_DECKS.items.cards.map((card) => [card.name, card]));
  const worlds = new Map(window.DEBATE_DECKS.worlds.cards.map((card) => [card.name, card]));
  let current = -1;
  let selected = [];
  let locked = new Set();

  function button(label, action) {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = label;
    element.addEventListener("click", action);
    return element;
  }

  function pool() {
    return categories[filter.value] || allTools;
  }

  function renderBackpack(message) {
    itemList.replaceChildren(...pool().map((name) => {
      const control = button(name, () => {
        if (locked.has(name)) return;
        if (selected.includes(name)) selected = selected.filter((item) => item !== name);
        else if (selected.length < 3) selected.push(name);
        renderBackpack();
        [...itemList.children].find((item) => item.textContent === name)?.focus();
      });
      control.setAttribute("aria-pressed", selected.includes(name));
      control.setAttribute("aria-disabled", locked.has(name) || (selected.length === 3 && !selected.includes(name)));
      return control;
    }));

    results.replaceChildren(...selected.map((name) => {
      const tile = document.createElement("article");
      const card = toolCards.get(name);
      const artwork = card?.image || card?.iconAsset;
      if (artwork) {
        const image = document.createElement("img");
        image.src = artwork;
        image.alt = "";
        tile.append(image);
      }
      const title = document.createElement("h4");
      title.textContent = name;
      tile.append(title);
      const lock = button(locked.has(name) ? "已鎖定" : "鎖定", () => {
        if (locked.has(name)) locked.delete(name);
        else locked.add(name);
        renderBackpack();
        results.children[selected.indexOf(name)].querySelector("button").focus();
      });
      lock.setAttribute("aria-label", `${locked.has(name) ? "解鎖" : "鎖定"}${name}`);
      lock.setAttribute("aria-pressed", locked.has(name));
      tile.append(lock);
      return tile;
    }));
    status.textContent = message || `已選 ${selected.length}／3 件。鎖定的道具會留在背包。`;
    draw.disabled = locked.size === 3;
  }

  function visit(index) {
    current = index;
    const { name, art: [artX, artY] } = locations[index];
    const world = worlds.get(name);
    const art = dialog.querySelector(".mission-landmark");
    art.style.setProperty("--art-x", artX + "%");
    art.style.setProperty("--art-y", artY + "%");
    byId("mission-number").textContent = `奇想島 ／ 第 ${String(index + 1).padStart(2, "0")} 站`;
    byId("mission-title").textContent = name;
    byId("mission-story").textContent = world.lore;
    byId("mission-steps").replaceChildren(...world.challenges.map((step) => {
      const li = document.createElement("li");
      li.textContent = step.replace(/^第\d+關：/, "");
      return li;
    }));
    selected = [];
    locked = new Set();
    filter.selectedIndex = 0;
    renderBackpack();
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  const regions = byId("island-regions");
  const mapImage = document.querySelector(".island-board > img");
  regions.style.setProperty("--map-art", `url("${mapImage.src}")`);
  const svgNamespace = "http://www.w3.org/2000/svg";

  for (const [index, { name, pin: [pinX, pinY], boundary }] of locations.entries()) {
    const control = button(name, () => visit(index));
    const number = String(index + 1).padStart(2, "0");
    control.dataset.number = number;
    control.setAttribute("aria-label", name);
    const label = document.createElement("span");
    label.textContent = name;
    control.replaceChildren(label);
    byId("island-directory").append(button(`${number}　${name}`, () => visit(index)));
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
    terrain.append(outline);
    region.append(terrain, area, control);
    regions.append(region);
  }
  for (const name of ["所有道具", ...Object.keys(categories)]) filter.add(new Option(name));
  filter.addEventListener("change", () => renderBackpack());
  draw.addEventListener("click", () => {
    const kept = selected.filter((name) => locked.has(name));
    const alternatives = pool().filter((name) => !selected.includes(name));
    const fallback = pool().filter((name) => selected.includes(name) && !locked.has(name));
    for (const group of [alternatives, fallback]) {
      while (kept.length < 3 && group.length) {
        kept.push(...group.splice(Math.floor(Math.random() * group.length), 1));
      }
    }
    selected = kept;
    renderBackpack(`抽到 ${selected.join("、")}。`);
  });
  byId("random-region").addEventListener("click", () => {
    const options = locations.map((_, index) => index).filter((index) => index !== current);
    visit(options[Math.floor(Math.random() * options.length)]);
  });
})();
