export async function checkSummonResume({ connect, waitFor, origin, debugOrigin }) {
  const key = "debatevision:summon-resume-v1";
  const skippedKey = key + ":skipped";
  const route = `${origin}/website/play/reality-summon/`;
  const problems = [];
  const open = new Set();
  const check = (condition, message) => { if (!condition) problems.push(message); };
  async function target(width = 390) {
    const info = await (await fetch(`${debugOrigin}/json/new?about:blank`, { method: "PUT" })).json();
    const cdp = await connect(info.webSocketDebuggerUrl);
    await cdp.call("Runtime.enable");
    await cdp.call("Page.enable");
    await cdp.call("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width <= 560 });
    await cdp.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    const evaluate = async (expression) => {
      const response = await cdp.call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
      return response.result.value;
    };
    const page = { cdp, evaluate,
      async visit() {
        await cdp.call("Page.navigate", { url: route });
        await waitFor(() => evaluate('document.readyState === "complete" && document.body?.dataset.summonReady === "true"'));
      },
      async click(selector) {
        const point = await evaluate(`(() => {
          const button = document.querySelector(${JSON.stringify(selector)});
          if (!button?.checkVisibility() || button.disabled) throw new Error('Unavailable action: ' + ${JSON.stringify(selector)});
          button.scrollIntoView({ block: 'center', behavior: 'instant' });
          const r = button.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          if (!hit || !button.contains(hit)) throw new Error('Covered action: ' + ${JSON.stringify(selector)});
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        })()`);
        await cdp.call("Input.dispatchMouseEvent", { type: "mousePressed", ...point, button: "left", clickCount: 1 });
        await cdp.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...point, button: "left", clickCount: 1 });
      },
      async close() {
        check(cdp.exceptions.length === 0, `summon resume: unexpected JavaScript ${cdp.exceptions.join(" | ")}`);
        cdp.close();
        await fetch(`${debugOrigin}/json/close/${info.id}`);
        open.delete(page);
      }
    };
    open.add(page);
    await page.visit();
    return page;
  }
  const snapshot = (page) => page.evaluate(`(() => { const raw = localStorage.getItem(${JSON.stringify(key)});
    return raw === localStorage.getItem(${JSON.stringify(skippedKey)}) ? null : JSON.parse(raw); })()`);
  const records = (page) => page.evaluate(`({ history: localStorage.getItem('debatevision-draw-history'), pins: localStorage.getItem('debatevision-draw-history-pinned') })`);
  const scene = (page) => page.evaluate(`({
    mission: document.querySelector('.summon-brief-text')?.textContent,
    cards: [...document.querySelectorAll('.combo-results .battle-card h3')].map(node => node.textContent),
    draft: JSON.parse(sessionStorage.getItem('debatevision:summon-journey-v1')),
    pool: [...window.DebateVisionMobileApi.selectedKeysForDeck('summons')]
  })`);
  async function continueCold(page, saved) {
    check(await page.evaluate('document.querySelector(".summon-resume").open'), "cold target did not offer continue/new");
    check(await page.evaluate('(() => { const dialog = document.querySelector(".summon-resume"); const r = dialog.getBoundingClientRect(); return dialog.contains(document.activeElement) && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })()'), "cold resume prompt focus or frame incorrect");
    check(await page.evaluate(`localStorage.getItem(${JSON.stringify(key)}) === ${JSON.stringify(JSON.stringify(saved))}`), "cold startup overwrote the stored snapshot before choosing");
    await page.click("[data-summon-resume]");
    await waitFor(() => page.evaluate('document.body.dataset.summonPage === "result" && !document.querySelector(".summon-resume").open'));
  }
  try {
    let page = await target();
    await page.evaluate('document.querySelector(".summon-count select").value = "3"; document.querySelector(".summon-count select").dispatchEvent(new Event("change", { bubbles: true }))');
    await page.click('[data-summon-type="特職"]');
    await page.click("[data-summon-random]");
    await waitFor(() => page.evaluate(`document.body.dataset.summonPage === 'result' && Boolean(localStorage.getItem(${JSON.stringify(key)}))`));
    check(await page.evaluate('document.querySelectorAll(".summon-roster .battle-card").length === 3 && !document.querySelector("[data-summon-role], .summon-role-focus")'), "three roles did not start as one roster");
    await page.click("[data-summon-turn-next]");
    await page.click("[data-summon-turn-next]");
    await page.click('[data-generic-result-lock="card-0"]');
    await page.click('[data-history-pin-index="0"]');
    await waitFor(async () => (await snapshot(page))?.draft.table.phase === 2 && (await snapshot(page))?.draft.locks.includes("card-0"));
    await waitFor(() => page.evaluate(`(() => {
      const id = decodeURIComponent(JSON.parse(localStorage.getItem(${JSON.stringify(key)})).draft.roundId);
      const recent = JSON.parse(localStorage.getItem('debatevision-draw-history') || '{}')['reality-summon'] || [];
      const pinned = JSON.parse(localStorage.getItem('debatevision-draw-history-pinned') || '{}')['reality-summon'] || [];
      return recent.find(row => row.id === id)?.meta?.summonLocks?.includes('card-0') && pinned.some(row => row.id === id);
    })()`));
    let saved = await snapshot(page);
    check(saved.draft.table.roleKey === "", "a new draft unexpectedly singled out a role");
    const legacyRole = await page.evaluate('document.querySelector(".combo-results .battle-card:nth-child(2)").dataset.cardKey');
    const expected = await scene(page);
    let storedRecords = await records(page);
    await page.close();
    page = await target(1280);
    await continueCold(page, saved);
    const actual = await scene(page);
    for (const field of ["mission", "cards", "pool"]) check(JSON.stringify(actual[field]) === JSON.stringify(expected[field]), `cold continue changed ${field}`);
    for (const field of ["mission", "count", "types", "locks", "table"]) check(JSON.stringify(actual.draft[field]) === JSON.stringify(expected.draft[field]), `cold continue changed ${field}`);
    check(JSON.stringify(await records(page)) === JSON.stringify(storedRecords), "continue changed history or pins");
    await page.cdp.call("Page.reload");
    await waitFor(() => page.evaluate('document.readyState === "complete" && document.body?.dataset.summonPage === "result"'));
    check(await page.evaluate('!document.querySelector(".summon-resume").open'), "same-tab reload unexpectedly asked for a cold resume");
    const resultEntry = (await page.cdp.call("Page.getNavigationHistory")).entries.at(-1);
    await page.click('[data-summon-page-link="mission"]');
    const missionEntry = (await page.cdp.call("Page.getNavigationHistory")).entries.at(-1);
    await page.cdp.call("Page.navigateToHistoryEntry", { entryId: resultEntry.id });
    await waitFor(() => page.evaluate('document.body.dataset.summonPage === "result"'));
    check((await scene(page)).draft.table.phase === 2, "browser back lost the discussion phase");
    await page.cdp.call("Page.navigateToHistoryEntry", { entryId: missionEntry.id });
    await waitFor(() => page.evaluate('document.body.dataset.summonPage === "mission"'));
    check((await scene(page)).draft.table.phase === 2, "browser forward lost the discussion phase");
    saved = await snapshot(page);
    const beforeMission = saved.draft.mission;
    const direction = await page.evaluate('document.querySelector(\'[data-summon-step="1"]\').disabled ? "-1" : "1"');
    await page.click(`[data-summon-step="${direction}"]`);
    await waitFor(() => page.evaluate('document.querySelector(".summon-mission-book").getAttribute("aria-busy") === "false"'));
    check((await snapshot(page)).draft.mission === beforeMission, "browsing a new mission paired the old round ID with that mission");
    // Older v1 clients saved the selected card, including on completed rounds.
    saved.draft.table.roleKey = legacyRole;
    await page.evaluate(`localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(JSON.stringify(saved))})`);
    await page.close();
    page = await target(768);
    await continueCold(page, saved);
    check(await page.evaluate('!document.querySelector("[data-summon-role], .summon-role-focus, .is-summon-selected") && document.querySelector(".summon-turn-steps [aria-current]").textContent === "修正"'), "legacy role draft lost its step or restored a single-role gate");
    await page.click("[data-summon-complete]");
    await waitFor(() => page.evaluate('document.querySelector(".summon-conclusion")?.checkVisibility() && document.querySelector("[data-summon-save-status]").textContent.includes("已保存在")'));
    await page.click('[data-summon-proposal="1"]');
    await waitFor(() => page.evaluate('document.querySelector(\'[data-summon-proposal="1"]\').getAttribute("aria-pressed") === "true" && document.querySelector("[data-summon-save-status]").textContent.includes("已保存在")'));
    saved = await snapshot(page);
    storedRecords = await records(page);
    saved.draft.table.roleKey = legacyRole;
    await page.evaluate(`localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(JSON.stringify(saved))})`);
    await page.close();
    page = await target();
    await continueCold(page, saved);
    check(await page.evaluate('document.querySelector(".summon-conclusion").checkVisibility() && document.querySelector(\'[data-summon-proposal="1"]\').getAttribute("aria-pressed") === "true"'), "cold continue lost the recorded completion/proposal");
    saved = await snapshot(page);
    await page.close();
    page = await target();
    await page.click("[data-summon-new]");
    check(await snapshot(page) === null && await page.evaluate('document.body.dataset.summonPage === "mission"'), "new game did not dismiss only the current resume snapshot");
    await page.close();
    page = await target();
    check(await page.evaluate('!document.querySelector(".summon-resume").open'), "dismissed game was offered again");
    check(JSON.stringify(await records(page)) === JSON.stringify(storedRecords), "new game erased or rewrote history/pins");
    const invalid = [
      { ...saved, version: 99 }, { ...saved, pool: ["unknown-card"] },
      { ...saved, draft: { ...saved.draft, roundId: "missing-round" } },
      { ...saved, draft: { ...saved.draft, mission: "another-mission" } },
      { ...saved, draft: { ...saved.draft, table: { ...saved.draft.table, phase: 99 } } },
      { ...saved, draft: { ...saved.draft, table: { ...saved.draft.table, roleKey: "unknown-role" } } },
      { ...saved, draft: { ...saved.draft, count: 3 } }, "x".repeat(32769)
    ];
    for (const value of invalid) {
      const raw = typeof value === "string" ? value : JSON.stringify(value);
      await page.evaluate(`localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(raw)})`);
      await page.cdp.call("Page.reload");
      await waitFor(() => page.evaluate('document.querySelector(".summon-resume")?.open'));
      check(await page.evaluate('document.querySelector("[data-summon-resume]").hidden && !document.querySelector(".combo-results .battle-card")'), "invalid resume restored a different game");
      await page.click("[data-summon-new]");
    }
    check(JSON.stringify(await records(page)) === JSON.stringify(storedRecords), "invalid snapshot handling changed history/pins");
    // An old new-game prompt must not discard another tab's newer mission.
    await page.click("[data-summon-random]");
    await waitFor(async () => Boolean((await snapshot(page))?.draft.roundId));
    const firstMission = (await snapshot(page)).draft.mission;
    const waiting = await target(1280);
    await page.click('[data-summon-page-link="mission"]');
    await page.click("[data-summon-random]");
    await waitFor(async () => (await snapshot(page))?.draft.mission !== firstMission && await page.evaluate('document.body.dataset.summonPage === "result"'));
    await page.click("[data-summon-turn-next]");
    await page.click("[data-summon-turn-next]");
    const newer = await snapshot(page);
    check(newer.draft.table.phase === 2 && newer.draft.table.roleKey === "", "newer mission did not reach revision with the full roster");
    await page.close();
    await waiting.click("[data-summon-new]");
    check(await waiting.evaluate('document.querySelector(".summon-resume").open && document.querySelector("[data-summon-resume-status]").textContent.includes("已更新")')
      && await waiting.evaluate('document.querySelector("#summon-resume-copy").textContent') === newer.draft.mission, "stale new-game prompt did not present the updated mission");
    await waiting.close();
    page = await target();
    await continueCold(page, newer);
    check((await scene(page)).draft.table.phase === 2, "third tab lost the newer discussion step");
    await page.close();
    page = await target();
    const rawKey = JSON.stringify(key);
    const lateWrite = { ...newer, draft: { ...newer.draft, table: { ...newer.draft.table, phase: 3 } } };
    await page.evaluate(`{
      const get = Storage.prototype.getItem;
      Storage.prototype.getItem = function(k) {
        const previous = get.call(this,k);
        if (this === localStorage && k === ${rawKey}) {
          Storage.prototype.getItem = get;
          localStorage.setItem(k,${JSON.stringify(JSON.stringify(lateWrite))});
        }
        return previous;
      };
    }`);
    await page.click("[data-summon-new]");
    check(JSON.stringify(await snapshot(page)) === JSON.stringify(lateWrite), "dismissal erased a snapshot written between the comparison and the write");
    check(await page.evaluate('document.querySelector(".summon-resume").open && document.querySelector("[data-summon-resume-status]").textContent.includes("已更新")'), "concurrent save did not ask for confirmation");
    await page.close();
    page = await target();
    await continueCold(page, lateWrite);
    check((await scene(page)).draft.table.phase === 2, "legacy closing step should resume at revision without losing the concurrent save");
    check(await page.evaluate('document.querySelector(".summon-turn-step:not([hidden]) h3").textContent === "修正"'), "legacy closing draft did not display revision");
    await page.close();
    page = await target();
    await page.evaluate(`localStorage.setItem(${rawKey},"壞資料 A")`);
    await page.click("[data-summon-new]");
    await page.evaluate(`localStorage.setItem(${rawKey},"壞資料 B")`);
    await page.click("[data-summon-new]");
    check(await page.evaluate(`document.querySelector(".summon-resume").open && localStorage.getItem(${rawKey})==="壞資料 B"`), "changed invalid snapshot was discarded without confirmation");
    for (const [operation, blockedKey] of [["getItem",key], ["setItem",skippedKey]]) {
      await page.evaluate(`window.originalResumeOp=Storage.prototype.${operation}; Storage.prototype.${operation}=function(k,...args){if(k===${JSON.stringify(blockedKey)})throw new DOMException("blocked","SecurityError");return window.originalResumeOp.call(this,k,...args);}`);
      await page.click("[data-summon-new]");
      await page.evaluate(`Storage.prototype.${operation}=window.originalResumeOp`);
      check(await page.evaluate(`!document.querySelector(".summon-resume").open && document.querySelector(".summon-resume-warning").textContent.includes("可能仍看到舊進度") && localStorage.getItem(${rawKey})==="壞資料 B"`), operation + " failure silently discarded or claimed to remove the snapshot");
      await page.close();
      page = await target();
    }
    await page.click("[data-summon-new]");
    check(await snapshot(page) === null, "confirmed current invalid snapshot was not dismissed");
    const injection = await page.cdp.call("Page.addScriptToEvaluateOnNewDocument", { source: `
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) { if (key === '${key}') throw new DOMException('blocked', 'QuotaExceededError'); return original.call(this, key, value); };
    ` });
    await page.cdp.call("Page.reload");
    await waitFor(() => page.evaluate('document.readyState === "complete" && document.body?.dataset.summonReady === "true"'));
    await page.click("[data-summon-random]");
    await waitFor(() => page.evaluate('document.body.dataset.summonPage === "result" && document.querySelector(".summon-resume-warning")?.checkVisibility()'));
    check(await page.evaluate('document.querySelector(".summon-resume-warning").textContent.includes("關閉後不能接續")'), "resume storage failure was not visible");
    check(await snapshot(page) === null && await page.evaluate("Boolean(document.querySelector('.combo-results .battle-card'))"), "failed resume save claimed persistence or hid the playable round");
    await page.cdp.call("Page.removeScriptToEvaluateOnNewDocument", { identifier: injection.identifier });
    await page.close();
  } finally { for (const page of [...open]) await page.close(); }
  return problems;
}
