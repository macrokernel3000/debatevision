import assert from "node:assert/strict";

export async function checkBoardClock({ cdp, evaluate, waitFor, origin }) {
  const key = "debatevision:debate-board:clock-v1";
  const url = origin + "/website/play/debate-board/";
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`, true);
  const text = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).textContent`);
  const display = side => text('[data-stopwatch-display="' + side + '"]');
  const toggle = side => click('[data-stopwatch-toggle="' + side + '"]');
  const running = side => evaluate(`document.querySelector('[data-stopwatch-side="${side}"]').classList.contains("is-running")`);
  const mode = () => evaluate('document.querySelector("[data-stopwatch-mode].is-active").dataset.stopwatchMode');
  const ready = () => evaluate('document.readyState === "complete" && Boolean(document.body.dataset.forumStage)');
  async function reload(startup = "") {
    const before = await evaluate("performance.timeOrigin");
    const injection = startup && await cdp.call("Page.addScriptToEvaluateOnNewDocument", { source: startup });
    try {
      await cdp.call("Page.reload", { ignoreCache: true });
      await waitFor(async () => await evaluate("performance.timeOrigin") !== before && await ready(), 12000);
    } finally {
      if (injection) await cdp.call("Page.removeScriptToEvaluateOnNewDocument", { identifier: injection.identifier });
    }
  }
  const clockStatus = () => text(".forum-journey > [role=status]");
  for (const width of [390, 1280]) {
    await cdp.call("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width <= 560 });
    await cdp.call("Page.navigate", { url });
    await waitFor(ready, 12000);
    await click(".debate-stopwatch-launch");
    await toggle("pro");
    await toggle("con");
    await waitFor(async () => await display("con") >= "00:00.2");
    const before = await display("pro");
    // The clock must run between checkpoints without writing storage on its animation frames.
    const checkpoint = await evaluate(`sessionStorage.getItem("${key}")`);
    await waitFor(async () => await display("pro") > before);
    assert.equal(await evaluate(`sessionStorage.getItem("${key}")`), checkpoint);
    await evaluate('window.dispatchEvent(new Event("pagehide"))');
    assert.notEqual(await evaluate(`sessionStorage.getItem("${key}")`), checkpoint);
    await reload();
    assert.equal(await mode(), "independent");
    assert.ok(await running("pro") && await running("con"));
    assert.ok(await display("pro") >= before);
    await toggle("con");
    const paused = await display("con");
    await click("[data-stopwatch-hide]");
    await reload();
    assert.equal(await display("con"), paused);
    assert.ok(!await running("con") && await running("pro"));
    assert.ok(await evaluate('document.querySelector("#debate-stopwatch").hidden'));
    await click("[data-forum-next]");
    await click('[data-forum-speaker="con"]');
    const proFinal = await display("pro");
    await reload();
    assert.equal(await evaluate("document.body.dataset.forumStage"), "debate");
    assert.equal(await mode(), "debate");
    assert.ok(!await running("pro") && await running("con"));
    assert.equal(await display("pro"), proFinal);
    const tick = await text('[data-forum-clock="con"]');
    await waitFor(async () => await text('[data-forum-clock="con"]') > tick);
    // Simulate a three-second reload. Only the side which was speaking gains that time.
    await reload(`(() => {
      const saved = JSON.parse(sessionStorage.getItem("${key}"));
      saved.con.elapsed = 2000;
      saved.savedAt = Date.now() - 3000;
      sessionStorage.setItem("${key}", JSON.stringify(saved));
    })()`);
    assert.ok(await display("con") >= "00:05.0");
    assert.equal(await display("pro"), proFinal);

    await evaluate('void (window.clockPeer = window.open(location.pathname, "_blank"))', true);
    try {
      await waitFor(() => evaluate("Boolean(window.clockPeer?.document?.body?.dataset?.forumStage)"));
      assert.equal(await evaluate('clockPeer.document.querySelector(\'[data-stopwatch-display="con"]\').textContent'), "00:00.0");
      assert.notEqual(await evaluate("clockPeer.history.state.boardClockEntry"), await evaluate("history.state.boardClockEntry"));
    } finally { await evaluate("window.clockPeer?.close()"); }
    await click('[data-stopwatch-reset="con"]');
    await reload();
    assert.equal(await display("con"), "00:00.0");
    assert.ok(!await running("con"));
    await click('[data-forum-speaker="pro"]');
    for (const skew of [-3600000, 13 * 3600000]) {
      await reload(`(() => {
        const saved = JSON.parse(sessionStorage.getItem("${key}"));
        saved.savedAt = Date.now() - (${skew});
        sessionStorage.setItem("${key}", JSON.stringify(saved));
      })()`);
      assert.ok(!await running("pro") && !await running("con"));
      assert.ok((await clockStatus()).includes("已暫停"));
      await click('[data-forum-speaker="pro"]');
    }
    await click("[data-forum-next]");
    assert.equal(await evaluate(`sessionStorage.getItem("${key}")`), null);
    await click("[data-forum-rematch]");
    await reload();
    assert.equal(await evaluate("document.body.dataset.forumStage"), "prepare");
    assert.deepEqual(await Promise.all(["pro", "con"].map(display)), ["00:00.0", "00:00.0"]);
    await click(".debate-stopwatch-launch");
    await toggle("pro");
    await reload(`sessionStorage.setItem("${key}", "{")`);
    assert.ok((await clockStatus()).includes("無法讀回"));
    assert.equal(await display("pro"), "00:00.0");
    await evaluate(`window.clockSetItem = Storage.prototype.setItem; Storage.prototype.setItem = function(k, v) {
      if (k === "${key}") throw new DOMException("測試無法寫入", "QuotaExceededError");
      return window.clockSetItem.call(this, k, v);
    }`);
    await click(".debate-stopwatch-launch");
    await toggle("pro");
    assert.ok((await clockStatus()).includes("重新整理前"));
    await waitFor(async () => await display("pro") >= "00:00.2");
    await evaluate("Storage.prototype.setItem = window.clockSetItem");
    await toggle("pro");
    assert.equal(await clockStatus(), "");
    const recovered = await display("pro");
    await reload();
    assert.equal(await display("pro"), recovered);
    assert.ok(!await running("pro"));
  }
  console.log("黑板碼錶通過：390/1280、雙錶與模式、同頁重整、背景與舞台、分頁隔離、歸零與新場、時間異常、損毀及空間不足後恢復。");
}
