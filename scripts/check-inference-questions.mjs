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
      return heading.contains(hit) || [rect.x, rect.y, rect.height, window.scrollY, hit?.tagName, hit?.className];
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
  const masked = () => evaluate(`(() => {
    const cards = [...document.querySelectorAll(".secret-place-option")];
    return cards.length > 1 && !document.querySelector(".is-host-choice, .is-correct, .secret-place-option[aria-pressed], .secret-place-option[aria-selected]") &&
      !document.activeElement.closest(".secret-place-option") && new Set(cards.map(card=>{
        const style = getComputedStyle(card);
        return [style.outline,style.boxShadow,style.transform,style.backgroundColor,style.opacity,style.filter].join("|");
      })).size === 1;
  })()`);
  for (const width of [390, 768, 1280]) {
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
    assert.ok(await evaluate('!document.querySelector(".case-rules, [name=case-rule]")'));
    await evaluate('const number = document.querySelector("#secretAnswerIndex"); number.value = "12"; number.dispatchEvent(new Event("input",{bubbles:true}));');
    assert.ok(await masked(), "輸入編號洩漏候選答案");
    await click(candidate(2));
    assert.ok(await masked(), "首選時洩漏候選答案");
    await click("#secretShowAnswerNumber");
    assert.equal(await evaluate('document.querySelector("#secretAnswerIndex").type'),"text");
    await click("[data-inference-next]");
    assert.equal(await phase(), "clues");
    assert.ok(await evaluate('document.querySelector("#cardGrid").dataset.caseMode === "guess" && document.querySelector("#secretAnswerIndex").type === "password"'));
    await click("[data-secret-mark-mode]");
    await click('[data-inference-stage="keeper"]');
    assert.ok(await evaluate('document.querySelector(".case-host-confirm").open'));
    assert.equal(await phase(), "clues", "未確認前不得返回主持人畫面");
    await click("[data-host-cancel]");
    assert.equal(await phase(), "clues");
    await click('[data-inference-stage="keeper"]');
    await click("[data-host-open]");
    assert.ok(await masked(), "返回主持人時洩漏秘密答案");
    await click("[data-inference-next]");
    assert.equal(await phase(), "clues");
    assert.ok(await evaluate('document.querySelector("#cardGrid").dataset.caseMode === "guess" && !document.querySelector(".secret-place-option[aria-pressed]")'), "重新封存後應直接猜測");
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
    await click(".case-questions summary");
    await click('[data-clue-reply="是"]');
    await click('[data-clue-reply="否"]');
    await click("[data-secret-mark-mode]");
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
    assert.equal(await phase(), "clues", "第四次猜錯也不可強制結案");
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
    await evaluate("window.guessedBoard = document.querySelector('.secret-board')");
    await pressEnter(candidate(2));
    assert.equal(await phase(), "clues");
    assert.ok(await evaluate('window.guessedBoard === document.querySelector(".secret-board.is-solved") && document.querySelector(".case-solved-dialog").open && document.activeElement.matches("[data-solved-close]")'));
    assert.equal(await draft(), null);
    await waitFor(() => evaluate('Boolean(document.querySelector(".inference-journey").dataset.caseRound)'));
    const recorded = await evaluate('localStorage.getItem("debatevision-draw-history")');
    await click("[data-solved-close]");
    assert.equal((await marks()).length, 5);
    assert.ok(await evaluate('document.querySelector(".secret-place-option.is-wrong") && !document.querySelector(".is-revealed")'));
    await click(candidate(2));
    await waitFor(() => evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))'));
    assert.ok(await evaluate('!document.querySelector(".case-solved-dialog").open'));
    assert.equal(await evaluate('localStorage.getItem("debatevision-draw-history")'),recorded);
    await click("[data-restart-secret]");
    await click(candidate(2));
    await click("[data-inference-next]");
    assert.deepEqual(await marks(), [], "相同答案的新案沿用上案回答");
    assert.notEqual((await draft()).id, practiceDraft.id);
    await click(".case-questions summary");
    await click('[data-clue-reply="否"]');
    await click('[data-inference-stage="keeper"]');
    await click("[data-host-open]");
    await reload();
    assert.equal(await phase(), "keeper");
    assert.ok(await masked());
    assert.ok(await evaluate('document.querySelector("#secretAnswerIndex").type === "password"'));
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
    await checkCompletions({ click, evaluate, waitFor, mobile, reload, draft, draftKey, pressEnter, assertResultFocus });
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
        await click(candidate(2));
        assert.ok(await evaluate('document.querySelector(".case-solved-dialog").open'));
        await click("[data-solved-close]");
      } finally { await cdp.call("Page.removeScriptToEvaluateOnNewDocument", {identifier}); }
    }
    console.log(`推理解密 ${width}px：直接猜測、答案保密、原地破案、舊版續玩與回放、鍵盤焦點、同答案新案、牌池變更與儲存故障通過。`);
  }
  return [];
}

async function checkCompletions({click, evaluate, waitFor, mobile, reload, draft, draftKey, pressEnter, assertResultFocus}) {
  const savedKey = () => evaluate('document.querySelector(".inference-journey").dataset.caseRound');
  const value = (key) => evaluate(`window.DebateVisionMobileApi.getSessionResult(${JSON.stringify(key)})`);
  async function result() {
    await waitFor(async () => await savedKey());
    const id = await savedKey();
    return {id, ...await value(id)};
  }
  const card = n => `.secret-place-option:nth-child(${n})`;
  async function begin() {
    await click("[data-restart-secret]");
    await click(card(8));
    await click("[data-inference-next]");
    assert.equal(await evaluate('document.querySelector("#cardGrid").dataset.caseMode'),"guess");
  }
  async function replay(id) {
    if (mobile) await click('[data-mobile-nav="history"]');
    await click(`[data-history-index][data-history-key="${id}"]`);
    assert.equal(await savedKey(),id);
    assert.ok(await evaluate('!document.querySelector(".case-solved-dialog").open && document.querySelector(".is-revealed .is-correct")'));
    assert.equal(await evaluate('document.activeElement.closest(".is-revealed .secret-banner") !== null'), false);
  }
  const initial = await result();
  assert.deepEqual([initial.challenge,initial.outcome,initial.questions,initial.guesses],[false,"solved",5,0]);
  await begin();
  await click(".case-questions summary");
  await click('[data-clue-reply="否"]');
  await click("[data-secret-mark-mode]");
  await click(card(2));
  await click("[data-secret-mark-mode]");
  await click(card(1));
  const checkpoint = await draft();
  assert.deepEqual([checkpoint.board.excluded,checkpoint.board.wrong], [[1,2],[1]]);
  const legacy = { ...checkpoint, challenge:true, mistakes:1 };
  await evaluate(`sessionStorage.setItem(${JSON.stringify(draftKey)},${JSON.stringify(JSON.stringify(legacy))})`);
  await reload();
  assert.deepEqual(await draft(), checkpoint, "舊版進度應沿用原有線索並解除次數限制");
  assert.ok(await evaluate('document.querySelector(".secret-place-option:nth-child(1).is-wrong span") && document.querySelector(".secret-place-option:nth-child(2).is-wrong").textContent.includes("已排除")'));
  await click("[data-clue-undo]");
  for (const n of [3,4,5,6]) await click(card(n));
  assert.equal(await evaluate('document.querySelector("#cardGrid").dataset.caseMode'),"guess");
  await pressEnter(card(8));
  const win = await result();
  assert.deepEqual([win.challenge,win.outcome,win.guesses],[false,"solved",0]);
  assert.notEqual(win.id,initial.id);
  await click("[data-solved-again]");
  assert.ok(await evaluate('document.body.dataset.inferenceStage === "keeper" && document.activeElement.matches("#secretAnswerIndex") && !document.querySelector("#secretAnswerIndex").value'));
  const lossId = await evaluate(`(() => {
    const key = "debatevision-draw-history", history = JSON.parse(localStorage.getItem(key));
    const row = history["where-am-i"].find(row => encodeURIComponent(row.id) === ${JSON.stringify(win.id)});
    const old = {...row, id:"challenge-" + crypto.randomUUID(), meta:{sessionResult:{...row.meta.sessionResult,challenge:true,outcome:"exhausted",guesses:3}}};
    history["where-am-i"].unshift(old);
    localStorage.setItem(key, JSON.stringify(history));
    dispatchEvent(new StorageEvent("storage", {key}));
    return old.id;
  })()`);
  await replay(lossId);
  assert.ok(await evaluate('document.querySelector(".inference-state").textContent.includes("未破案")'));
  assert.ok(await evaluate(`document.querySelector('[data-history-key="${lossId}"] .history-outcome').textContent.includes("三猜未破案")`));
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
  const beforeWrite = await evaluate('JSON.parse(localStorage.getItem("debatevision-draw-history"))["where-am-i"][0].id');
  await evaluate('new Promise(ready => { navigator.locks.request("debatevision-draw-history", () => new Promise(release => { window.releaseInferenceWrite = release; ready(true) })); })');
  try {
    await click(card(8));
    await click("[data-solved-again]");
    assert.equal(await evaluate('document.body.dataset.inferenceStage'), "keeper");
    await evaluate('window.releaseInferenceWrite()');
    await waitFor(() => evaluate(`(() => {
      const row = JSON.parse(localStorage.getItem("debatevision-draw-history"))["where-am-i"][0];
      return row.id !== ${JSON.stringify(beforeWrite)} && row.meta?.sessionResult?.outcome === "solved";
    })()`));
    assert.equal(await savedKey(), undefined, "前一案延遲寫入覆蓋了新案");
  } finally { await evaluate('window.releaseInferenceWrite(); delete window.releaseInferenceWrite'); }
  await replay(win.id);
  const recorded = await evaluate('localStorage.getItem("debatevision-draw-history")');
  await reload();
  assert.ok(await evaluate('!document.querySelector(".case-solved-dialog").open'));
  assert.equal(await evaluate('localStorage.getItem("debatevision-draw-history")'), recorded, "重整已完成案件不得重複寫入");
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
    await begin();
    await click(card(8));
    await waitFor(() => evaluate('document.querySelector(".case-solved-dialog [data-solved-save]").checkVisibility()'));
    await click("[data-solved-close]");
    assert.ok(await evaluate('document.querySelector("[data-case-save]").checkVisibility()'));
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
  await reload();
  assert.ok(await evaluate('!document.querySelector(".case-rules") && !document.querySelector("#secretAnswerIndex").value'));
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
  await click(".case-questions summary");
  await click('[data-clue-reply="否"]');
  assert.ok(await evaluate('document.querySelector("[data-case-save]").textContent.includes("無法暫存") && document.querySelectorAll(".case-clue-marks [data-answered]").length === 1'));
  await reload();
  await refused();
}
