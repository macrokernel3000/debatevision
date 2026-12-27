import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";

export async function checkDictionaryDraw({ cdp, evaluate, waitFor, origin }) {
  const selected = () => evaluate('[...document.querySelectorAll("[data-remove-dictionary-card]")].map(button=>button.dataset.removeDictionaryCard)');
  const rows = () => evaluate('JSON.parse(localStorage.getItem("debatevision-draw-history")||"{}")["card-dictionary"]||[]');
  const space = async () => {
    await cdp.call("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
    await cdp.call("Input.dispatchKeyEvent", { type: "keyUp", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  };
  const focus = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').focus()');
  const click = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
  const random = "[data-dictionary-random]";
  for (const width of [320, 390, 768, 1280]) {
    await cdp.call("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width <= 560 });
    await cdp.call("Page.navigate", { url: origin + "/website/play/card-dictionary/" });
    await waitFor(() => evaluate('document.readyState === "complete" && Boolean(document.querySelector("[data-dictionary-random]"))'));
    const before = (await rows()).length;
    assert.equal(await evaluate('document.querySelector("[data-dictionary-random]").disabled'), true);
    await focus('[data-dictionary-deck="relations"]');
    await space();
    await waitFor(() => evaluate('document.body.dataset.dictionaryStage === "cards" && document.activeElement.matches("[data-dictionary-search]")'));
    const total = await evaluate('document.querySelectorAll("[data-dictionary-card-key]").length');
    assert.ok(total > 1);
    await focus("[data-dictionary-card-key]");
    await space();
    const fixed = (await selected())[0];
    await evaluate('(()=>{const input=document.querySelector("[data-dictionary-search]"); input.value="does-not-match-any-card";input.dispatchEvent(new Event("input",{bubbles:true}));})()');
    await focus(random);
    await space();
    assert.equal(await evaluate('document.querySelector("[data-dictionary-search]").value'), "");
    assert.equal((await selected()).length, 2);
    assert.ok((await selected()).includes(fixed));
    assert.equal(await evaluate('document.activeElement.matches("[data-dictionary-random]")'), true);
    for (let i = 2; i < total; i++) await space();
    const full = await selected();
    assert.equal(full.length, total);
    assert.equal(new Set(full).size, total);
    assert.equal(await evaluate('document.querySelector("[data-dictionary-random]").disabled'), true);
    assert.equal(await evaluate('document.activeElement.matches(".dictionary-discovery")'), true);
    const last = await evaluate('document.querySelector("[data-dictionary-last-draw]").dataset.removeDictionaryCard');
    await click("[data-dictionary-last-draw]");
    assert.equal((await selected()).length, total - 1);
    await focus(random);
    await space();
    assert.ok((await selected()).includes(last));
    assert.equal((await rows()).length, before, "exploring cards must not create saved rounds");
    await click("[data-dictionary-journey-next]");
    await waitFor(() => evaluate('document.body.dataset.dictionaryStage === "table" && document.querySelector(".dictionary-result-head strong").textContent === "已儲存本場"'));
    assert.equal((await rows()).length, before + 1);
    assert.equal(await evaluate('document.querySelectorAll(".dictionary-result-grid .battle-card").length'), total);
    await click('button[data-dictionary-stage="pools"]');
    await focus('[data-dictionary-deck="items"]');
    await space();
    await waitFor(() => evaluate('document.activeElement.matches("[data-dictionary-search]")'));
    await focus(random); await space();
    const mixed = await selected();
    assert.equal(mixed.length, total + 1);
    assert.ok(mixed.some(key => key.startsWith("items::")));
    assert.ok(full.every(key => mixed.includes(key)));
    assert.equal(await evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth"), false);
    await mkdir(new URL("../local/qa/", import.meta.url), { recursive: true });
    const shot = await cdp.call("Page.captureScreenshot", { format: "png" });
    await writeFile(new URL("../local/qa/dictionary-draw-" + width + ".png", import.meta.url), Buffer.from(shot.data, "base64"));
    console.log("字典抽牌 " + width + "px通過：Space切卡池後焦點、保留手選、不重複、抽完停用、移除可抽回、跨池保留與正式存場。");
  }
  for (const width of [390, 1280]) await checkIdentityAndDraft({ cdp, evaluate, waitFor, origin, width });
  await checkIllustratedCards({ cdp, evaluate, waitFor, origin });
  await checkLateSave({ cdp, evaluate, waitFor, origin });
  return [];
}

async function checkIllustratedCards({ cdp, evaluate, waitFor, origin }) {
  const click = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
  for (const width of [390, 768, 1280]) {
    await cdp.call("Emulation.setDeviceMetricsOverride", {width, height:844, deviceScaleFactor:1, mobile:width <= 560});
    await cdp.call("Page.navigate", {url:origin + "/website/play/card-dictionary/?art-size=" + width});
    await waitFor(() => evaluate('document.readyState === "complete" && Boolean(document.querySelector("[data-dictionary-deck=roles]"))'));
    await click('[data-dictionary-deck="roles"]');
    await click('[data-dictionary-card-key$="::醫生"]');
    await click('[data-dictionary-card-key$="::渡船手"]');
    await click("[data-dictionary-journey-next]");
    await waitFor(() => evaluate('document.body.dataset.dictionaryStage === "table" && document.querySelectorAll("#dictionaryResult .card-illustration").length === 2'));
    await evaluate('document.querySelector("#dictionaryResult").scrollIntoView({block:"start",behavior:"instant"})');
    await waitFor(() => evaluate('[...document.querySelectorAll("#dictionaryResult .card-illustration")].every(node=>node.classList.contains("is-art-ready"))'));
    const art = await evaluate('[...document.querySelectorAll("#dictionaryResult .card-illustration")].map(node=>({width:node.getBoundingClientRect().width,height:node.getBoundingClientRect().height,url:getComputedStyle(node).backgroundImage}))');
    assert.ok(art.every(cell => cell.width >= 120 && cell.height >= 120), "字典插畫不可縮成 22px 圖示");
    assert.equal(new Set(art.map(cell => cell.url)).size, 2, "兩組職業圖集都必須正常顯示");
    assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth'), false);
    console.log(`字典插畫 ${width}px 通過：醫生／渡船手兩圖集解碼、卡圖尺寸與無橫向溢出。`);
  }
}

async function checkLateSave({ cdp, evaluate, waitFor, origin }) {
  const click = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
  await cdp.call("Page.navigate", { url: origin + "/website/play/card-dictionary/?late-writer=1" });
  await waitFor(() => evaluate('document.readyState === "complete" && document.body.dataset.dictionaryStage === "pools"'));
  await click('[data-dictionary-deck="items"]');
  await click("[data-dictionary-card-key]");
  const rows = () => evaluate('JSON.parse(localStorage.getItem("debatevision-draw-history")||"{}")["card-dictionary"]||[]');
  const before = (await rows()).length;
  await evaluate('void navigator.locks.request("debatevision-draw-history",()=>new Promise(resolve=>{window.releaseDictionaryHold=resolve}))');
  await waitFor(() => evaluate('typeof window.releaseDictionaryHold === "function"'));
  try {
    await click("[data-dictionary-journey-next]");
    await waitFor(() => evaluate('document.body.dataset.dictionaryStage === "table"'));
    await click("[data-dictionary-journey-next]");
    await click("[data-dictionary-card-key]:not(:checked)");
    await evaluate('(()=>{const input=document.querySelector("[data-dictionary-search]"); input.value="新草稿保留";input.dispatchEvent(new Event("input",{bubbles:true}));})()');
    await evaluate("window.releaseDictionaryHold()");
    await waitFor(() => evaluate('document.querySelector(".dictionary-result-head strong").textContent === "已儲存本場"'));
    assert.equal((await rows()).length, before + 1);
    const draft = await evaluate('JSON.parse(sessionStorage.getItem("debatevision:dictionary-selection-v1"))');
    assert.equal(draft.cards.length, 2);
    assert.equal(draft.searchQuery, "新草稿保留");
    const timeOrigin = await evaluate("performance.timeOrigin");
    await cdp.call("Page.reload");
    await waitFor(async () => await evaluate("performance.timeOrigin") !== timeOrigin && await evaluate('document.readyState === "complete" && document.body.dataset.dictionaryStage === "cards"'));
    assert.equal(await evaluate('document.querySelectorAll("[data-remove-dictionary-card]").length'), 2);
    assert.equal(await evaluate('document.querySelector("[data-dictionary-search]").value'), "新草稿保留");
    console.log("字典晚回寫通過：先存場、再續挑，新草稿不被舊回呼清除且重整可接回。");
  } finally { await evaluate("window.releaseDictionaryHold?.()"); }
}

async function checkIdentityAndDraft({ cdp, evaluate, waitFor, origin, width }) {
  const url = origin + "/website/play/card-dictionary/";
  const click = async sel => {
    const available = await evaluate(`Boolean(document.querySelector(${JSON.stringify(sel)}))`);
    assert.ok(available, "找不到操作 " + sel);
    await evaluate(`document.querySelector(${JSON.stringify(sel)}).click()`, true);
  };
  const value = (sel, val, event = "input") => evaluate(`(() => {
    const field=document.querySelector(${JSON.stringify(sel)}); field.value=${JSON.stringify(val)}; field.dispatchEvent(new Event(${JSON.stringify(event)},{bubbles:true}));
  })()`);
  const ready = () => evaluate('document.readyState === "complete" && Boolean(document.body.dataset.dictionaryStage)');
  const reload = async () => {
    const previous = await evaluate("performance.timeOrigin");
    await cdp.call("Page.reload", {ignoreCache:true});
    await waitFor(async () => await evaluate("performance.timeOrigin") !== previous && await ready(), 12000);
  };
  const selected = () => evaluate('[...document.querySelectorAll("[data-remove-dictionary-card]")].map(el=>el.dataset.removeDictionaryCard)');
  const table = () => evaluate('[...document.querySelectorAll("#dictionaryResult .battle-card")].map(el=>el.dataset.cardKey)');
  const rows = () => evaluate('JSON.parse(localStorage.getItem("debatevision-draw-history")||"{}")["card-dictionary"]||[]');
  const key = "debatevision:dictionary-selection-v1";
  const presets = "debatevision-card-dictionary-presets";
  const need = "concepts::需求::成長", idea = "concepts::概念::成長";
  const checkbox = k => '[data-dictionary-card-key="' + k + '"]';
  const search = "[data-dictionary-search]";
  const legacy = {decks:["concepts","roles"], cards:["concepts::成長","roles::老師"]};
  const oldName = "舊格式" + width;
  const newName = "兩種成長" + width;
  await cdp.call("Emulation.setDeviceMetricsOverride", {width,height:844,deviceScaleFactor:1,mobile:width===390});
  await cdp.call("Page.navigate", {url}); await waitFor(ready, 12000);
  await evaluate(`{const p=JSON.parse(localStorage.getItem("${presets}")||"{}"); p[${JSON.stringify(oldName)}]=${JSON.stringify(legacy)}; localStorage.setItem("${presets}",JSON.stringify(p));}`);
  await click('[data-dictionary-deck="items"]');
  await click('button[data-dictionary-stage="pools"]');
  await click('[data-dictionary-deck="concepts"]');
  await value(search, "成長");
  await value(search, "成長（需求）");
  assert.equal(await evaluate('document.querySelectorAll("[data-dictionary-card-key]").length'), 1);
  assert.equal(await evaluate('document.querySelector("[data-dictionary-card-key]").dataset.dictionaryCardKey'), need);
  await value(search, "成長");
  assert.deepEqual(await evaluate(`[${JSON.stringify(idea)},${JSON.stringify(need)}].map(key=>[...document.querySelectorAll("[data-dictionary-card-key]")].find(el=>el.dataset.dictionaryCardKey===key).closest("label").querySelector(".token-label > span:last-child").textContent)`), ["成長（概念）","成長（需求）"]);
  await click(checkbox(need));
  assert.deepEqual(await selected(), [need]);
  assert.equal(await evaluate(`document.querySelector('${checkbox(idea)}').checked`), false);
  const countBefore = (await rows()).length;
  await click('button[data-dictionary-stage="pools"]');
  await reload();
  assert.equal(await evaluate("document.body.dataset.dictionaryStage"), "pools");
  assert.deepEqual(await selected(), [need]);
  assert.equal(await evaluate('document.querySelector("[data-dictionary-search]").value'), "成長");
  assert.equal(await evaluate('document.querySelector(".dictionary-tabs .is-active").dataset.dictionaryPreview'), "concepts");
  assert.deepEqual(await evaluate('[...document.querySelectorAll("[data-dictionary-deck]:checked")].map(c=>c.dataset.dictionaryDeck).sort()'), ["concepts","items"]);
  await click('button[data-dictionary-stage="cards"]'); await reload();
  assert.equal(await evaluate("document.body.dataset.dictionaryStage"), "cards");
  await evaluate('void(window.dictionaryPeer=window.open(location.pathname,"_blank"))', true);
  try {
    await waitFor(() => evaluate('Boolean(window.dictionaryPeer?.document.body?.dataset.dictionaryStage)'));
    await evaluate('dictionaryPeer.location.reload()');
    await waitFor(() => evaluate('Boolean(dictionaryPeer.document.body?.dataset.dictionaryStage) && dictionaryPeer.performance.getEntriesByType("navigation")[0]?.type==="reload"'));
    assert.equal(await evaluate('dictionaryPeer.document.querySelectorAll("[data-remove-dictionary-card]").length'), 0);
  } finally { await evaluate('window.dictionaryPeer?.close()'); }
  assert.equal((await rows()).length, countBefore);
  await click(checkbox(idea));
  await click("button[data-dictionary-library]");
  await value("[data-dictionary-preset-name]", newName); await click("[data-dictionary-preset-save]");
  await click("[data-dictionary-journey-next]");
  await waitFor(() => evaluate('document.querySelector(".dictionary-result-head strong").textContent==="已儲存本場"'));
  const saved = (await rows())[0];
  assert.deepEqual(saved.cards.map(c => c.rarity), ["需求","概念"]);
  assert.deepEqual(await table(), [need, idea]);
  await click('[data-history-pin-index="0"]');
  await waitFor(() => evaluate(`Boolean(document.querySelector('[data-pinned-history-index][data-history-key="${encodeURIComponent(saved.id)}"]'))`));
  await value("[data-dictionary-preset-select]", oldName, "change"); await click("[data-dictionary-preset-load]");
  const oldCards = await selected();
  assert.equal(oldCards.length, 2);
  assert.equal(oldCards[0], idea);
  assert.match(oldCards[1], /^roles::[^:]+::學習策劃員$/);
  assert.deepEqual(await table(), oldCards);
  assert.deepEqual(await evaluate(`JSON.parse(localStorage.getItem("${presets}"))[${JSON.stringify(oldName)}]`), legacy);
  await value("[data-dictionary-preset-select]", newName, "change"); await click("[data-dictionary-preset-load]");
  assert.deepEqual(await selected(), [need, idea]);
  await click("[data-dictionary-journey-next]");
  await click('[data-dictionary-preview="concepts"]');
  await click(checkbox(need));
  assert.deepEqual(await selected(), [idea]);
  await click('[data-pinned-history-index][data-history-key="' + encodeURIComponent(saved.id) + '"]');
  assert.deepEqual(await table(), [need, idea]);
  assert.deepEqual(await selected(), [need, idea]);
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('[data-pinned-history-index][data-history-key="${encodeURIComponent(saved.id)}"] .history-card-list span')].map(el=>el.textContent.slice(-6))`), ["成長（需求）","成長（概念）"]);
  assert.equal(await evaluate(`sessionStorage.getItem("${key}")`), null);
  await click("[data-dictionary-journey-next]");
  await value(search, "搜尋草稿");
  await evaluate(`{const s=JSON.parse(sessionStorage.getItem("${key}"));s.cards=["concepts::不存在::成長"];sessionStorage.setItem("${key}", JSON.stringify(s));}`);
  await reload();
  assert.equal(await evaluate("document.body.dataset.dictionaryStage"), "pools");
  assert.deepEqual(await selected(), []);
  assert.ok(await evaluate('document.querySelector("#cardDictionary").previousElementSibling.textContent.includes("無法讀回")'));
  await click('[data-dictionary-deck="concepts"]'); await value(search, "成長");
  await evaluate(`window.dictionaryWrite=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==="${key}")throw new DOMException("測試容量","QuotaExceededError");return window.dictionaryWrite.call(this,k,v)}`);
  await click(checkbox(need));
  assert.deepEqual(await selected(), [need]);
  assert.ok(await evaluate('document.querySelector("#cardDictionary").previousElementSibling.textContent.includes("無法保存")'));
  await evaluate("Storage.prototype.setItem=window.dictionaryWrite");
  await value(search, "成長"); await reload();
  assert.deepEqual(await selected(), [need]);
  await click("[data-dictionary-search-clear]");
  const keys = await evaluate('[...document.querySelectorAll("[data-dictionary-card-key]")].map(c=>c.dataset.dictionaryCardKey)');
  const fixture = {version:2, decks:["concepts"], cards:keys.filter(k=>k!==need)};
  await evaluate(`{const p=JSON.parse(localStorage.getItem("${presets}"));p["剩一張"]=${JSON.stringify(fixture)};localStorage.setItem("${presets}",JSON.stringify(p));}`);
  await click('[data-dictionary-preview="concepts"]');
  await click("button[data-dictionary-library]");
  await value("[data-dictionary-preset-select]", "剩一張", "change"); await click("[data-dictionary-preset-load]");
  await click("[data-dictionary-journey-next]");
  await click("[data-dictionary-random]");
  assert.deepEqual(await selected(), [...fixture.cards, need]);
  assert.equal(await evaluate('document.querySelector("[data-dictionary-random]").disabled'), true);
  await click('[data-remove-dictionary-card="' + idea + '"]'); await click("[data-dictionary-random]");
  assert.equal((await selected()).at(-1), idea);
  assert.equal(await evaluate('document.querySelector("[data-dictionary-random]").disabled'), true);
  console.log("字典草稿與同名牌 " + width + "px 通過：卡池與搜尋、兩階段重整、分頁隔離、類別區分、舊收藏與釘選回放、損壞與空間不足恢復。");
}
