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
  const pressEnter = async selector => {
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`);
    for (const type of ["keyDown", "keyUp"]) {
      await cdp.call("Input.dispatchKeyEvent", { type, key:"Enter", code:"Enter", windowsVirtualKeyCode:13,
        text:type === "keyDown" ? "\r" : "" });
    }
  };
  const assertResultFocus = async () => {
    const focused = await evaluate(`(() => {
      const heading = document.querySelector(".is-revealed .secret-banner h2");
      if (document.activeElement !== heading) return document.activeElement.tagName;
      const rect = heading.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return hit === heading || [rect.x, rect.y, rect.height, window.scrollY, hit?.tagName, hit?.className];
    })()`);
    assert.equal(focused, true, "主動揭曉後，焦點應落在畫面可見的答案標題");
  };
  const reload = async () => {
    await evaluate("window.inferenceBeforeReload = true");
    await cdp.call("Page.reload");
    await waitFor(() => evaluate('!window.inferenceBeforeReload && document.readyState === "complete" && !!document.querySelector(".inference-journey")'));
  };
  const draftKey = "debatevision:where-am-i:unfinished-v1";
  const draft = () => evaluate(`JSON.parse(sessionStorage.getItem(${JSON.stringify(draftKey)}))`);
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
    const historyBefore = await evaluate('localStorage.getItem("debatevision-draw-history")');
    await click(candidate(2));
    assert.equal(await evaluate('document.querySelectorAll(".is-host-choice").length'), 1, "主持人所選卡應有即時視覺回饋");
    assert.equal(await evaluate('document.querySelector(".is-host-choice").getAttribute("aria-pressed")'), "true");
    await click("[data-inference-next]");
    assert.equal(await phase(), "clues");
    assert.equal(await evaluate('document.querySelectorAll(".is-host-choice").length'), 0, "封存後不得留下秘密答案的視覺標記");
    await click('[data-inference-stage="keeper"]');
    assert.ok(await evaluate('document.querySelector(".case-host-confirm").open'));
    assert.equal(await phase(), "clues", "未確認前不得返回主持人畫面");
    await click("[data-host-cancel]");
    assert.equal(await phase(), "clues");
    await click('[data-inference-stage="keeper"]');
    await click("[data-host-open]");
    assert.equal(await evaluate('document.querySelectorAll(".is-host-choice").length'), 0, "已封存案件返回主持人時不得自動標記答案");
    await click("[data-inference-next]");
    assert.equal(await phase(), "clues");
    assert.equal(await evaluate('document.querySelectorAll(".secret-place-option[aria-pressed=true]").length'), 0, "回封存頁再調查，不得透過無障礙屬性洩漏秘密答案");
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
    await pressEnter(candidate(1));
    assert.ok(await evaluate('document.activeElement.matches(".secret-place-option.is-wrong:nth-child(1)")'));
    assert.equal(await phase(), "clues", "猜錯後不應自動結案");
    for (const n of [3,4,5]) await click(candidate(n));
    assert.equal(await phase(), "clues", "練習模式不限制猜測額度");
    assert.equal((await marks()).length, 5);
    const practiceDraft = await draft();
    await reload();
    assert.equal(await phase(), "clues");
    assert.deepEqual(await draft(), practiceDraft);
    assert.deepEqual(await marks(), ["是","不確定","否","是","是"]);
    assert.ok(await evaluate('document.querySelector("#secretAnswerIndex").type === "password" && !document.querySelector(".secret-teacher-panel").checkVisibility() && !document.querySelector(".is-correct")'));
    assert.equal(await evaluate('localStorage.getItem("debatevision-draw-history")'), historyBefore, "未揭曉就寫入歷史");
    if (mobile) {
      await evaluate("window.secondInferenceTab = window.open(location.href); Boolean(window.secondInferenceTab)", true);
      try {
        await waitFor(() => evaluate('window.secondInferenceTab?.document.querySelector(".inference-journey") !== null && window.secondInferenceTab?.document.readyState === "complete"'));
        assert.deepEqual(await evaluate(`[window.secondInferenceTab.document.body.dataset.inferenceStage,
          window.secondInferenceTab.document.querySelector("#secretAnswerIndex").value,
          window.secondInferenceTab.sessionStorage.getItem(${JSON.stringify(draftKey)})]`), ["keeper","",null]);
        assert.deepEqual(await draft(), practiceDraft);
        assert.equal(await evaluate('window.secondInferenceTab.document.activeElement.closest(".secret-board") !== null'), false);
      } finally { await evaluate("window.secondInferenceTab?.close(); delete window.secondInferenceTab"); }
      await cdp.call("Page.bringToFront");
    }
    await pressEnter(candidate(2));
    assert.equal(await phase(), "result");
    await assertResultFocus();
    for (const type of ["keyDown","keyUp"]) {
      await cdp.call("Input.dispatchKeyEvent", { type, key:"Tab", code:"Tab", windowsVirtualKeyCode:9 });
    }
    assert.ok(await evaluate('document.activeElement.matches("[data-restart-secret]")'), "從答案標題按 Tab 應到再開案按鈕");
    await waitFor(() => evaluate('Boolean(document.querySelector("[data-history-index]"))'));
    await click("[data-restart-secret]");
    await click(candidate(2));
    await click("[data-inference-next]");
    assert.deepEqual(await marks(), [], "相同答案的新案沿用上案回答");
    assert.notEqual((await draft()).id, practiceDraft.id);
    await click('[data-clue-reply="否"]');
    await click('[data-inference-stage="keeper"]');
    await click("[data-host-open]");
    await reload();
    assert.equal(await phase(), "keeper");
    assert.ok(await evaluate('document.querySelector(".case-rules").disabled && document.querySelector("#secretAnswerIndex").type === "password"'));
    await click(candidate(4));
    await click("[data-inference-next]");
    assert.deepEqual(await marks(), [], "更換封存答案後沿用舊回答");
    await click(candidate(3));
    if (mobile) await click('[data-mobile-nav="history"]');
    await click("[data-history-index]");
    await waitFor(async () => await phase() === "result");
    assert.ok(await evaluate('document.querySelector(".secret-place-option:nth-child(2)").classList.contains("is-correct") && document.querySelector(".case-questions").hidden'));
    assert.equal(await draft(), null, "歷史回放沒有關閉未完成案件");
    assert.equal(await evaluate('document.querySelector(".secret-place-option.is-wrong") !== null'), false, "歷史回放混入未結案件的排除標記");
    await checkChallenge({ click, evaluate, waitFor, mobile, reload, draft, pressEnter, assertResultFocus });
    await checkDraftFailures({ click, evaluate, reload, draft, draftKey });
    if (!mobile) {
      // New standalone script paired with a previously cached app.js.
      const { identifier } = await cdp.call("Page.addScriptToEvaluateOnNewDocument", {source:`
        Object.defineProperty(window, "DebateVisionMobileApi", { configurable:true, set(api) {
          delete api.secretDraft;
          Object.defineProperty(window, "DebateVisionMobileApi", { configurable:true, writable:true, value:api });
        } });`});
      try {
        await reload();
        await click(candidate(2));
        await click("[data-inference-next]");
        assert.ok(await evaluate('document.querySelector("[data-case-save]").textContent.includes("無法暫存")'));
        await click("[data-secret-mark-mode]");
        await click(candidate(2));
        assert.equal(await phase(), "result");
      } finally { await cdp.call("Page.removeScriptToEvaluateOnNewDocument", {identifier}); }
    }
    console.log(`推理解密 ${width}px：兩種規則、階段重整、揭曉鍵盤焦點、答案保密、同答案新案、指定場次回放、牌池變更與暫存故障通過。`);
  }
  return [];
}

async function checkChallenge({click, evaluate, waitFor, mobile, reload, draft, pressEnter, assertResultFocus}) {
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
    await click("[data-restart-secret]");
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
    assert.equal(await evaluate('document.activeElement.closest(".is-revealed .secret-banner") !== null'), false);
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
  const checkpoint = await draft();
  assert.deepEqual([checkpoint.board.excluded,checkpoint.board.wrong,checkpoint.mistakes], [[1,2],[1],1]);
  await reload();
  assert.deepEqual(await draft(), checkpoint);
  assert.ok(await remaining(2));
  assert.ok(await evaluate('document.querySelector(".secret-place-option:nth-child(1).is-wrong span") && document.querySelector(".secret-place-option:nth-child(2).is-wrong").textContent.includes("已排除")'));
  await click("[data-clue-undo]");
  assert.ok(await remaining(2), "撤回回答不可補回猜測");
  await click(card(3));
  assert.ok(await remaining(1));
  await pressEnter(card(4));
  await waitFor(() => evaluate('document.body.dataset.inferenceStage === "result"'));
  const loss = await result();
  await assertResultFocus();
  assert.deepEqual([loss.challenge,loss.outcome,loss.questions,loss.guesses],[true,"exhausted",0,3]);
  assert.ok(await evaluate('document.querySelector(".is-revealed .secret-place-option:nth-child(4).is-wrong").textContent.includes("不是這個")'), "第三次錯誤猜測也必須留在揭曉畫面");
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
    await click("[data-restart-secret]");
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
    await assertResultFocus();
    assert.deepEqual([manual.outcome,manual.guesses],["revealed",0]);
    assert.ok(await evaluate('document.querySelector("[data-case-save]").checkVisibility() && document.querySelector(".inference-state").textContent.includes("主持人揭曉")'));
    assert.ok(await evaluate(`!JSON.parse(localStorage.getItem("debatevision-draw-history"))["where-am-i"].some(row => encodeURIComponent(row.id) === ${JSON.stringify(manual.id)})`));
  } finally {
    await evaluate('Storage.prototype.setItem = window.inferenceTestWrite; delete window.inferenceTestWrite');
  }
}

async function checkDraftFailures({ click, evaluate, reload, draft, draftKey }) {
  const card = ".secret-place-option:nth-child(7)";
  const key = JSON.stringify(draftKey);
  const refused = async () => {
    assert.equal(await evaluate("document.body.dataset.inferenceStage"), "keeper");
    assert.ok(await evaluate('!document.querySelector("#secretAnswerIndex").value && document.querySelector("[data-case-save]").checkVisibility() && document.querySelector("[data-case-save]").textContent.includes("重新選牌")'));
    assert.equal(await draft(), null);
  };
  await click("[data-restart-secret]");
  await click('.case-rules [value="challenge"]');
  await reload();
  assert.ok(await evaluate('document.querySelector(\'.case-rules [value="challenge"]\').checked && !document.querySelector("#secretAnswerIndex").value'));
  for (const mutation of ["value.version = 0", "value.replies = [42]", "value.id += 'old'", "value.board.answer = 999999"]) {
    await click(card);
    await click("[data-inference-next]");
    await evaluate(`{ const value = JSON.parse(sessionStorage.getItem(${key})); ${mutation}; sessionStorage.setItem(${key}, JSON.stringify(value)) }`);
    await reload();
    await refused();
  }
  await click(card);
  await evaluate(`sessionStorage.setItem(${key}, "{")`);
  await reload();
  await refused();
  // A host with a reduced pool must not resume against the default pool on reload.
  await evaluate(`{ const api = window.DebateVisionMobileApi, keys = api.selectedKeysForDeck(api.activeLibrary);
    keys.delete([...keys].at(-1)); }`);
  await click(card);
  await click("[data-inference-next]");
  await reload();
  await refused();
  await click(card);
  await click("[data-inference-next]");
  // Disallow both updating and removing this specific draft. The history-entry
  // token must retire the old copy even when the browser leaves its bytes behind.
  await evaluate(`for (const name of ["setItem","removeItem"]) {
    const original = Storage.prototype[name];
    Storage.prototype[name] = function(k,...rest) {
      if (this === sessionStorage && k === ${key}) throw new DOMException("測試","QuotaExceededError");
      return original.call(this,k,...rest);
    };
  }`);
  await click('[data-clue-reply="否"]');
  assert.ok(await evaluate('document.querySelector("[data-case-save]").textContent.includes("無法暫存") && document.querySelectorAll(".case-clue-marks [data-answered]").length === 1'));
  await reload();
  await refused();
}
