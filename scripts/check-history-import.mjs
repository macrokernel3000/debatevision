import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const record = new Map();
const key = "debatevision-draw-history";
let failWrite = "";
let queue = Promise.resolve();
const window = {
  navigator: { locks: { request(_name, fn) {
    const task = queue.then(fn);
    queue = task.catch(() => {});
    return task;
  } } },
  localStorage: {
    getItem: (k) => record.get(k) ?? null,
    setItem(k, v) {
      if (k === failWrite) throw new Error("Storage unavailable");
      record.set(k, v);
    },
    removeItem: (k) => record.delete(k)
  }
};
const context = vm.createContext({ window });
for (const file of ["data/generated/decks.js", "website/js/services/history-import.js", "website/js/services/history-replay.js", "website/js/services/history-service.js"]) {
  vm.runInContext(fs.readFileSync(new URL("../" + file, import.meta.url), "utf8"), context, { filename: file });
}
const scope = "reality-summon";
const entry = (id, name = "史萊姆") => ({ id, modeId: scope, cards: [{ name, deckId: "summons" }] });
const legacy = { scope, recent: [entry("one")], pinned: [entry("one")] };
const read = (data, target = scope) => window.DEBATE_HISTORY_IMPORT.readFile(new Blob([JSON.stringify(data)]), target);
const clean = (value) => JSON.parse(JSON.stringify(value));
const parsed = await read(legacy);
assert.deepEqual(clean(parsed), { recent: legacy.recent, pinned: legacy.pinned });
assert.deepEqual(clean(await read({ ...legacy, schemaVersion: 1 })), clean(parsed));
for (const [data, message] of [
  [{ ...legacy, schemaVersion: 2 }, /版本/], [{ ...legacy, scope: "elsewhere" }, /其他活動/],
  [{ ...legacy, pinned: Array(101).fill(entry("x")) }, /100/],
  [{ ...legacy, recent: [{ ...entry("one"), modeId: "elsewhere" }] }, /第 1 筆/],
  [{ ...legacy, recent: [entry("one", "<b>不是純文字</b>")] }, /第 1 筆/],
  [{ ...legacy, recent: [{ ...entry("one"), variant: "冒險版：100 組" }] }, /第 1 筆/],
  [{ ...legacy, recent: [{ ...entry("one"), meta: { groupCount: 90 } }] }, /第 1 筆/],
  [{ ...legacy, recent: [{ cards: [{ name: "牌", deckId: "unknown" }] }] }, /第 1 筆/]
]) await assert.rejects(read(data), message);
await assert.rejects(window.DEBATE_HISTORY_IMPORT.readFile(new Blob(["{"]), scope), /JSON/);
await assert.rejects(window.DEBATE_HISTORY_IMPORT.readFile({ size: 5 * 1024 * 1024 }, scope), /4 MB/);
const readCard = (mode, card) => read({ scope: mode, recent: [{ cards: [card] }], pinned: [] }, mode);
await assert.rejects(readCard("item-survival", { deckId: "items", name: "已停用的教材道具" }), /第 1 筆.+已停用的教材道具.+遊戲版本/);
await assert.rejects(readCard("item-survival", { deckId: "roles", name: "已停用的教材角色" }), /已停用的教材角色/);
for (const card of [
  { deckId: "roles", name: "老師" }, { deckId: "items", name: "水壺", rarity: "舊版分類" },
  { deckId: "concepts", name: "成長", rarity: "概念" }, { deckId: "concepts", name: "成長", rarity: "需求" }
]) assert.deepEqual(clean((await readCard("card-dictionary", card)).recent[0].cards[0]), card);
await readCard("sales-command", { deckId: "concepts", name: "無概念" });
const island = { id: "legacy-0", cards: [{ name: "海港" }], drawCount: 3, meta: { islandLocks: [] } };
assert.equal((await read({ scope: "wonder-island", recent: [island], pinned: [] }, "wonder-island")).recent[0].id, island.id);

const create = () => window.DEBATE_HISTORY_SERVICE.create({ limit: 3, pinnedLimit: 2 });
const tabA = create(), tabB = create();
const keep = await tabA.remember(scope, entry("keep", "狼人"));
await tabB.remember("other", entry("other"));
const backup = await read({
  ...legacy,
  recent: [entry("keep", "殭屍"), entry("one"), entry("one"), entry("two"), entry("three")],
  pinned: [entry("keep", "獸人"), entry("one"), entry("two")]
});
const before = [...record];
const preview = tabA.previewImport(scope, backup);
assert.deepEqual([...record], before);
assert.deepEqual(clean(preview.plan.map(({ add, duplicates, full }) => [add.length, duplicates, full])), [[2, 2, 1], [2, 0, 1]]);
failWrite = key + "-pinned";
await assert.rejects(tabA.mergeImport(scope, backup, preview.revision), /匯入已取消/);
assert.deepEqual([...record], before);
assert.equal(tabA.storageUnavailable, false);
failWrite = "";
const writes = await Promise.allSettled([
  tabA.mergeImport(scope, backup, preview.revision),
  tabB.mergeImport(scope, backup, preview.revision)
]);
assert.equal(writes[0].status, "fulfilled");
assert.match(writes[1].reason.message, /預覽後/);
assert.deepEqual(clean(tabB.entries(scope)[0]), clean(keep));
assert.deepEqual(clean(tabB.pinnedEntries(scope)[0]), clean(keep));
assert.equal(tabA.entries("other").length, 1);
assert.equal(tabA.exportScope(scope).schemaVersion, 1);
const completedAt = "2026-12-02T09:30:00.000Z";
const summon = { version: 1, kind: "summon", completedAt, proposalSlot: 0, turns: 2 };
const roundKey = tabA.entryKey(keep);
await Promise.all([tabA.updateRoundLocks(scope, roundKey, "summonLocks", ["card-0"]), tabB.updateSessionResult(scope, roundKey, summon)]);
for (const item of [tabA.entry(scope, roundKey), tabB.pinnedEntry(scope, roundKey)]) {
  assert.deepEqual(clean(item.meta), { summonLocks: ["card-0"], sessionResult: summon });
}
assert.deepEqual(clean(await tabA.updateSessionResult(scope, "missing", summon)), { changed: false, persisted: false });
await read(tabA.exportScope(scope));
const duelScope = "importance-duel";
const duel = { version: 1, kind: "duel", completedAt, aspect: "公平", verdict: "more-reasons" };
const duelRound = await tabA.remember(duelScope, { cards: [entry("one").cards[0]] });
const duelKey = tabA.entryKey(duelRound);
assert.deepEqual(clean(await tabA.updateSessionResult(duelScope, duelKey, duel)), { changed: true, persisted: true });
await read(tabA.exportScope(duelScope), duelScope);
const contextual = { ...duel, context: "城市 <em>停電</em>" };
await tabA.updateSessionResult(duelScope, duelKey, contextual);
assert.deepEqual(clean((await read(tabA.exportScope(duelScope), duelScope)).recent[0].meta.sessionResult), contextual);
const metaphorScope = "metaphor-compass";
const expeditionScope = "item-survival";
const expedition = { version:1, kind:"expedition", completedAt, variant:"battle", equipmentSlot:1, team:2 };
const world = {deckId:"worlds", name:window.DEBATE_DECKS.worlds.cards[0].name};
const kit = window.DEBATE_DECKS.items.cards.slice(0, 2).map(card => ({deckId:"items", name:card.name}));
const trip = {cards:[world, ...kit], meta:{survivalVariant:"battle", groupCount:2}};
const readTrip = (result, row = trip) => read({scope:expeditionScope, recent:[{...row,meta:{...row.meta,sessionResult:result}}], pinned:[]}, expeditionScope);
assert.equal((await readTrip(expedition)).recent[0].meta.sessionResult.team, 2);
assert.equal((await readTrip({...expedition, variant:"survival", team:null}, {cards:kit})).recent[0].meta.sessionResult.equipmentSlot, 1);
for (const change of [{team:1}, {equipmentSlot:2}, {variant:"survival",team:null}, {equipmentSlot:-1}, {team:9}, {other:"extra"}]) {
  await assert.rejects(readTrip({...expedition,...change}), /欄位|裝備/);
}
await assert.rejects(tabA.updateSessionResult(scope, roundKey, expedition), /欄位/);
const phrase = [{ deckId: "concepts", name: "人生" }, { deckId: "relations", name: "就像" }, { deckId: "items", name: "水壺" }];
const metaphor = { version: 1, kind: "metaphor", completedAt };
const readPhrase = (result, cards = phrase) => read({ scope: metaphorScope, recent: [{ cards, meta: { sessionResult: result } }], pinned: [] }, metaphorScope);
for (const value of [metaphor, { ...metaphor, condition: "資源 <足夠> 時" }]) {
  assert.deepEqual(clean((await readPhrase(value)).recent[0].meta.sessionResult), value);
}
for (const value of [{ condition: " " }, { condition: "字".repeat(81) }, { other: 0 }]) {
  await assert.rejects(readPhrase({ ...metaphor, ...value }), /欄位/);
}
await assert.rejects(readPhrase(metaphor, phrase.slice(0, 2)), /命題缺少/);
const phraseRow = { id: "phrase-one", cards: phrase, meta: { sessionResult: { ...metaphor, condition: "互相回應時" } } };
const phraseBackup = await read({ scope: metaphorScope, recent: [phraseRow], pinned: [phraseRow] }, metaphorScope);
await tabA.mergeImport(metaphorScope, phraseBackup, tabA.previewImport(metaphorScope, phraseBackup).revision);
for (const restored of [tabB.entry(metaphorScope, phraseRow.id), tabB.pinnedEntry(metaphorScope, phraseRow.id)]) {
  assert.deepEqual(clean(restored), phraseRow);
}
const salesScope = "sales-command";
const sales = { version: 1, kind: "sales", completedAt, productSlot: 0, decision: "consider" };
const sale = { cards: [{ deckId: "items", name: "水壺" }], meta: { sessionResult: sales } };
const readSale = (result) => read({ scope: salesScope, recent: [{ ...sale, meta: { sessionResult: result } }], pinned: [] }, salesScope);
assert.deepEqual(clean((await readSale(sales)).recent[0]), sale);
await assert.rejects(readSale({ ...sales, productSlot: 1 }), /不存在的商品/);
for (const value of [{ decision: "unknown" }, { productSlot: -1 }, { productSlot: 6 }, { note: "extra" }]) {
  await assert.rejects(readSale({ ...sales, ...value }), /欄位/);
}
const listed = await tabA.remember(salesScope, { ...sale, cards: [...sale.cards, { deckId: "items", name: "桌燈" }] });
const salesKey = tabA.entryKey(listed);
await tabA.togglePin(salesScope, salesKey);
assert.equal((await tabA.updateSalesProduct(salesKey, 2)).changed, false);
assert.equal((await tabA.updateSalesProduct(salesKey, 1)).persisted, true);
const salesBackup = await read(tabA.exportScope(salesScope), salesScope);
for (const restored of [salesBackup.recent[0], salesBackup.pinned[0]]) {
  assert.deepEqual(clean(restored.meta), { sessionResult: sales, salesProductSlot: 1 });
}
const readSlot = (salesProductSlot, target = salesScope) => read({
  scope: target, recent: [{ cards: sale.cards, meta: { salesProductSlot } }], pinned: []
}, target);
assert.equal((await readSlot(0)).recent[0].meta.salesProductSlot, 0);
for (const slot of [-1, 0.5, 6, "1", null]) await assert.rejects(readSlot(slot), /欄位/);
await assert.rejects(readSlot(1), /不存在的商品/);
await assert.rejects(readSlot(0, scope), /欄位/);
const inferenceScope = "where-am-i";
const inference = { version: 1, kind: "inference", completedAt, challenge: true, outcome: "exhausted", questions: 4, guesses: 3 };
const caseRound = await tabA.remember(inferenceScope, {cards: [{name:"工地",deckId:"locations"}], meta:{sessionResult:inference}});
assert.deepEqual(clean((await read(tabA.exportScope(inferenceScope), inferenceScope)).recent[0].meta.sessionResult), inference);
for (const invalid of [{guesses:2}, {challenge:false}, {outcome:"solved"}, {questions:6}, {outcome:"unknown"}, {secret:"不可匯入"}]) {
  const row = {...caseRound, meta:{sessionResult:{...inference, ...invalid}}};
  await assert.rejects(read({scope:inferenceScope,recent:[row],pinned:[]}, inferenceScope), /欄位/);
}
for (const [s, value] of [
  [scope, { ...summon, turns: 1000 }], [scope, { ...summon, proposalSlot: 8 }],
  [scope, { ...summon, version: 2 }], [scope, { ...summon, completedAt: "2026-02-30T09:00:00Z" }],
  [scope, { ...summon, other: 0 }], [scope, duel], [scope, inference], [inferenceScope, duel], [duelScope, { ...duel, verdict: 0 }],
  [duelScope, { ...duel, aspect: " " }], [duelScope, { ...duel, context: " " }],
  [duelScope, { ...duel, context: "字".repeat(41) }], [duelScope, { ...duel, context: 1 }]
]) await assert.rejects(tabA.updateSessionResult(s, roundKey, value), /欄位/);
failWrite = key;
assert.deepEqual(clean(await tabB.updateSessionResult(duelScope, duelKey, duel)), { changed: true, persisted: false });
failWrite = "";
await tabB.updateSessionResult(duelScope, duelKey, duel);
assert.deepEqual(clean(tabB.previewImport(scope, backup).plan.map((p) => p.add.length)), [0, 0]);
const old = { cards: [{ name: "殭屍", deckId: "summons" }], roundNumber: 8 };
const oldBackup = await read({ scope, pinned: [], recent: [old, old] });
assert.equal(tabA.previewImport(scope, oldBackup).plan[0].duplicates, 1);
// Discussion lock snapshots must survive backup without accepting cross-mode slots.
for (const [mode, cards, valid, invalid] of [
  ["importance-duel", [{deckId:"celebrities",name:"牛頓"},{deckId:"celebrities",name:"愛因斯坦"}], ["blue"], ["suffix"]],
  ["metaphor-compass", [{deckId:"concepts",name:"人生"},{deckId:"relations",name:"就像"},{deckId:"items",name:"桌燈"}], ["suffix"], ["blue"]]
]) {
  const row = {id:"lock-snapshot",modeId:mode,cards,meta:{discussionLocks:valid}};
  const file = {scope:mode,recent:[row],pinned:[row]};
  const parsedLocks = await read(file, mode);
  assert.deepEqual(clean(parsedLocks.recent[0].meta.discussionLocks),valid);
  const replay = window.DEBATE_HISTORY_REPLAY.create({});
  assert.deepEqual(clean(replay.discussionLocks(row)),valid);
  const legacyRow = {...row}; delete legacyRow.modeId;
  assert.deepEqual(clean(replay.discussionLocks(legacyRow, mode)),valid);
  assert.deepEqual(clean(replay.discussionLocks({...row,meta:{}})),[]);
  for (const locks of [invalid,[...valid,...valid],"blue",null,["unknown"]]) {
    await assert.rejects(read({...file,recent:[{...row,meta:{discussionLocks:locks}}]},mode),/欄位/);
  }
  await read({...file,recent:[{...row,meta:{discussionLocks:[]}}]},mode);
}
await assert.rejects(read({...legacy,recent:[{...entry("wrong-lock-mode"),meta:{discussionLocks:[]}}]}),/欄位/);
record.set(key, "damaged");
assert.throws(() => tabB.previewImport(scope, backup), /無法讀取原有/);
assert.equal(record.get(key), "damaged");
record.delete(key);
failWrite = key;
await tabB.remember(scope, entry("pending"));
assert.throws(() => tabB.previewImport(scope, backup), /尚未儲存/);
delete window.navigator.locks;
assert.throws(() => tabA.previewImport(scope, backup), /分頁鎖定/);
console.log("歷史匯入通過：新舊格式、探險／隱喻／銷售／對決／召喚／推理結算、資料驗證、預覽容量、去重、跨分頁、損壞資料與失敗回復。");
