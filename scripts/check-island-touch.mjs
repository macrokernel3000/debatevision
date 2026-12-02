import assert from "node:assert/strict";

export async function checkIslandTouch({ cdp, evaluate, waitFor, origin }) {
  const tap = async selector => {
    const point = await evaluate(`(() => {
      const target = document.querySelector(${JSON.stringify(selector)});
      if (!target || target.disabled || !target.checkVisibility()) return null;
      target.scrollIntoView({block:"center", inline:"center", behavior:"instant"});
      const box = target.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2;
      return x >= 0 && x < innerWidth && y >= 0 && y < innerHeight && target.contains(document.elementFromPoint(x,y)) ? {x,y} : null;
    })()`);
    assert.ok(point, `觸控目標不可見或被遮擋：${selector}`);
    await cdp.call("Input.dispatchTouchEvent", {type:"touchStart", touchPoints:[{...point, id:0}]});
    await cdp.call("Input.dispatchTouchEvent", {type:"touchEnd", touchPoints:[]});
  };
  const issues = [];
  await cdp.call("Emulation.setTouchEmulationEnabled", {enabled:true, maxTouchPoints:1});
  await cdp.call("Emulation.setEmulatedMedia", {features:[{name:"prefers-reduced-motion", value:"reduce"}]});
  try {
    for (const width of [390, 768]) {
      try {
        await cdp.call("Emulation.setDeviceMetricsOverride", {width, height:width === 390 ? 844 : 1024, deviceScaleFactor:1, mobile:true});
        await cdp.call("Page.navigate", {url:`${origin}/website/island.html`});
        await waitFor(() => evaluate('location.pathname === "/website/island.html" && !location.search && document.readyState === "complete" && Boolean(document.querySelector("#island-regions button"))'));
        const destination = await evaluate('document.querySelector("#island-regions button").getAttribute("aria-label")');
        await tap("#island-regions button");
        await waitFor(() => evaluate(`new URLSearchParams(location.search).get("destination") === ${JSON.stringify(destination)} && document.querySelector("#island-results article")`));
        assert.equal(await evaluate('document.querySelector("#island-mission").checkVisibility()'), true);
        await tap("details:has(#mission-list) > summary");
        assert.ok(await evaluate('document.querySelector("#mission-list").children.length > 0 && document.querySelector("#mission-list").checkVisibility()'));
        await tap("#draw-items");
        assert.ok(await evaluate('document.querySelectorAll("#island-results article").length > 1'));
        await tap("#island-results article:first-child [aria-pressed]");
        const locked = await evaluate('document.querySelector("#island-results [aria-pressed=true]")?.closest("article").textContent');
        assert.ok(locked);
        await tap("#draw-items");
        assert.equal(await evaluate('document.querySelector("#island-results [aria-pressed=true]")?.closest("article").textContent'), locked);
        await tap("#reroll-region");
        await waitFor(() => evaluate(`new URLSearchParams(location.search).get("destination") !== ${JSON.stringify(destination)} && Boolean(document.querySelector("#island-results [aria-pressed=true]"))`));
        assert.equal(await evaluate('document.querySelector("#island-results [aria-pressed=true]")?.closest("article").textContent'), locked);
        await tap("#island-back");
        await waitFor(() => evaluate('location.pathname === "/website/island.html" && !location.search && document.querySelector("#island-map")?.checkVisibility()'));
        console.log(`奇想島觸控模擬 ${width}px：選地點、任務、抽牌、鎖定、重抽與返回通過。`);
      } catch (error) { issues.push(`${width}px 奇想島：${error.message}`); }
    }
  } finally {
    await cdp.call("Emulation.setTouchEmulationEnabled", {enabled:false});
    await cdp.call("Emulation.setEmulatedMedia", {features:[]});
  }
  return issues;
}
