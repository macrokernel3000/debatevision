import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {runInNewContext} from "node:vm";

const root = resolve(import.meta.dirname,"..");
const context = {window:{}};
runInNewContext(readFileSync(resolve(root,"data/generated/decks.js"),"utf8"),context);
const cards = context.window.DEBATE_DECKS.concepts.cards;
const ideas = JSON.parse(readFileSync(resolve(root,"assets/portraits/sales/ideas.json"),"utf8"));
const expected = new Set(), files = new Set();
for (const card of cards) {
  expected.add(`concepts:${card.name}`);
  if (card.rarity === "需求") expected.add(`needs:${card.name}`);
}
assert.deepEqual(new Set(Object.keys(ideas)),expected,"Idea map must cover all concepts and needs");
for (const key of expected) {
  const art = ideas[key];
  assert.match(art.image,/^\.\.\/assets\/portraits\/sales\/ideas-\d{2}\.webp$/);
  assert.ok([1,4].includes(art.columns) && art.columns === art.rows,key);
  assert.ok(Number.isInteger(art.index) && art.index >= 0 && art.index < art.columns * art.rows,key);
  const file = resolve(root,art.image.slice(3));
  if (!files.has(file)) {
    const bytes = readFileSync(file);
    assert.equal(bytes.toString("ascii",0,4),"RIFF");
    assert.equal(bytes.toString("ascii",8,12),"WEBP");
    assert.ok(bytes.length < 900000,`Artwork too large: ${file}`);
    files.add(file);
  }
}
assert.equal(new Set(cards.map(card => `${ideas[`concepts:${card.name}`].image}:${ideas[`concepts:${card.name}`].index}`)).size,new Set(cards.map(card => card.name)).size,"Distinct ideas must not share unrelated artwork");
console.log(`Sales ideas passed: ${cards.length} concept rows, ${expected.size} deck/name mappings, ${files.size} artwork files.`);
