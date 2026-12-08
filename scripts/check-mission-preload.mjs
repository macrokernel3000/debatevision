import assert from "node:assert/strict";
export async function checkMissionPreload({cdp,evaluate,waitFor,origin}) {
  async function press(selector) {
    const point=await evaluate(`(() => { const button=document.querySelector(${JSON.stringify(selector)}); button.scrollIntoView({block:"center",behavior:"instant"}); const b=button.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2; return !button.disabled && button.contains(document.elementFromPoint(x,y)) ? {x,y} : null; })()`);
    assert.ok(point,`無法點擊：${selector}`);
    await cdp.call("Input.dispatchMouseEvent",{type:"mousePressed",...point,button:"left",clickCount:1});
    await cdp.call("Input.dispatchMouseEvent",{type:"mouseReleased",...point,button:"left",clickCount:1});
  }
  await cdp.call("Network.enable");
  await cdp.call("Network.emulateNetworkConditions",{offline:false,latency:100,downloadThroughput:375000,uploadThroughput:125000});
  await cdp.call("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"no-preference"}]});
  await cdp.call("Page.addScriptToEvaluateOnNewDocument",{source:`(() => {
    window.missionDecoded = new Set(); window.missionDecodeQueue = []; window.missionFrames = [];
    window.holdMissionDecode = location.search.includes("hold-decode");
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function() {
      const image=this;
      return decode.call(this).then(value => {
        if(!image.src.includes("/icons/missions/")) return value;
        return new Promise(resolve => {
          const done=()=>{ window.missionDecoded.add(image.src); resolve(value); };
          if(window.holdMissionDecode) window.missionDecodeQueue.push(done); else done();
        });
      });
    };
    const animate=Element.prototype.animate;
    Element.prototype.animate=function(...args) {
      if(this.classList.contains("summon-page-leaf")) window.missionFrames.push({
        missing:[...this.querySelectorAll("img")].filter(image=>!image.complete || !image.naturalWidth || !window.missionDecoded.has(image.src)).map(image=>image.src)
      });
      return animate.apply(this,args);
    };
  })()`});
  for(const width of [390,1280]) {
    await cdp.call("Page.navigate",{url:origin+"/website/activities/reality-summon/"});
    await waitFor(()=>evaluate('location.pathname==="/website/activities/reality-summon/" && document.readyState==="complete"'),15000);
    await evaluate('localStorage.clear(); sessionStorage.clear()');
    await cdp.call("Network.clearBrowserCache");
    await cdp.call("Emulation.setDeviceMetricsOverride",{width,height:844,deviceScaleFactor:1,mobile:width===390});
    await cdp.call("Page.navigate",{url:origin+"/website/play/reality-summon/"+(width===390?"?hold-decode=1":"")});
    await waitFor(()=>evaluate('document.body?.dataset.summonReady==="true"'),20000);
    const total=await evaluate('new Set(window.DebateVisionMobileApi.summonMissions.map(window.DebateVisionMobileApi.summonCardImage).filter(Boolean)).size');
    if(width===1280) {
      await waitFor(()=>evaluate(`window.missionDecoded.size>=${total}`),15000);
      assert.ok(await evaluate('performance.getEntriesByType("resource").some(r=>r.name.includes("/icons/missions/book/"))'),"進頁後未主動預載圖片");
    }
    await press('[data-summon-random]');
    if(width===390) {
      await waitFor(()=>evaluate(`window.missionDecodeQueue.length>=${total}`),15000);
      assert.equal(await evaluate('window.missionFrames.length'),0,"解碼完成前已開始翻頁");
      assert.ok(await evaluate('document.querySelector("[data-summon-random]").disabled && document.querySelector("[data-summon-random]").dataset.preparing==="true"'));
      await press('[data-summon-page-link="mission"]');
      assert.ok(await evaluate('!document.querySelector("[data-summon-random]").disabled && !document.querySelector("[data-summon-random]").hasAttribute("data-preparing")'),"取消準備後按鈕未恢復");
      await press('[data-summon-random]');
      await evaluate('window.holdMissionDecode=false; window.missionDecodeQueue.splice(0).forEach(done=>done())');
    }
    await waitFor(()=>evaluate('document.body.dataset.summonPage==="result" && !document.querySelector("#tabletopPlay").hidden'),15000);
    const frames=await evaluate('window.missionFrames');
    assert.ok(frames.length>=4,"未實際執行隨機翻頁動畫");
    assert.deepEqual(frames.flatMap(frame=>frame.missing),[],"首次動畫出現尚未準備好的圖片");
    await waitFor(()=>evaluate('(JSON.parse(localStorage.getItem("debatevision-draw-history") || "{}")["reality-summon"] || []).length===1'));
    console.log(`任務圖預載 ${width}px：${total}張、冷快取／限速，翻頁${frames.length}次均已有圖片${width===390?"，解碼等待驗證通過":"，進頁背景預載驗證通過"}。`);
  }
  return [];
}
