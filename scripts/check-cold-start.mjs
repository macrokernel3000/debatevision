export async function checkColdStart({ cdp, evaluate, waitFor, origin }) {
  await cdp.call("Network.enable");
  await cdp.call("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.call("Network.emulateNetworkConditions", { offline: false, latency: 100, downloadThroughput: 375000, uploadThroughput: 125000 });
  for (const width of [390, 1280]) {
    await cdp.call("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width === 390 });
    await cdp.call("Page.navigate", { url: origin + "/website/" });
    await waitFor(() => evaluate('Boolean(window.DebateVisionMobileApi) && document.querySelectorAll("#mobileHomeGrid > *, #modeGrid > *").length >= 8'), 60000);
    const readyMs = await evaluate("Math.round(performance.now())");
    await waitFor(() => evaluate('document.readyState === "complete"'), 60000);
    const logo = await evaluate('(() => { const image = document.querySelector(".brand-logo"); const resource = performance.getEntriesByType("resource").find(r => r.name === image.currentSrc); return {loaded:image.complete && image.naturalWidth > 0,bytes:resource?.transferSize}; })()');
    if (!logo.loaded || !logo.bytes || logo.bytes > 32768) throw new Error("首頁Logo缺圖或超過32KB載入預算");
    console.log(JSON.stringify(await evaluate(`(() => {
      const resources = performance.getEntriesByType("resource");
      const nav = performance.getEntriesByType("navigation")[0];
      return {width:${width},readyMs:${readyMs},domMs:Math.round(nav.domContentLoadedEventEnd),loadMs:Math.round(nav.loadEventEnd),
        requests:resources.length,bytes:resources.reduce((n,r)=>n+r.transferSize,0),
        paint:performance.getEntriesByType("paint").map(r=>({name:r.name,ms:Math.round(r.startTime)})),
        largest:resources.sort((a,b)=>b.transferSize-a.transferSize).slice(0,12).map(r=>({url:r.name,bytes:r.transferSize,ms:Math.round(r.duration)}))};
    })()`)));
  }
  return [];
}
