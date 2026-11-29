import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const activityScenes = JSON.parse(fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../data/content/illustrated-activities.json"), "utf8").replace(/^\uFEFF/, ""));

export function sceneMarkup(id) {
  const scene = activityScenes[id];
  if (!scene) return "";
  const image = `../assets/backgrounds/play-scenes/${scene.art}`;
  const picture = `<picture><source media="(max-width: 560px)" srcset="${image}-mobile.webp" /><img src="${image}.webp" width="1440" height="960" alt="" fetchpriority="high" /></picture>`;
  if (!scene.action) return `<div class="illustrated-cover" aria-hidden="true">${picture}</div>`;
  const choices = scene.choices.map(({ value, label, icon }) => `<button type="button" data-scene-variant="${value}" aria-pressed="false"><span aria-hidden="true">${icon}</span>${label}</button>`).join("");
  return `<section class="illustrated-launch" aria-label="選擇本局玩法">
    ${picture}
    <div class="scene-launch-controls">
      ${choices ? `<div class="scene-choices" role="group" aria-label="玩法版本">${choices}</div>` : `<div class="scene-contenders" aria-hidden="true"><span>紅角</span><span>VS</span><span>藍角</span></div>`}
      <button type="button" class="scene-primary" data-scene-draw>${scene.action}<span aria-hidden="true"> →</span></button>
    </div>
  </section>
  <div class="scene-settings-bar"><button type="button" data-scene-settings aria-expanded="false"><span aria-hidden="true">⚙</span> 卡池與數量</button>${id === "item-survival" ? '<a href="./island.html">探索奇想島 ↗</a>' : ""}<span class="scene-draw-status" role="status"></span></div>`;
}
