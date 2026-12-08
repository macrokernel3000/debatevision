import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";

export async function checkCompassScene({cdp,evaluate,waitFor,origin}) {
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
  const noOverflow=async width=>assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'),`${width}px畫面溢出`);
  async function screenshot(name,selector) {
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:"center",behavior:"instant"})`);
    const shot=await cdp.call("Page.captureScreenshot",{format:"png"});
    await writeFile(`local/qa/compass-scene/${name}.png`,Buffer.from(shot.data,"base64"));
  }
  await mkdir("local/qa/compass-scene",{recursive:true});
  await cdp.call("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  for(const width of [320,390,768,1280]) {
    await cdp.call("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:width<=560});
    await cdp.call("Page.navigate",{url:origin+"/website/play/metaphor-compass/"});
    await waitFor(()=>evaluate('document.readyState==="complete" && Boolean(window.DEBATE_DISCUSSION_ROOM)'),15000);
    await press('[data-discussion-link="setup"]');
    for(const value of ["abstract","concrete"]) {
      await press(`[data-scene-variant="${value}"]`);
      assert.equal(await evaluate('window.DebateVisionMobileApi.metaphorVariant'),value);
    }
    await waitFor(()=>evaluate('[...document.querySelectorAll(".compass-route-art img")].every(img=>img.complete && img.naturalWidth>0)'));
    await noOverflow(width);
    await screenshot(`${width}-setup`,".illustrated-launch");
    await press('[data-scene-draw]');
    await waitFor(()=>evaluate('document.body.dataset.discussionScreen==="round" && Boolean(document.querySelector(".metaphor-observatory"))'));
    await waitFor(()=>evaluate('[...document.querySelectorAll(".metaphor-cards .card-art img")].every(img=>img.complete && img.naturalWidth>0)'));
    await noOverflow(width);
    assert.ok(await evaluate('document.querySelector(".round-result").getBoundingClientRect().bottom <= document.querySelector(".discussion-desk").getBoundingClientRect().top + 1'),`${width}px應先顯示完整抽選結果再顯示建議`);
    await screenshot(`${width}-drawn`,".metaphor-observatory");
    await press('.metaphor-artifact-read');
    assert.ok(await evaluate('document.querySelector(".metaphor-card-note").textContent.trim().length>0'));
    const directions=[];
    for(const slot of [1,2,0]) {
      await press(`.metaphor-turn .discussion-choices button:nth-child(${slot+1})`);
      assert.equal(await evaluate('Number(document.querySelector(".discussion-desk").dataset.metaphorPhase)'),slot);
      directions.push(await evaluate('getComputedStyle(document.querySelector(".metaphor-needle")).transform'));
      await noOverflow(width);
    }
    assert.equal(new Set(directions).size,3,"三個步驟應指向不同羅盤方位");
    await screenshot(`${width}-compass`,".metaphor-turn");
    for(let i=0;i<3;i++) await press('[data-metaphor-next]');
    await waitFor(()=>evaluate('document.querySelector(".discussion-desk").dataset.metaphorPhase==="3"'));
    await noOverflow(width);
    await press('[data-metaphor-new]');
    await waitFor(()=>evaluate('document.querySelector(".discussion-desk").dataset.metaphorPhase==="0"'));
    console.log(`隱喻羅盤 ${width}px：圖像模式切換、羅盤抽選、牌義、三方位操作、完成／再抽與無溢出通過。`);
  }
  return [];
}
