import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
export async function checkSalesSetup({cdp,evaluate,waitFor,origin}) {
  async function press(selector) {
    const point=await evaluate(`(() => {
      const button=document.querySelector(${JSON.stringify(selector)});
      if(!button || button.disabled || !button.checkVisibility()) return null;
      button.scrollIntoView({block:"center",behavior:"instant"});
      const b=button.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
      return button.contains(document.elementFromPoint(x,y)) ? {x,y} : null;
    })()`);
    assert.ok(point,`按鈕無法點擊：${selector}`);
    await cdp.call("Input.dispatchMouseEvent",{type:"mousePressed",...point,button:"left",clickCount:1});
    await cdp.call("Input.dispatchMouseEvent",{type:"mouseReleased",...point,button:"left",clickCount:1});
  }
  await cdp.call("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  for(const width of [320,390,768,1280]) {
    await cdp.call("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:width<=560});
    await cdp.call("Page.navigate",{url:origin+"/website/play/sales-command/"});
    await waitFor(()=>evaluate('document.readyState==="complete" && Boolean(window.DEBATE_SALES_ROOM)'),15000);
    if(await evaluate('document.body.dataset.salesScreen!=="setup"')) await press('[data-sales-screen-link="setup"]');
    assert.equal(await evaluate('document.querySelectorAll(".play-room-intro,.play-room-kicker,.play-room-legacy").length'),0);
    for(const value of ["supply","story","target"]) {
      await press(`[data-scene-variant="${value}"]`);
      assert.equal(await evaluate('window.DebateVisionMobileApi.salesVariant'),value);
      assert.equal(await evaluate('document.querySelectorAll(".scene-choices [aria-pressed=true]").length'),1);
    }
    const count=()=>evaluate('Number(document.querySelector("[data-scene-count]").value)');
    const before=await count();
    await press('[data-scene-count-step="1"]');
    assert.equal(await count(),before+1);
    await press('[data-scene-count-step="-1"]');
    assert.equal(await count(),before);
    await press('[data-scene-variant="supply"]');
    await evaluate('document.querySelector(".illustrated-launch").scrollIntoView({block:"center",behavior:"instant"})');
    await waitFor(()=>evaluate('[...document.querySelectorAll(".sales-contract-art img")].every(img=>img.complete && img.naturalWidth>0)'));
    assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'),`${width}px設定頁溢出`);
    await mkdir("local/qa/sales-setup",{recursive:true});
    const shot=await cdp.call("Page.captureScreenshot",{format:"png"});
    await writeFile(`local/qa/sales-setup/${width}.png`,Buffer.from(shot.data,"base64"));
    await press('[data-scene-draw]');
    await waitFor(()=>evaluate('document.body.dataset.salesScreen==="round" && document.querySelector("#cardGrid .battle-card")'));
    assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'),`${width}px結果頁溢出`);
    console.log(`銷售任務票 ${width}px：三路切換、單一選中、數量增減、直接抽牌與無溢出通過。`);
  }
  return [];
}
