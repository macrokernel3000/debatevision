(() => {
  "use strict";

  // Each landmark has an illustration center and a separate map label position.
  const locations = [
    { name: "無人島", art: [84, 77], pin: [84, 87] },
    { name: "中世紀城堡", art: [30, 18], pin: [33, 25] },
    { name: "豪華郵輪", art: [69, 52], pin: [69, 60] },
    { name: "雲端城市", art: [85, 16], pin: [85, 29] },
    { name: "遊戲世界", art: [48, 66], pin: [48, 65] },
    { name: "棉花糖花園", art: [19, 33], pin: [17, 39] },
    { name: "彩虹車站", art: [48, 43], pin: [49, 42] },
    { name: "蘑菇小鎮", art: [14, 53], pin: [14, 62] },
    { name: "泡泡海灣", art: [49, 85], pin: [48, 88] },
    { name: "企鵝冰店", art: [86, 47], pin: [87, 55] },
    { name: "月亮郵局", art: [57, 26], pin: [65, 33] },
    { name: "音樂森林", art: [26, 70], pin: [30, 77] }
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

  for (const [index, { name, pin: [pinX, pinY] }] of locations.entries()) {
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
    byId("island-regions").append(control);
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
