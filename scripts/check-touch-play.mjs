import assert from "node:assert/strict";

export async function checkTouchPlay({ cdp, evaluate, waitFor, origin }) {
  const modes = ["item-survival", "reality-summon", "sales-command", "metaphor-compass", "importance-duel", "where-am-i", "debate-board", "card-dictionary"];
  const tap = async selector => {
    const point = await evaluate(`(() => {
      const target = document.querySelector(${JSON.stringify(selector)});
      if (!target || target.disabled || !target.checkVisibility()) return {error:"不存在、停用或隱藏"};
      target.scrollIntoView({block:"center", inline:"center", behavior:"instant"});
      const r = target.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      return x >= 0 && x < innerWidth && y >= 0 && y < innerHeight && target.contains(hit) ? {x,y} : {error:"座標 " + Math.round(x) + "," + Math.round(y) + " 命中 " + (hit?.outerHTML.slice(0,180) || "畫面外")};
    })()`);
    assert.ok(!point.error, `觸控目標不可見或被遮擋：${selector} ${point.error}`);
    await cdp.call("Input.dispatchTouchEvent", {type:"touchStart", touchPoints:[{...point, id:0}]});
    await cdp.call("Input.dispatchTouchEvent", {type:"touchEnd", touchPoints:[]});
  };
  const state = expression => evaluate(expression);
  const issues = [];
  await cdp.call("Emulation.setTouchEmulationEnabled", {enabled:true, maxTouchPoints:1});
  await cdp.call("Emulation.setEmulatedMedia", {features:[{name:"prefers-reduced-motion", value:"reduce"}]});
  try {
    for (const width of [390, 768]) {
      await cdp.call("Emulation.setDeviceMetricsOverride", {width, height:width === 390 ? 844 : 1024, deviceScaleFactor:1, mobile:true});
      for (const mode of modes) {
        try {
          await cdp.call("Page.navigate", {url:`${origin}/website/play/${mode}/${mode === "reality-summon" ? "#mission" : ""}`});
          await waitFor(() => state(`location.pathname === ${JSON.stringify("/website/play/" + mode + "/")} && document.readyState === "complete" && Boolean(window.DebateVisionMobileApi)`));
          if (mode === "reality-summon") {
            await waitFor(() => state('document.body.dataset.summonReady === "true"'));
            await tap("[data-summon-random]");
            await waitFor(() => state('location.hash === "#result" && Boolean(document.querySelector(".summon-roster .battle-card"))'));
            await tap("[data-summon-turn-next]");
            assert.equal(await state('document.querySelector(".summon-turn-steps [aria-current]").textContent'), "追問");
          } else if (["item-survival", "sales-command", "metaphor-compass", "importance-duel"].includes(mode)) {
            await waitFor(() => state('Boolean(document.querySelector("[data-scene-draw]"))'));
            if (mode === "sales-command" && await state('document.body.dataset.salesScreen !== "setup"')) {
              await tap('[data-sales-screen-link="setup"]');
            }
            await tap("[data-scene-draw]");
            if (mode === "item-survival") {
              await waitFor(() => state('Boolean(document.querySelector(".expedition-field .battle-card")) && !document.querySelector("#drawButton").disabled'));
              assert.ok(await state('!document.querySelector("[data-expedition-next], .expedition-progress")'));
            } else {
            const selector = {"item-survival":"[data-expedition-next]", "sales-command":"[data-sales-next]", "metaphor-compass":".metaphor-turn .discussion-choices button:nth-child(2)", "importance-duel":"[data-duel-next]"}[mode];
            await waitFor(() => state(`Boolean(document.querySelector(${JSON.stringify(selector)}))`));
            if (mode === "sales-command") await tap(".sales-practice > summary");
            if (mode === "importance-duel") await tap(".duel-speaking-guide > summary");
            await tap(selector);
            const phase = mode === "sales-command" ? "salesPhase" : mode === "item-survival" ? "expeditionPhase" : mode === "importance-duel" ? "duelPhase" : "metaphorPhase";
            const desk = mode === "sales-command" ? ".sales-desk" : ".discussion-desk";
            assert.equal(await state(`document.querySelector(${JSON.stringify(desk)}).dataset.${phase}`), "1");
            }
          } else if (mode === "where-am-i") {
            await tap(".secret-place-option:nth-child(2)");
            await tap("[data-inference-next]");
            assert.equal(await state('document.querySelector("#cardGrid").dataset.caseMode'), "guess");
            await tap(".case-questions summary");
            await tap('[data-clue-reply="是"]');
            assert.equal(await state('document.querySelectorAll(".case-clue-marks [data-answered]").length'), 1);
          } else if (mode === "debate-board") {
            await tap(".play-room-start");
            await tap("[data-forum-next]");
            await waitFor(() => state('document.body.dataset.forumStage === "debate"'));
            await tap('[data-forum-speaker="pro"]');
            assert.equal(await state('document.querySelector(\'[data-forum-speaker="pro"]\').getAttribute("aria-pressed")'), "true");
          } else {
            await tap('.dictionary-card:has([data-dictionary-deck="relations"])');
            await waitFor(() => state('document.body.dataset.dictionaryStage === "cards"'));
            await tap("[data-dictionary-random]");
            assert.equal(await state('document.querySelectorAll("[data-remove-dictionary-card]").length'), 1);
          }
          await tap(".brand-lockup");
          await waitFor(() => state(`location.pathname === "/website/" && location.search === ""`));
          console.log(`觸控模擬 ${width}px ${mode}：開始、操作與返回通過。`);
        } catch (error) {
          issues.push(`${width}px ${mode}: ${error.message}`);
        }
      }
    }
  } finally {
    await cdp.call("Emulation.setTouchEmulationEnabled", {enabled:false});
    await cdp.call("Emulation.setEmulatedMedia", {features:[]});
  }
  return issues;
}
