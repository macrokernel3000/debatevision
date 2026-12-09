import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
export async function checkBrandPreview({cdp,evaluate,waitFor,origin}) {
  const ready = () => evaluate('document.readyState === "complete" && Boolean(window.DebateVisionMobileApi)');
  async function go(path) {
    await cdp.call("Page.navigate", {url:origin+path});
    await waitFor(ready,15000);
  }
  async function home() {
    await waitFor(() => evaluate('location.pathname === "/website/" && !location.search && document.readyState === "complete" && Boolean(window.DebateVisionMobileApi)'),15000);
    assert.equal(await evaluate('document.querySelectorAll(innerWidth<=560 ? "#mobileHomeGrid > *" : "#modeGrid > *").length'),8);
  }
  await cdp.call("Emulation.setEmulatedMedia", {features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  for(const width of [390,561,768,1592]) {
    await cdp.call("Emulation.setDeviceMetricsOverride", {width,height:900,deviceScaleFactor:1,mobile:width<=560});
    await go("/");
    assert.equal(await evaluate("location.pathname"), "/", "根首頁應直接顯示活動選單");
    assert.equal(await evaluate('document.querySelectorAll(innerWidth<=560 ? "#mobileHomeGrid > *" : "#modeGrid > *").length'), 8);
    assert.equal(await evaluate('document.querySelector("#tabletopStart").pathname'), "/website/play/item-survival/");
    assert.ok(await evaluate('document.querySelector(".brand-logo").naturalWidth > 0'), "根首頁 Logo 未載入");
    await go("/website/play/reality-summon/");
    const point=await evaluate(`(() => {
      const link=document.querySelector("a.brand-lockup"),box=link.getBoundingClientRect();
      const x=box.left+box.width/2,y=box.top+box.height/2;
      return {x,y,hit:document.elementFromPoint(x,y)?.closest("a.brand-lockup")===link};
    })()`);
    assert.ok(point.hit,"品牌連結被其他元素遮住");
    await cdp.call("Input.dispatchMouseEvent",{type:"mousePressed",x:point.x,y:point.y,button:"left",clickCount:1});
    await cdp.call("Input.dispatchMouseEvent",{type:"mouseReleased",x:point.x,y:point.y,button:"left",clickCount:1});
    await home();
    await go("/website/?mode=card-dictionary");
    await evaluate('document.querySelector("a.brand-lockup").focus()');
    await cdp.call("Input.dispatchKeyEvent",{type:"keyDown",key:"Enter",windowsVirtualKeyCode:13});
    await cdp.call("Input.dispatchKeyEvent",{type:"keyUp",key:"Enter",windowsVirtualKeyCode:13});
    await home();
    assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'),`${width}px：首頁水平溢出`);
    if(width>560) {
      const modes=await evaluate('window.DEBATE_MODES.map(mode=>mode.id)');
      for(const mode of modes) {
        await evaluate(`document.querySelector('[data-mode="${mode}"]').click()`);
        await waitFor(()=>evaluate('document.querySelector(".scene-preview-image")?.complete && document.querySelector(".scene-preview-image")?.naturalWidth>0'));
        assert.ok(await evaluate(`(() => {
          const image=document.querySelector(".scene-preview-image"),a=image.getBoundingClientRect(),b=document.querySelector("#scenePreview").getBoundingClientRect();
          return a.left<b.left-12 && a.top<b.top-12 && a.right>b.right+12 && a.bottom>b.bottom+12 && getComputedStyle(image).objectFit==="cover" && document.documentElement.scrollWidth<=innerWidth;
        })()`),`${mode} ${width}px：圖片邊緣未裁到外框外或版面溢出`);
      }
      await evaluate('document.querySelector(\'[data-mode="reality-summon"]\').click()');
      await waitFor(()=>evaluate('document.querySelector(".scene-preview-image").complete'));
    }
    if(width===390 || width===1592) {
      await new Promise(resolve=>setTimeout(resolve,400));
      await mkdir("local/qa/brand-preview",{recursive:true});
      const shot=await cdp.call("Page.captureScreenshot",{format:"png"});
      await writeFile(`local/qa/brand-preview/${width}.png`,Buffer.from(shot.data,"base64"));
    }
    console.log(`品牌首頁連結 ${width}px：實際點擊、Enter返回與八活動入口通過；${width>560?"八張預覽圖外框裁切通過":"手機版無水平溢出"}。`);
  }
  return [];
}
