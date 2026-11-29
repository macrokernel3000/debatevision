import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sandbox = { console, window: {} };
vm.createContext(sandbox);
vm.runInContext(
  fs.readFileSync(path.join(root, "website/js/services/history-replay.js"), "utf8"),
  sandbox,
  { filename: "history-replay.js" }
);

function card(name, deckId, rarity = "A", hooks = []) {
  return { name, deckId, deckLabel: deckId, rarity, lore: `${name} lore`, hooks };
}

const environment = card("無人島", "worlds");
const members = [
  card("道具1", "items"),
  card("職業1", "roles"),
  card("動物1", "creatures"),
  card("異族1", "summons", "異族"),
  card("超能1", "summons", "超能"),
  card("特職1", "summons", "特職"),
  card("道具2", "items"),
  card("職業2", "roles"),
  card("動物2", "creatures"),
  card("異族2", "summons", "異族"),
  card("超能2", "summons", "超能"),
  card("特職2", "summons", "特職")
];
const pools = {
  worlds: [environment],
  items: members.filter((value) => value.deckId === "items"),
  roles: [...members.filter((value) => value.deckId === "roles"), card("學習策劃員", "roles")],
  creatures: members.filter((value) => value.deckId === "creatures"),
  summons: members.filter((value) => value.deckId === "summons"),
  missions: [card("治理城市", "missions")],
  concepts: [card("成長", "concepts", "概念"), card("成長", "concepts", "需求")]
};
const cardKey = (value) => `${value.deckId}::${value.rarity}::${value.name}`;
const replay = sandbox.window.DEBATE_HISTORY_REPLAY.create({
  cardKey,
  cardsFrom: (deckId) => pools[deckId] || [],
  normalizeCard: (value, deckId) => ({ ...value, deckId, hooks: value.hooks || [] }),
  withEnvironmentHooks: (value, stage) => ({
    ...value,
    hooks: [`${value.name} @ ${stage?.name || "無異境"}`]
  })
});

const oldEntry = {
  variant: "冒險版：2 組",
  cards: [environment, ...members].map(({ name, deckId, deckLabel, rarity }) => ({
    name,
    deckId,
    deckLabel,
    rarity
  }))
};
const oldCards = replay.cardsForEntry(oldEntry);
const oldBattle = replay.itemEnvironment(oldEntry, oldCards, "worlds");
assert.equal(oldBattle.kind, "battle");
assert.equal(oldBattle.groups.length, 2);
assert.ok(oldBattle.groups.every((group) => (
  group.items.length === 1
  && group.roles.length === 1
  && group.creatures.length === 1
  && group.aliens.length === 1
  && group.powers.length === 1
  && group.specialists.length === 1
)));
assert.equal(oldBattle.groups[0].items[0].hooks[0], "道具1 @ 無人島");

const newEntry = {
  ...oldEntry,
  meta: {
    survivalVariant: "battle",
    groupCount: 2,
    counts: { items: 1, roles: 1, creatures: 1, aliens: 1, powers: 1, specialists: 1 }
  }
};
assert.equal(replay.itemEnvironment(newEntry, replay.cardsForEntry(newEntry), "worlds").groups.length, 2);

const normalEntry = {
  variant: "求生版：道具",
  cards: [
    oldEntry.cards[0],
    { ...oldEntry.cards[1], hooks: ["saved hook"] }
  ]
};
const normalCards = replay.cardsForEntry(normalEntry);
assert.equal(JSON.stringify(normalCards[1].hooks), JSON.stringify(["saved hook"]));
const normalReplay = replay.itemEnvironment(normalEntry, normalCards, "worlds");
assert.equal(normalReplay.kind, "combo");
assert.equal(normalReplay.cards[0].hooks[0], "道具1 @ 無人島");

const summonCards = [pools.missions[0], pools.summons[0]];
const summonReplay = replay.stageAndCards(summonCards, "missions");
assert.equal(summonReplay.stage.name, "治理城市");
assert.deepEqual(summonReplay.cards.map((value) => value.name), ["異族1"]);

const legacySummonReplay = replay.stageAndCards([
  card("異族1", "summons", "異族", ["請說明「異族1」在任務「治理城市」時該怎麼做。"])
], "missions");
assert.equal(legacySummonReplay.stage.name, "治理城市");
assert.equal(legacySummonReplay.recovered, true);
assert.deepEqual(legacySummonReplay.cards.map((value) => value.name), ["異族1"]);

const incompleteSummonReplay = replay.stageAndCards([card("異族1", "summons", "異族")], "missions");
assert.equal(incompleteSummonReplay.stage, null);

const growth = { name: "成長", deckId: "concepts" };
assert.equal(replay.cardsForEntry({ cards: [{ ...growth, rarity: "需求" }] })[0].rarity, "需求");
assert.equal(replay.cardsForEntry({ cards: [growth] })[0].rarity, "概念");

const oldProfession = { name: "老師", deckId: "roles", rarity: "A", hooks: ["原本的提問"] };
const [profession] = replay.cardsForEntry({ cards: [oldProfession] });
assert.deepEqual([cardKey(profession), profession.lore, profession.hooks[0], oldProfession.name], ["roles::A::學習策劃員", "學習策劃員 lore", "原本的提問", "老師"]);

const saved = new Map();
let denyWrites = false;
let queue = Promise.resolve();
sandbox.window.localStorage = {
  getItem: (key) => saved.get(key) ?? null,
  setItem: (key, value) => {
    if (denyWrites) throw new Error("storage full");
    saved.set(key, value);
  }
};
sandbox.window.navigator = { locks: { request: (key, action) => queue = queue.then(action) } };
vm.runInContext(
  fs.readFileSync(path.join(root, "website/js/services/history-service.js"), "utf8"),
  sandbox,
  { filename: "history-service.js" }
);
const { create } = sandbox.window.DEBATE_HISTORY_SERVICE;
const a = create();
const b = create();
const scope = "reality-summon";
const [one, two] = await Promise.all([
  a.remember(scope, { cards: summonCards }),
  b.remember(scope, { cards: summonCards })
]);
assert.equal(one.roundNumber, 1);
assert.equal(two.roundNumber, 2);
assert.equal(a.entries(scope).length, 2);
const firstKey = a.entryKey(one);
await a.togglePin(scope, firstKey);
await b.updateRoundLocks(scope, firstKey, "summonLocks", ["card-0"]);
assert.equal(a.pinnedEntry(scope, firstKey).meta.summonLocks[0], "card-0");
await b.updateRoundLocks(scope, firstKey, "salesLocks", ["challenge", "product-1", "product-5"]);
assert.equal(replay.salesLocks(a.pinnedEntry(scope, firstKey), 2).join(","), "challenge,product-1");
assert.equal(a.pinnedEntry(scope, firstKey).meta.summonLocks[0], "card-0");
await b.unpin(scope, firstKey);
assert.equal(a.pinnedEntries(scope).length, 0);
denyWrites = true;
const unsaved = await a.remember("wonder-island", { cards: [environment] });
assert.equal(a.storageUnavailable, true);
assert.equal(a.entries("wonder-island")[0].id, unsaved.id);
denyWrites = false;
await b.clearScope(scope);
await b.remember("wonder-island", { cards: [environment] });
await a.remember("wonder-island", { cards: [environment] });
assert.equal(b.entries("wonder-island").length, 3);
assert.equal(new Set(b.entries("wonder-island").map((entry) => entry.roundNumber)).size, 3);
assert.equal(b.entries(scope).length, 0);
assert.equal(a.storageUnavailable, false);

console.log("歷史回放檢查通過。");
console.log("- 舊冒險紀錄可推回分組");
console.log("- 新紀錄保存分組設定");
console.log("- 回放卡片重新套用異境提問");
console.log("- 現實召喚回放保留任務與召喚卡分工");
console.log("- 舊現實召喚紀錄可由保存的任務引導文字還原");
console.log("- 同名卡以紀錄保存的分組重現，舊紀錄仍可讀取");
