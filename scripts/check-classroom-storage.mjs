import assert from "node:assert/strict";

export async function checkClassroomStorage({ cdp, evaluate, waitFor, origin }) {
  const go = async (mode) => {
    await cdp.call("Page.navigate", { url: origin + "/website/play/" + mode + "/" });
    await waitFor(() => evaluate('document.readyState === "complete" && document.body.dataset.playMode === ' + JSON.stringify(mode)));
  };
  const click = (selector, doc = "document") => evaluate(`${doc}.querySelector(${JSON.stringify(selector)}).click()`, true);
  const value = (selector, content, event = "input", doc = "document") => evaluate(`(() => {
    const field = ${doc}.querySelector(${JSON.stringify(selector)});
    field.value = ${JSON.stringify(content)};
    field.dispatchEvent(new Event(${JSON.stringify(event)}, { bubbles: true }));
  })()`);
  const read = (selector, property = "textContent", doc = "document") => evaluate(`${doc}.querySelector(${JSON.stringify(selector)})[${JSON.stringify(property)}]`);
  const quota = async (prefix) => evaluate(`window.originalStorageWrite = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, v) {
      if (key.startsWith(${JSON.stringify(prefix)})) throw new DOMException("測試儲存空間", "QuotaExceededError");
      return window.originalStorageWrite.call(this, key, v);
    }`);
  const restore = () => evaluate("Storage.prototype.setItem = window.originalStorageWrite");
  const topicField = '[data-debate-field="topic"]', teamField = '[data-debate-field="proTeam"]';
  const peer = "window.classroomPeer.document";
  const archive = "[data-forum-archive] select";
  const next = "[data-forum-next]";
  const rows = () => evaluate('JSON.parse(localStorage.getItem("debatevision-draw-history") || "{}")["card-dictionary"] || []');
  try {
    await go("debate-board");
    await evaluate('localStorage.setItem("debatevision:debate-board", JSON.stringify({ topic: "舊辯題", speakerCount: 2, pro1: "舊名字" }))');
    for (const width of [390, 1280]) {
      await cdp.call("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width <= 560 });
      await go("debate-board");
      if (width === 390) {
        assert.equal(await read(topicField, "value"), "舊辯題");
        assert.equal(await read('[data-side-count="pro"]', "value"), "2");
      }
      const topic = "第" + width + "組 <em>辯題</em>" + "很長".repeat(20);
      await evaluate('void(window.classroomPeer = window.open(location.pathname, "_blank"))', true);
      await waitFor(() => evaluate("Boolean(window.classroomPeer?.DEBATE_BOARD)"));
      await Promise.all([value(topicField, topic), value(teamField, "合併小隊" + width, "input", peer)]);
      await waitFor(async () => await read(topicField, "value", peer) === topic && await read(teamField, "value") === "合併小隊" + width);
      await evaluate("window.classroomPeer.close()");
      await go("debate-board");
      assert.equal(await read(topicField, "value"), topic);
      assert.equal(await read(teamField, "value"), "合併小隊" + width);
      if (width === 1280) await click("[data-hide-names]");
      await click(next);
      await click('[data-forum-speaker="pro"]');
      await waitFor(async () => await read('[data-forum-clock="pro"]') > "00:00.1");
      await click('[data-forum-speaker="con"]');
      await waitFor(async () => await read('[data-forum-clock="con"]') > "00:00.1");
      await quota("debatevision:debate-board:match:");
      await click(next);
      await waitFor(async () => (await read("[data-forum-saved]")).includes("暫留"));
      assert.ok((await read("[data-forum-saved]")).includes("暫留"));
      const times = await Promise.all(["pro", "con"].map(side => read('[data-forum-time="' + side + '"]')));
      assert.ok(times.every(t => t > "00:00.1"));
      await restore();
      await click("[data-forum-save-again]");
      await waitFor(async () => await read("[data-forum-saved]") === "已儲存本場。");
      assert.equal(await read("[data-forum-saved]"), "已儲存本場。");
      const count = await evaluate("document.querySelector('[data-forum-archive] select').options.length");
      const savedKey = await evaluate("document.querySelector('[data-forum-archive] select').options[1].value");
      const stored = await evaluate("JSON.parse(localStorage.getItem(" + JSON.stringify(savedKey) + "))");
      if (width === 1280) {
        assert.equal(stored.pro.team, "");
        assert.ok(!JSON.stringify(stored).includes("舊名字"));
      } else assert.deepEqual(stored.pro.seats, ["舊名字", "正方二辯"]);
      await click("[data-forum-rematch]");
      assert.equal(await read('[data-forum-clock="pro"]'), "00:00.0");
      await value(topicField, "下一場草稿");
      await go("debate-board");
      await value(archive, savedKey, "change");
      assert.equal(await read("[data-forum-topic]"), topic);
      assert.equal(await read("[data-forum-topic]", "childElementCount"), 0);
      assert.deepEqual(await Promise.all(["pro", "con"].map(side => read('[data-forum-time="' + side + '"]'))), times);
      assert.equal(await evaluate("document.querySelector('[data-forum-archive] select').options.length"), count);
      assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"));
      await click("[data-forum-rematch]");
      assert.equal(await read(topicField, "value"), "下一場草稿");
    }
    await go("card-dictionary");
    await click('[data-dictionary-deck="items"]');
    await click("[data-dictionary-card-key]");
    await click("[data-dictionary-journey-next]");
    await waitFor(async () => await read(".dictionary-result-head strong") === "已儲存本場");
    await click('[data-history-pin-index="0"]');
    await waitFor(() => evaluate('Boolean(document.querySelector("[data-pinned-history-index]"))'));
    await go("card-dictionary");
    await click("[data-pinned-history-index]");
    assert.equal(await read(".dictionary-result-head strong"), "已儲存本場");
    const firstCount = (await rows()).length;
    await click("[data-dictionary-journey-next]");
    await click("[data-dictionary-card-key]:not(:checked)");
    await quota("debatevision-");
    await click("[data-dictionary-journey-next]");
    await waitFor(async () => (await read(".dictionary-result-head strong")).includes("暫留本頁"));
    assert.equal((await rows()).length, firstCount);
    await click("[data-dictionary-library]");
    await value("[data-dictionary-preset-name]", "測試課");
    await click("[data-dictionary-preset-save]");
    assert.ok((await read("[data-dictionary-preset-status]")).includes("無法更新收藏"));
    await restore();
    await click("[data-dictionary-preset-save]");
    assert.equal(await read("[data-dictionary-preset-status]"), "已儲存收藏組合。");
    await click('button[data-dictionary-stage="cards"]');
    await click("[data-dictionary-journey-next]");
    await waitFor(async () => await read(".dictionary-result-head strong") === "已儲存本場");
    assert.equal((await rows()).length, firstCount + 2);
    await click("button[data-dictionary-library]");
    await click("[data-dictionary-journey-next]");
    assert.equal(await evaluate("document.body.dataset.dictionaryStage"), "cards");
    await click("[data-dictionary-journey-next]");
    await waitFor(async () => await read(".dictionary-result-head strong") === "已儲存本場");
    assert.equal(await evaluate("document.body.dataset.dictionaryStage"), "table");
    console.log("黑板與字典通過：舊版設定、雙分頁保留不同欄位、收尾兩方時間、席位隱私、失敗重試、歷史回放與收藏儲存回饋。");
    return [];
  } finally {
    await evaluate("window.classroomPeer?.close(); if (window.originalStorageWrite) Storage.prototype.setItem = window.originalStorageWrite");
  }
}
