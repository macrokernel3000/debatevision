export async function checkHomeReturns({ cdp, evaluate, waitFor, origin }) {
  const problems = [];
  const modes = ["item-survival", "reality-summon", "sales-command", "metaphor-compass", "importance-duel", "where-am-i", "debate-board", "card-dictionary"];
  for (const width of [390, 1280]) {
    await cdp.call("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width <= 560 });
    await cdp.call("Page.navigate", { url: `${origin}/website/` });
    await waitFor(() => evaluate('document.readyState === "complete" && Boolean(window.DebateVisionMobileApi)'));
    if (width <= 560) {
      const point = await evaluate(`(() => {
        const button = document.querySelector('[data-mobile-nav="menu"]');
        const rect = button.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2,
          hit: document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)?.closest('[data-mobile-nav="menu"]') === button };
      })()`);
      if (!point.hit) problems.push("fresh mobile home menu is obscured");
      await cdp.call("Input.dispatchMouseEvent", { type: "mousePressed", x: point.x, y: point.y, button: "left", clickCount: 1 });
      await cdp.call("Input.dispatchMouseEvent", { type: "mouseReleased", x: point.x, y: point.y, button: "left", clickCount: 1 });
      if (!await evaluate(`document.querySelector('[data-mobile-nav="menu"]').getAttribute('aria-expanded') === 'true'
        && [...document.querySelectorAll('#activityMenu [data-menu-mode]')].filter(node => node.checkVisibility()).length === 8`)) problems.push("fresh mobile home menu did not expose eight activities");
    }
    for (const mode of modes) {
      await cdp.call("Page.navigate", { url: `${origin}/website/play/${mode}/` });
      await waitFor(() => evaluate('document.readyState === "complete" && Boolean(window.DebateVisionMobileApi)'));
      await evaluate('document.querySelector(".play-room-back").click()');
      await waitFor(() => evaluate(`location.pathname === '/website/' && location.search.includes('pick=${mode}') && document.readyState === 'complete' && Boolean(window.DebateVisionMobileApi)`));
      const healthy = await evaluate(`(() => {
        const cards = [...document.querySelectorAll(${JSON.stringify(width <= 560 ? "[data-mobile-home-mode]" : "#modeGrid [data-mode]")})];
        const board = document.querySelector('#debateBoardPanel');
        return cards.length === 8 && cards.every(card => card.checkVisibility())
          && !board.checkVisibility() && !document.querySelector('.startup-recovery')
          && ${width <= 560 ? "document.body.classList.contains('has-mobile-home')" : "document.body.dataset.desktopView === 'choose'"};
      })()`);
      if (!healthy) problems.push(`${width} ${mode}: activity menu did not return to eight visible activities without the old board`);
    }
  }
  return problems;
}
