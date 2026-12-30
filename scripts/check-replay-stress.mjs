import { checkExpeditionResults } from "./check-expedition-results.mjs";

// Real pointer events and unchanged replay assertions; vary navigation timing only.
export async function checkReplayStress({ cdp, evaluate, waitFor, origin }) {
  await cdp.call("Network.enable");
  await cdp.call("Network.setCacheDisabled", { cacheDisabled:true });
  for (const latency of [0, 100, 400]) {
    await cdp.call("Network.emulateNetworkConditions", { offline:false, latency,
      downloadThroughput:4000000, uploadThroughput:1000000 });
    // Each timing case is independent; the fixture otherwise exceeds the 15-pin cap.
    await evaluate("window.expeditionStressBeforeNavigation = true");
    await cdp.call("Page.navigate", {url:origin + "/website/play/item-survival/"});
    await waitFor(() => evaluate('!window.expeditionStressBeforeNavigation && document.readyState === "complete" && !!window.DebateVisionMobileApi'), 15000);
    await evaluate(`localStorage.removeItem("debatevision-draw-history");
      localStorage.removeItem("debatevision-draw-history-pinned"); sessionStorage.clear();`);
    console.log(`回放壓力測試：${latency}ms 導航延遲`);
    await checkExpeditionResults({cdp,evaluate,waitFor,origin});
  }
  console.log("回放壓力測試通過：三種導航時序 × 三尺寸 × 求生／組隊，無延遲點擊或失敗重試。");
}
