// Drive real round controls before crossing the mobile/desktop boundary.
export async function checkRoundResize({ navigate, resize, evaluate, waitFor }) {
  const problems = [];
  const history = () => evaluate("JSON.parse(localStorage.getItem('debatevision-draw-history') || '{}')[document.body.dataset.playMode]?.map(row => row.id) || []");
  const snapshot = () => evaluate(`JSON.stringify({
    cards: [...document.querySelectorAll('#cardGrid .battle-card .card-title')].map(node => node.textContent.trim()),
    locks: [...document.querySelectorAll('#cardGrid [data-generic-result-lock], #cardGrid [data-mobile-result-lock]')].map(node => [node.dataset.genericResultLock || node.dataset.mobileResultLock, node.getAttribute('aria-pressed')]),
    phase: document.querySelector('.discussion-desk')?.dataset.expeditionPhase || document.querySelector('.discussion-desk')?.dataset.duelPhase || document.querySelector('.discussion-desk')?.dataset.metaphorPhase || document.querySelector('.sales-desk')?.dataset.salesPhase,
    history: JSON.parse(localStorage.getItem('debatevision-draw-history') || '{}')[document.body.dataset.playMode]?.map(row => row.id)
  })`);
  for (const mode of ["item-survival", "importance-duel", "metaphor-compass", "sales-command"]) {
    await resize(320, 568);
    await navigate(mode);
    await waitFor(() => evaluate('document.readyState === "complete" && Boolean(document.querySelector("[data-scene-draw]")) && Boolean(window.DebateVisionMobileApi)'));
    const previous = await history();
    await evaluate('document.querySelector("[data-scene-draw]").click()');
    await waitFor(() => evaluate('!document.querySelector("#drawButton").disabled && Boolean(document.querySelector("#cardGrid .battle-card"))'));
    await waitFor(async () => (await history()).some((id) => !previous.includes(id)));
    await evaluate(`(() => {
      document.querySelector('.duel-comparison-settings > summary')?.click();
      const choose = document.querySelector('.duel-standards button, .discussion-play .discussion-choices button');
      choose?.click();
      document.querySelector(".sales-practice > summary")?.click();
      const guide = document.querySelector('.duel-speaking-guide');
      if (guide) guide.open = true;
      document.querySelector('.metaphor-turn .discussion-choices button:nth-child(2), [data-duel-next], [data-sales-next]')?.click();
      document.querySelector('#cardGrid [data-generic-result-lock]:not(:disabled), #cardGrid [data-mobile-result-lock]:not(:disabled)')?.click();
    })()`);
    const before = await snapshot();
    const state = JSON.parse(before);
    if (!state.cards.length || (mode !== "item-survival" && state.phase !== "1") || !state.locks.some(([, pressed]) => pressed === "true")) problems.push(`${mode}: test could not observe cards, phase 1 and a locked card`);
    for (const [width, height] of [[561, 780], [844, 390], [320, 568]]) {
      await resize(width, height);
      await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
      if (await snapshot() !== before) problems.push(`${mode}: ${width}x${height} changed round cards, phase or history`);
      if (!await evaluate('document.querySelector("#cardGrid .battle-card").checkVisibility()')) problems.push(`${mode}: ${width}x${height} hid the active round`);
      if (await evaluate('document.documentElement.scrollWidth > innerWidth')) problems.push(`${mode}: ${width}x${height} overflowed the page`);
    }
  }
  return problems;
}
