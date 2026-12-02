export async function checkStartupRecovery({ cdp, evaluate, waitFor, origin }) {
  const problems = [];
  await cdp.call("Network.enable");
  await cdp.call("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.call("Page.navigate", { url: `${origin}/website/` });
  await waitFor(() => evaluate('document.readyState === "complete" && Boolean(window.DebateVisionMobileApi)'));
  for (const width of [390, 1280]) {
    await cdp.call("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width <= 560 });
    for (const resource of ["data/generated/decks.js", "data/generated/modes.js", "js/app.js", "js/components/mode-shell.js", "styles/main.css"]) {
      const saved = await evaluate('localStorage.getItem("debatevision-draw-history")');
      const failureStart = cdp.exceptions.length;
      await cdp.call("Network.setBlockedURLs", { urls: [`*${resource}*`] });
      await cdp.call("Page.navigate", { url: `${origin}/website/play/item-survival/` });
      await waitFor(() => evaluate('document.querySelector(".startup-recovery")?.open'));
      const valid = await evaluate(`(() => {
        const dialog = document.querySelector('.startup-recovery');
        const button = dialog.querySelector('button');
        const rect = dialog.getBoundingClientRect();
        return dialog.getAttribute('role') === 'alertdialog' && dialog.contains(document.activeElement)
          && rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight
          && button.checkVisibility() && dialog.querySelector('a').pathname === '/website/'
          && localStorage.getItem('debatevision-draw-history') === ${JSON.stringify(saved)};
      })()`);
      if (!valid) problems.push(`${width} ${resource}: recovery controls, focus, frame or saved rounds incorrect`);
      await cdp.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      await cdp.call("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
      if (!await evaluate('document.querySelector(".startup-recovery").open')) problems.push(`${width} ${resource}: escape exposed broken controls`);
      // Only this deliberate failure window is excluded from the normal exception assertion.
      cdp.exceptions.splice(failureStart);
      await cdp.call("Network.setBlockedURLs", { urls: [] });
      await evaluate('document.querySelector(".startup-recovery button").click()');
      await waitFor(() => evaluate('document.readyState === "complete" && Boolean(window.DebateVisionMobileApi) && !document.querySelector(".startup-recovery")'));
      await evaluate('document.querySelector("[data-scene-draw]").click()');
      await waitFor(() => evaluate('!document.querySelector("#drawButton").disabled && Boolean(document.querySelector("#cardGrid .battle-card"))'));
      await waitFor(() => evaluate(`localStorage.getItem('debatevision-draw-history') !== ${JSON.stringify(saved)}`));
    }
    await cdp.call("Network.setBlockedURLs", { urls: [] });
    for (const destination of ["", "?destination=" + encodeURIComponent("無人島")]) {
      const path = `${origin}/website/island.html${destination}`;
      await cdp.call("Page.navigate", { url: path });
      await waitFor(() => evaluate('document.readyState === "complete"'));
      if (!await evaluate('!document.querySelector(".startup-recovery") && Boolean(document.querySelector("#island-directory button, #island-items button"))')) problems.push(`${width} island ${destination}: healthy island startup was blocked`);
      for (const resource of ["data/maps/wonder-island.js", "data/maps/wonder-island-tools.js", "js/standalone/exploration-island.js"]) {
        const failureStart = cdp.exceptions.length;
        await cdp.call("Network.setBlockedURLs", { urls: [`*${resource}*`] });
        await cdp.call("Page.navigate", { url: path });
        await waitFor(() => evaluate('document.querySelector(".startup-recovery")?.open'));
        if (!await evaluate('document.querySelector(".startup-recovery a").pathname === "/website/"')) problems.push(`${width} island ${resource}: activity-menu recovery link incorrect`);
        cdp.exceptions.splice(failureStart);
        await cdp.call("Network.setBlockedURLs", { urls: [] });
        await evaluate('document.querySelector(".startup-recovery button").click()');
        await waitFor(() => evaluate('document.readyState === "complete" && !document.querySelector(".startup-recovery")'));
        if (!await evaluate('Boolean(document.querySelector("#island-directory button, #island-items button"))')) problems.push(`${width} island ${resource}: retry did not rebuild island controls`);
      }
    }
  }
  const injection = await cdp.call("Page.addScriptToEvaluateOnNewDocument", { source: `
    window.addEventListener('load', () => { window.startupLoadSeen = true; });
    document.addEventListener('DOMContentLoaded', () => {
      const image = new Image(); image.hidden = true;
      image.src = new URL('startup-delayed-decoration.webp', location.href).href;
      document.body.append(image);
    }, { once: true });
  ` });
  try {
    await cdp.call("Fetch.enable", { patterns: [{ urlPattern: "*startup-delayed-decoration.webp*", requestStage: "Request" }] });
    for (const failCore of [false, true]) {
      const failureStart = cdp.exceptions.length;
      await cdp.call("Network.setBlockedURLs", { urls: failCore ? ["*data/generated/decks.js*"] : [] });
      await cdp.call("Page.navigate", { url: `${origin}/website/play/item-survival/` });
      await waitFor(() => evaluate(failCore ? 'document.querySelector(".startup-recovery")?.open' : 'document.readyState === "interactive" && Boolean(window.DebateVisionMobileApi)'));
      const state = await evaluate('({ beforeLoad: !window.startupLoadSeen && document.readyState === "interactive", dialog: Boolean(document.querySelector(".startup-recovery")?.open) })');
      if (!state.beforeLoad || state.dialog !== failCore) problems.push(`delayed decoration: ${failCore ? "failed" : "healthy"} startup waited for images or showed the wrong state`);
      if (failCore) cdp.exceptions.splice(failureStart);
    }
  } finally {
    await cdp.call("Fetch.disable");
    await cdp.call("Page.removeScriptToEvaluateOnNewDocument", { identifier: injection.identifier });
    await cdp.call("Network.setBlockedURLs", { urls: [] });
  }
  await cdp.call("Network.setCacheDisabled", { cacheDisabled: false });
  return problems;
}
