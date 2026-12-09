import assert from "node:assert/strict";
import {readFileSync, statSync} from "node:fs";
import {resolve} from "node:path";
import {runInNewContext} from "node:vm";

const root = resolve(import.meta.dirname, "..");
const context = {window:{}};
runInNewContext(readFileSync(resolve(root,"data/generated/decks.js"),"utf8"), context);
const mode = JSON.parse(readFileSync(resolve(root,"data/modes/銷售密令.json"),"utf8"));
const portraits = JSON.parse(readFileSync(resolve(root,"assets/portraits/sales/portraits.json"),"utf8"));
const cells = new Set(), files = new Set();
let count = 0;
for (const deck of mode.salesAudienceDecks) {
  for (const card of context.window.DEBATE_DECKS[deck].cards) {
    const key = `${deck}:${card.name}`, entry = portraits[key];
    assert.ok(entry, `Missing customer portrait: ${key}`);
    assert.match(entry.image, /^\.\.\/assets\/portraits\/sales\/[a-z]+-\d{2}\.webp$/);
    assert.equal(entry.columns,4); assert.equal(entry.rows,4);
    assert.ok(Number.isInteger(entry.index) && entry.index >= 0 && entry.index < 16, key);
    const cell = `${entry.image}:${entry.index}`;
    assert.ok(!cells.has(cell), `Two customers share a portrait: ${key}`);
    cells.add(cell);
    const file = resolve(root,entry.image.slice(3));
    if (!files.has(file)) {
      const bytes = readFileSync(file);
      assert.equal(bytes.toString("ascii",0,4),"RIFF");
      assert.equal(bytes.toString("ascii",8,12),"WEBP");
      assert.ok(statSync(file).size < 750000, `Atlas too large: ${file}`);
      files.add(file);
    }
    count++;
  }
}
assert.equal(Object.keys(portraits).length,count,"Stale customer mappings remain");
console.log(`Customer portraits passed: ${count} unique customers in ${files.size} WebP atlases.`);
