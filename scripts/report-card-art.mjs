import { existsSync, readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const website = new URL("website/", root);
const items = new URL("assets/illustrations/items/", root);
const atlasKeys = new Set();
const readJSON = url => JSON.parse(readFileSync(url, "utf8"));
const manifests = ["locations/atlas.json", "roles/atlas.json", "roles/legacy-atlas.json"];
if (existsSync(items)) {
  for (const file of readdirSync(items).filter(name => /^atlas-\d{2}\.json$/.test(name))) {
    manifests.push("items/" + file);
  }
}
for (const manifest of manifests) {
  const url = new URL("assets/illustrations/" + manifest, root);
  const { deckId, image, columns, rows, cards } = readJSON(url);
  if (!existsSync(new URL(image, url)) || cards.length > columns * rows) throw new Error("Invalid atlas: " + manifest);
  // A null cell deliberately keeps the card's individual image.
  for (const name of cards) if (name) atlasKeys.add(deckId + ":" + name);
}
const ideas = readJSON(new URL("assets/portraits/sales/ideas.json", root));
for (const [key, art] of Object.entries(ideas)) {
  if (!existsSync(new URL(art.image, website)) || !Number.isInteger(art.index) || art.index < 0 || art.index >= art.columns * art.rows) {
    throw new Error("Invalid idea illustration: " + key);
  }
  atlasKeys.add(key);
}

const sandbox = { window: {} };
vm.runInNewContext(readFileSync(new URL("data/generated/decks.js", root), "utf8"), sandbox);
const report = Object.entries(sandbox.window.DEBATE_DECKS).map(([id, deck]) => {
  const atlasOnly = ["locations", "roles", "concepts", "needs"].includes(id);
  let withAtlas = 0, withDirectArt = 0, intentionalSymbols = 0;
  const withoutArt = [];
  for (const card of deck.cards) {
    if (atlasKeys.has(id + ":" + card.name)) withAtlas++;
    else if (!atlasOnly && [card.image, card.iconAsset].some(path => path && existsSync(new URL(path, website)))) withDirectArt++;
    else if (id === "relations") intentionalSymbols++;
    else withoutArt.push(card.name);
  }
  return { id, cards: deck.cards.length, withArt: withAtlas + withDirectArt,
    withAtlas, withDirectArt, intentionalSymbols, withoutArt };
});
console.log(JSON.stringify({
  note: "有圖不代表畫風已一致；此表只追蹤大卡圖缺口，關係符號不算缺圖。",
  intentionalSymbols: report.reduce((sum, row) => sum + row.intentionalSymbols, 0),
  remaining: report.reduce((sum, row) => sum + row.withoutArt.length, 0),
  decks: report
}, null, 2));
