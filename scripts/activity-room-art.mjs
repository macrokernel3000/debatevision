import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const activityScenes = JSON.parse(fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../data/content/illustrated-activities.json"), "utf8").replace(/^\uFEFF/, ""));

export function sceneMarkup(id) {
  const scene = activityScenes[id];
  if (!scene) return "";
  const image = `../assets/backgrounds/play-scenes/${scene.art}`;
  const picture = `<picture><source media="(max-width: 560px)" srcset="${image}-mobile.webp" /><img src="${image}.webp" width="1440" height="960" alt="" fetchpriority="high" /></picture>`;
  if (!scene.action) return "";
  const salesArt = { supply: "needs", story: "concepts", target: "roles" };
  const choices = scene.choices.map(({ value, label, icon }) => `<button type="button" data-scene-variant="${value}" aria-pressed="false">${id === "sales-command" ? `<span class="sales-contract-art" aria-hidden="true"><img src="../assets/ui/deck-covers/mobile/${salesArt[value]}.webp" alt="" loading="lazy" decoding="async" /></span><strong>${label}</strong><span class="sales-contract-seal" aria-hidden="true">✓</span>` : id === "metaphor-compass" ? `<span class="compass-route-art" aria-hidden="true"><img src="../assets/ui/deck-covers/mobile/${value === "concrete" ? "items" : "concepts"}.webp" alt="" decoding="async" /></span><strong>${label}</strong><span class="compass-route-seal" aria-hidden="true">✓</span>` : id === "item-survival" ? label : `<span aria-hidden="true">${icon}</span>${label}`}</button>`).join("");
  const action = id === "sales-command" ? `<span class="sales-open-bell" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 24h22M8 22v-3a8 8 0 0 1 16 0v3M16 11V7m-3 0h6M4 28h24" /></svg></span><span>${scene.action}</span>` : scene.action;
  const loadout = id === "importance-duel"
    ? `<p class="duel-pool-label"><span>紅角</span><span>藍角</span>共用牌池（可複選）</p>
      <div class="scene-duel-mobile-pools" role="group" aria-label="抽選牌池，可複選"></div>
      <div class="scene-duel-seats">
        <button type="button" data-scene-deck="red" aria-haspopup="dialog"><span>紅角</span><span class="scene-seat-art" aria-hidden="true"></span><strong></strong><small>換牌池 ↗</small></button>
        <button type="button" data-scene-deck="blue" aria-haspopup="dialog"><span>藍角</span><span class="scene-seat-art" aria-hidden="true"></span><strong></strong><small>換牌池 ↗</small></button>
      </div>`
    : id === "metaphor-compass" ? ''
      : `<div class="scene-count-control"><strong data-scene-count-label>${id === "sales-command" ? "展示商品" : "抽選數量"}</strong><div><button type="button" data-scene-count-step="-1" aria-label="減少數量">−</button><output data-scene-count></output><button type="button" data-scene-count-step="1" aria-label="增加數量">＋</button></div></div>`;
  return `<section class="illustrated-launch" aria-label="選擇本局玩法">
    ${picture}
    ${loadout}
    <div class="scene-launch-controls">
      ${choices ? `<div class="scene-choices" role="group" aria-label="玩法版本">${choices}</div>` : ""}
      <button type="button" class="scene-primary" data-scene-draw>${id === "metaphor-compass" ? `<span class="compass-launch-rose" aria-hidden="true"><svg viewBox="0 0 200 200"><path d="M100 22 118 100 100 178 82 100Z" fill="#eed6a0"/><path d="M100 22 100 178 82 100Z" fill="#407a77"/><circle cx="100" cy="100" r="10" fill="#f8e8bb"/></svg></span><span class="compass-launch-label">${action}<span aria-hidden="true"> ↗</span></span>` : `${action}${id === "sales-command" ? "" : '<span aria-hidden="true"> →</span>'}`}</button>
    </div>
  </section>
  ${id === "importance-duel" ? '<dialog class="scene-deck-dialog" aria-labelledby="scene-deck-title"><header><h2 id="scene-deck-title"></h2><button type="button" data-scene-deck-close aria-label="關閉牌池選擇">×</button></header><div class="scene-deck-options"></div></dialog>' : ""}
  <div class="scene-settings-bar"><button type="button" data-scene-settings aria-expanded="false"><span aria-hidden="true">⚙</span> 卡池與數量</button>${id === "item-survival" ? '<a href="./island.html">探索奇想島 ↗</a>' : ""}<span class="scene-draw-status" role="status"></span></div>`;
}
