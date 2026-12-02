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
  return [];
}
