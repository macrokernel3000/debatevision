import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const values = new Map();
let failing = "";
let failingRemove = "";
let lockQueue = Promise.resolve();
const prefix = "debatevision:debate-board:match:";
const storage = {
  get length() { return values.size; },
  key: index => [...values.keys()][index],
  getItem: key => values.get(key) ?? null,
  setItem(key, value) { if (key === failing) throw new Error("QuotaExceededError"); values.set(key, value); },
  removeItem(key) { if (key === failingRemove) throw new Error("Removal unavailable"); values.delete(key); }
};
const window = { localStorage: storage, navigator: { locks: { request(_key, task) {
  const next = lockQueue.then(task); lockQueue = next.catch(() => {}); return next;
} } } };
vm.runInNewContext(readFileSync(new URL("../website/js/services/board-archive.js", import.meta.url), "utf8"), { window });
const service = window.DEBATE_BOARD_ARCHIVE.create();
const record = (id, at = 1000) => ({ version: 1, id, at, topic: "<b>應設飲水站</b>", pro: { team: "正方", seats: ["一辯"], clock: "01:02.3" }, con: { team: "", seats: ["反方一辯"], clock: "00:09.1" } });
const backup = matches => JSON.stringify({ schemaVersion: 1, kind: "debate-board-matches", matches });
const original = record("original");
storage.setItem(prefix + original.id, JSON.stringify(original));
storage.setItem("unrelated", "keep");
assert.equal(JSON.parse(service.exportText()).matches[0].topic, original.topic);
let preview = service.preview(backup([original, record("new")]));
assert.equal(preview.duplicates, 1);
assert.equal(preview.added.length, 1);
assert.equal(values.size, 2, "preview cannot write");
assert.equal(await service.merge(preview), 1);
assert.equal(storage.getItem("unrelated"), "keep");
for (const invalid of ["{", backup([record("../../bad")]), backup([{ ...record("bad"), surprise: true }]), backup([record("same"), record("same")]), backup([{ ...record("bad"), pro: { ...original.pro, clock: "invalid" } }]), backup([record("bad", -1)]), backup([{ ...record("bad"), topic: "x".repeat(201) }])]) {
  assert.throws(() => service.preview(invalid));
}
assert.throws(() => service.preview(JSON.stringify({ schemaVersion: 2, kind: "debate-board-matches", matches: [] })));
assert.throws(() => service.preview("x".repeat(262145)));
preview = service.preview(backup([record("stale")]));
storage.setItem(prefix + "peer", JSON.stringify(record("peer")));
await assert.rejects(service.merge(preview), /其他分頁/);
assert.equal(storage.getItem(prefix + "stale"), null);
preview = service.preview(backup([record("first"), record("second")]));
failing = prefix + "second";
await assert.rejects(service.merge(preview), /Quota/);
assert.equal(storage.getItem(prefix + "first"), null, "partial writes must roll back");
assert.equal(JSON.parse(storage.getItem(prefix + "original")).topic, original.topic);
failing = "";
assert.equal(await service.merge(service.preview(backup([record("second")]))), 1);
for (let i = 0; i < 16; i++) storage.setItem(prefix + "fill-" + i, JSON.stringify(record("fill-" + i)));
preview = service.preview(backup([record("overflow")]));
assert.equal(preview.added.length, 0);
assert.equal(preview.full, 1);
assert.equal(JSON.parse(service.exportText()).matches.length, 20);
values.clear();
for (let i = 0; i < 20; i++) storage.setItem(prefix + "future-" + i, JSON.stringify(record("future-" + i, Date.now() + 86400000)));
await service.save(record("just-finished", Date.now()));
assert.equal(JSON.parse(service.exportText()).matches.length, 20);
assert.ok(JSON.parse(service.exportText()).matches.some(item => item.id === "just-finished"));
values.clear();
for (let i = 0; i < 19; i++) storage.setItem(prefix + "old-" + i, JSON.stringify(record("old-" + i)));
preview = service.preview(backup([record("concurrent-import", Date.now())]));
await Promise.all([service.merge(preview), service.save(record("concurrent-match", Date.now()))]);
assert.equal(values.size, 20, "native completion and import must share the capacity lock");
values.clear();
preview = service.preview(backup([record("left"), record("removed"), record("fails")]));
failing = prefix + "fails"; failingRemove = prefix + "left";
await assert.rejects(service.merge(preview), /仍有 1 場/);
assert.notEqual(storage.getItem(prefix + "left"), null);
assert.equal(storage.getItem(prefix + "removed"), null, "one failed rollback must not stop the rest");
failing = failingRemove = "";
assert.equal(await service.merge(service.preview(backup([record("left"), record("removed"), record("fails")]))), 2);
preview = service.preview(backup([record("unsupported")]));
const supportedNavigator = window.navigator;
window.navigator = {};
await assert.rejects(service.merge(preview), /無法安全合併/);
assert.equal(storage.getItem(prefix + "unsupported"), null);
window.navigator = supportedNavigator;
console.log("黑板備份通過：格式、容量、預覽不寫入、去重、不覆蓋、跨頁變更、部分失敗回復與重試。");
