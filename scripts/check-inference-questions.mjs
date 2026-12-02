import assert from "node:assert/strict";

export async function checkInferenceQuestions({ cdp, evaluate, waitFor, origin }) {
  const marks = () => evaluate('[...document.querySelectorAll(".case-clue-marks [data-answered] span")].map(mark => mark.textContent)');
  const phase = () => evaluate('document.body.dataset.inferenceStage');
  const click = async (selector) => {
    const point = await evaluate(`(() => {
      const target = document.querySelector(${JSON.stringify(selector)});
      if (!target || target.disabled || !target.checkVisibility()) return null;
      target.scrollIntoView({block:"center",behavior:"instant"});
      const box = target.getBoundingClientRect();
      const x = box.left + box.width / 2, y = box.top + box.height / 2;
      return target.contains(document.elementFromPoint(x,y)) ? {x,y} : null;
    })()`);
    assert.ok(point, `控制無法點選：${selector}`);
    for (const type of ["mousePressed", "mouseReleased"]) {
      await cdp.call("Input.dispatchMouseEvent", { type, ...point, button:"left", clickCount:1 });
    }
  };
  const candidate = (n) => `.secret-place-option:nth-child(${n})`;
  for (const width of [390, 1280]) {
    const mobile = width === 390;
    await cdp.call("Emulation.setDeviceMetricsOverride", {width, height:844, deviceScaleFactor:1, mobile});
    await cdp.call("Page.navigate", {url:`${origin}/website/`});
    const entry = mobile ? '[data-mobile-home-mode="where-am-i"]' : '#modeGrid [data-mode="where-am-i"]';
    await waitFor(() => evaluate(`document.readyState === "complete" && document.querySelector('${entry}')?.checkVisibility()`));
    await click(entry);
    if (!mobile) await click("#tabletopStart");
    await waitFor(() => evaluate('location.pathname.endsWith("/play/where-am-i/") && document.readyState === "complete" && document.querySelector(".secret-place-option") !== null'));
    await click(".play-room-start");
    await click(candidate(2));
    await click("[data-inference-next]");
    assert.equal(await phase(), "clues");
    assert.ok(await evaluate('document.querySelector("#secretAnswerIndex").type === "password" && !document.querySelector(".secret-teacher-panel").checkVisibility() && !document.querySelector(".is-correct")'));
    assert.equal(await evaluate('document.querySelectorAll(".case-clue-marks li").length'), 5);
    if (mobile) {
      assert.ok(await evaluate('document.querySelector(".secret-place-options").scrollHeight <= document.querySelector(".secret-place-options").clientHeight + 1'));
      assert.ok(await evaluate(`(() => {
        document.querySelector(".secret-place-option:nth-child(17)").scrollIntoView({block:"center",behavior:"instant"});
        const tools = document.querySelector(".secret-candidate-tools").getBoundingClientRect();
        const header = document.querySelector(".top-bar").getBoundingClientRect();
        return tools.top >= header.bottom - 1 && tools.top <= header.bottom + 4 &&
          tools.height <= 80 && !!document.elementFromPoint(tools.left + 20, tools.top + 20)?.closest(".secret-candidate-tools");
      })()`), "候選工具列未跟隨畫面，或被頁首擋住");
    }
    await click('[data-clue-reply="是"]');
    await click('[data-clue-reply="否"]');
    await click(candidate(3));
    assert.deepEqual(await marks(), ["是", "否"], "排除候選重繪後遺失回答");
    await click("[data-secret-mark-mode]");
    assert.deepEqual(await marks(), ["是", "否"], "切換猜測後遺失回答");
    await click("[data-clue-undo]");
    assert.deepEqual(await marks(), ["是"]);
    for (const reply of ["不確定","否","是","否"]) await click(`[data-clue-reply="${reply}"]`);
    assert.deepEqual(await marks(), ["是","不確定","否","是","否"]);
    assert.ok(await evaluate('document.querySelector(".case-question-status").textContent.includes("猜答案") && [...document.querySelectorAll("[data-clue-reply]")].every(button => button.disabled)'));
    assert.equal(await phase(), "clues", "提問用完後自動揭曉");
    await click("[data-clue-undo]");
    await click('[data-clue-reply="是"]');
    await click(candidate(1));
    assert.equal(await phase(), "clues", "猜錯後不應自動結案");
    for (const n of [3,4,5]) await click(candidate(n));
    assert.equal(await phase(), "clues", "練習模式不限制猜測額度");
    assert.equal((await marks()).length, 5);
    await click(candidate(2));
    await waitFor(async () => await phase() === "result");
    await waitFor(() => evaluate('Boolean(document.querySelector("[data-history-index]"))'));
    await click("[data-inference-next]");
    await click(candidate(2));
    await click("[data-inference-next]");
    assert.deepEqual(await marks(), [], "相同答案的新案沿用上案回答");
    await click('[data-clue-reply="否"]');
    await click('[data-inference-stage="keeper"]');
    await click(candidate(4));
    await click("[data-inference-next]");
    assert.deepEqual(await marks(), [], "更換封存答案後沿用舊回答");
    if (mobile) await click('[data-mobile-nav="history"]');
    await click("[data-history-index]");
    await waitFor(async () => await phase() === "result");
    assert.ok(await evaluate('document.querySelector(".secret-place-option:nth-child(2)").classList.contains("is-correct") && document.querySelector(".case-questions").hidden'));
    await checkChallenge({ click, evaluate, waitFor, mobile });
    console.log(`推理解密 ${width}px：五次提問、練習不限猜、三猜挑戰、未破案與破案、指定場次回放、儲存失敗通過。`);
  }
  return [];
}

async function checkChallenge({click, evaluate, waitFor, mobile}) {
  const savedKey = () => evaluate('document.querySelector(".inference-journey").dataset.caseRound');
  const value = (key) => evaluate(`window.DebateVisionMobileApi.getSessionResult(${JSON.stringify(key)})`);
  const remaining = (n) => evaluate(`document.querySelector(".secret-candidate-hint").textContent.includes("剩 ${n} 次猜測")`);
  async function result() {
    await waitFor(async () => await savedKey());
    const id = await savedKey();
    return {id, ...await value(id)};
  }
  const card = n => `.secret-place-option:nth-child(${n})`;
  async function begin() {
    await click("[data-inference-next]");
    assert.ok(await evaluate('document.querySelector(\'.case-rules [value="practice"]\').checked'));
    await click('.case-rules [value="challenge"]');
    await click(card(8));
    await click("[data-inference-next]");
    assert.ok(await remaining(3));
    assert.ok(await evaluate('document.querySelector(".case-rules").disabled && !document.querySelector(".secret-teacher-panel").checkVisibility()'));
  }
  async function replay(id) {
    if (mobile) await click('[data-mobile-nav="history"]');
    await click(`[data-history-index][data-history-key="${id}"]`);
    assert.equal(await savedKey(),id);
  }
  const practice = await result();
  assert.equal(practice.challenge,false);
  assert.equal(practice.outcome,"solved");
  assert.equal(practice.guesses,0);
  await begin();
  await click('[data-clue-reply="否"]');
  await click(card(2));
  assert.ok(await remaining(3), "排除候選不扣次數");
  await click("[data-secret-mark-mode]");
  await click(card(1));
  assert.ok(await remaining(2));
  await click("[data-clue-undo]");
  assert.ok(await remaining(2), "撤回回答不可補回猜測");
  await click(card(3));
  assert.ok(await remaining(1));
  await click(card(4));
  const loss = await result();
  assert.deepEqual([loss.challenge,loss.outcome,loss.questions,loss.guesses],[true,"exhausted",0,3]);
  assert.ok(await evaluate('document.querySelector(".inference-state").textContent.includes("未破案") && document.querySelector(".is-revealed .is-correct") !== null'));
  await begin();
  await click("[data-secret-mark-mode]");
  await click(card(1));
  await click(card(8));
  const win = await result();
  assert.deepEqual([win.challenge,win.outcome,win.guesses],[true,"solved",1]);
  assert.notEqual(win.id,loss.id);
  await replay(loss.id);
  assert.ok(await evaluate('document.querySelector(".inference-state").textContent.includes("未破案")'));
  assert.ok(await evaluate(`document.querySelector('[data-history-key="${loss.id}"] .history-outcome').textContent.includes("三猜未破案")`));
  await replay(win.id);
  assert.ok(await evaluate('document.querySelector(".inference-state").textContent.includes("成功破案")'));
  const legacyId = await evaluate(`(() => {
    const key = "debatevision-draw-history", history = JSON.parse(localStorage.getItem(key));
    const legacy = {...history["where-am-i"].find(row => encodeURIComponent(row.id) === ${JSON.stringify(win.id)}),
      id: "legacy-" + crypto.randomUUID(), meta: {}};
    history["where-am-i"].unshift(legacy);
    localStorage.setItem(key, JSON.stringify(history));
    dispatchEvent(new StorageEvent("storage", {key}));
    return legacy.id;
  })()`);
  await replay(legacyId);
  assert.equal(await evaluate('document.querySelector(".inference-state").textContent'), "答案揭曉");
  await begin();
  await evaluate('new Promise(ready => { navigator.locks.request("debatevision-draw-history", () => new Promise(release => { window.releaseInferenceWrite = release; ready(true) })); })');
  try {
    await click('[data-inference-stage="result"]');
    await click("[data-inference-next]");
    assert.equal(await evaluate('document.body.dataset.inferenceStage'), "keeper");
    await evaluate('window.releaseInferenceWrite()');
    await waitFor(() => evaluate('JSON.parse(localStorage.getItem("debatevision-draw-history"))["where-am-i"][0].meta?.sessionResult?.outcome === "revealed"'));
    assert.equal(await savedKey(), undefined, "前一案延遲寫入覆蓋了新案");
  } finally { await evaluate('window.releaseInferenceWrite(); delete window.releaseInferenceWrite'); }
  await replay(win.id);
  await begin();
  await evaluate('window.inferenceTestWrite = Storage.prototype.setItem; Storage.prototype.setItem = function(k,v) { if(k==="debatevision-draw-history") throw new DOMException("測試","QuotaExceededError"); return window.inferenceTestWrite.call(this,k,v); }');
  try {
    await click('[data-inference-stage="result"]');
    const manual = await result();
    assert.deepEqual([manual.outcome,manual.guesses],["revealed",0]);
    assert.ok(await evaluate('document.querySelector("[data-case-save]").checkVisibility() && document.querySelector(".inference-state").textContent.includes("主持人揭曉")'));
    assert.ok(await evaluate(`!JSON.parse(localStorage.getItem("debatevision-draw-history"))["where-am-i"].some(row => encodeURIComponent(row.id) === ${JSON.stringify(manual.id)})`));
  } finally {
    await evaluate('Storage.prototype.setItem = window.inferenceTestWrite; delete window.inferenceTestWrite');
  }
}
