import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const source=readFileSync(new URL("../website/js/services/mission-images.js",import.meta.url),"utf8");
function fixture(fails=()=>false,decode=()=>Promise.resolve()) {
  const requests=[],timers=new Map(); let serial=0;
  class Image {
    set src(value) {
      this.url=new URL(value,"https://example.test/website/").href;
      requests.push(this.url);
      queueMicrotask(()=>fails(this.url)?this.onerror?.():this.onload?.());
    }
    get src(){return this.url;}
    decode(){return decode();}
  }
  const window={};
  vm.runInNewContext(source,{window,Image,URL,document:{baseURI:"https://example.test/website/"},
    setTimeout(fn,ms){assert.ok(ms>0 && ms<=10000); const id=++serial;timers.set(id,fn);return id;},
    clearTimeout(id){timers.delete(id);}});
  return {service:window.DebateVisionMissionImages.create(card=>card.image),requests,timers};
}
const card={image:"../assets/icons/missions/missions_01.webp"};
const cached=fixture();
cached.service.warm([card,card]);
assert.equal(await cached.service.prepare([card]),true);
assert.equal(cached.requests.length,1,"重複預載應共用同一請求");
assert.equal(cached.timers.size,0,"成功載入後未清掉逾時計時器");
const fallback=fixture(url=>url.includes("/book/"));
assert.equal(await fallback.service.prepare([card]),true,"預覽失敗後應可使用原圖");
assert.equal(fallback.requests.length,2);
const broken=fixture(()=>true);
assert.equal(await broken.service.prepare([card]),false,"兩張圖皆失敗時應結束等待");
assert.equal(broken.timers.size,0);
const stalled=fixture(()=>false,()=>new Promise(()=>{}));
const pending=stalled.service.prepare([card]);
for(const expire of stalled.timers.values()) expire();
assert.equal(await pending,false,"解碼不回應時不得永久等待");
console.log("任務圖快取通過：重複請求合併、原圖回退、載入失敗及有界解碼等待。");
