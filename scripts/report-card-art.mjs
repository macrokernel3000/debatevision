import { readFileSync } from "node:fs";
import vm from "node:vm";

// Coverage is not an art-quality score; symbolic relation cards are intentional.
const sandbox = { window: {} };
vm.runInNewContext(readFileSync(new URL("../data/generated/decks.js", import.meta.url), "utf8"), sandbox);
const report = Object.entries(sandbox.window.DEBATE_DECKS).map(([id, deck]) => {
  const missing = deck.cards.filter((card) => !card.image && !card.iconAsset);
  return { id, cards: deck.cards.length, withArt: deck.cards.length - missing.length,
    intentionalSymbols: id === "relations" ? missing.length : 0,
    withoutArt: id === "relations" ? [] : missing.map((card) => card.name) };
});
console.log(JSON.stringify({
  note: "有圖不代表畫風已一致；此表只追蹤大卡圖缺口，關係符號不算缺圖。",
  remaining: report.reduce((sum, row) => sum + row.withoutArt.length, 0),
  decks: report
}, null, 2));
