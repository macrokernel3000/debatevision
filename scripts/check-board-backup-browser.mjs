import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";

export async function checkBoardBackup({ cdp, evaluate, waitFor, origin }) {
  const prefix = "debatevision:debate-board:match:";
  const click = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
  const count = () => evaluate('Object.keys(localStorage).filter(key => key.startsWith(' + JSON.stringify(prefix) + ')).length');
  const message = () => evaluate('document.querySelector(".board-backup [role=status]").textContent');
  async function choose(value) {
    await click("[data-board-import]");
    await evaluate('(() => {const file = document.querySelector(".board-backup input"); const transfer = new DataTransfer(); transfer.items.add(new File([' + JSON.stringify(value) + '], "matches.json", {type:"application/json"})); file.files = transfer.files; file.dispatchEvent(new Event("change"));})()');
    await waitFor(async () => (await message()).length > 0 && !await evaluate('document.querySelector(".board-backup [data-board-preview]").hidden'));
  }
  await cdp.call("Page.navigate", { url: origin + "/website/play/debate-board/" });
  await waitFor(() => evaluate('document.readyState === "complete" && Boolean(document.querySelector(".board-backup"))'));
  await cdp.call("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await evaluate("delete window.DEBATE_BOARD_ARCHIVE");
  await click("[data-forum-next]");
  await click("[data-forum-next]");
  await waitFor(async () => await count() === 1);
  assert.equal(await count(), 1);
  const pinned = () => evaluate('document.querySelector("[data-forum-pin]").getAttribute("aria-pressed") === "true"');
  await click("[data-forum-pin]");
  await waitFor(pinned);
  await evaluate('window.originalBoardUrl = URL.createObjectURL; window.originalBoardDownload = HTMLAnchorElement.prototype.click; URL.createObjectURL = blob => {window.boardBackupBlob=blob;return window.originalBoardUrl(blob)}; HTMLAnchorElement.prototype.click = function(){window.boardBackupName=this.download}; document.querySelector(".board-backup").open=true;');
  try {
    await click("[data-board-export]");
    const exported = JSON.parse(await evaluate("window.boardBackupBlob.text()", true));
    assert.equal(exported.schemaVersion, 2);
    assert.equal(exported.matches.length, 1);
    assert.deepEqual(exported.pinnedMatches, exported.matches);
    assert.equal(await evaluate("window.boardBackupName"), "debate-board-matches.json");
    await click("[data-forum-pin]");
    await waitFor(async () => !await pinned());
    await click("[data-forum-list=pinned]");
    assert.equal(await evaluate('document.querySelector("[data-forum-archive] select").disabled'), true);
    await choose(JSON.stringify(exported));
    assert.ok((await message()).includes("釘選新增 1"));
    await click("[data-board-merge]");
    await waitFor(async () => (await message()).includes("新增釘選 1"));
    assert.equal(await count(), 1);
    assert.equal(await pinned(), true);
    assert.equal(await evaluate('document.querySelector("[data-forum-archive] select").options.length'), 2);
    await evaluate('(()=>{const select=document.querySelector("[data-forum-archive] select");select.selectedIndex=1;select.dispatchEvent(new Event("change"));})()');
    assert.equal(await evaluate('document.querySelector("[data-forum-saved]").textContent'), "已儲存的完場紀錄");
    await click("[data-forum-list=recent]");
    const fresh = id => ({ ...exported.matches[0], id, topic: "<b>備份測試</b>" });
    const backup = records => JSON.stringify({ schemaVersion: 1, kind: "debate-board-matches", matches: records });
    await choose(backup([exported.matches[0], fresh("import-a"), fresh("import-b")]));
    assert.ok((await message()).includes("重複 1"));
    assert.equal(await count(), 1);
    await click("[data-board-cancel]");
    assert.equal(await count(), 1);
    await choose(backup([fresh("import-a"), fresh("import-b")]));
    await click("[data-board-merge]");
    await waitFor(async () => (await message()).includes("已加入 2"));
    assert.equal(await count(), 3);
    assert.equal(await evaluate('document.querySelector("[data-forum-archive] select").options.length'), 4);
    await evaluate('(()=>{const select=document.querySelector("[data-forum-archive] select");select.value=' + JSON.stringify(prefix + "import-a") + ';select.dispatchEvent(new Event("change"));})()');
    assert.equal(await evaluate('document.querySelector("[data-forum-topic]").textContent'), "<b>備份測試</b>");
    assert.equal(await evaluate('Boolean(document.querySelector("[data-forum-topic] b"))'), false);
    await choose(backup([fresh("stale")]));
    await evaluate('localStorage.setItem(' + JSON.stringify(prefix + "peer") + ',' + JSON.stringify(JSON.stringify(fresh("peer"))) + ')');
    await click("[data-board-merge]");
    await waitFor(async () => (await message()).includes("其他分頁"));
    assert.equal(await count(), 4);
    await choose(backup([fresh("rollback-first"), fresh("rollback-second")]));
    await evaluate('window.boardStorageWrite=Storage.prototype.setItem; Storage.prototype.setItem=function(key,value){if(key===' + JSON.stringify(prefix + "rollback-second") + ')throw new DOMException("測試", "QuotaExceededError");return window.boardStorageWrite.call(this,key,value)}');
    await click("[data-board-merge]");
    await waitFor(async () => (await message()).includes("匯入未完成"));
    assert.equal(await count(), 4);
    await evaluate("Storage.prototype.setItem=window.boardStorageWrite");
    await choose(backup([fresh("rollback-first"), fresh("rollback-second")]));
    await click("[data-board-merge]");
    await waitFor(async () => (await message()).includes("已加入 2"));
    assert.equal(await count(), 6);
    await click("[data-forum-rematch]");
    await evaluate('void navigator.locks.request("debatevision-board-archive",()=>new Promise(resolve=>{window.releaseBoardArchive=resolve}))');
    await waitFor(() => evaluate('typeof window.releaseBoardArchive === "function"'));
    await click("[data-forum-next]");
    await click("[data-forum-next]");
    await waitFor(() => evaluate('document.querySelector("[data-forum-saved]").textContent.includes("正在儲存")'));
    await evaluate('(()=>{const select=document.querySelector("[data-forum-archive] select");select.value=' + JSON.stringify(prefix + "import-a") + ';select.dispatchEvent(new Event("change"));window.releaseBoardArchive();})()');
    await waitFor(async () => await count() === 7);
    assert.equal(await evaluate('document.querySelector("[data-forum-topic]").textContent'), "<b>備份測試</b>");
    assert.equal(await evaluate('document.querySelector("[data-forum-archive] select").value'), prefix + "import-a");
    for (const width of [390, 1280]) {
      await cdp.call("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width <= 560 });
      await evaluate('document.querySelector(".board-backup").scrollIntoView({block:"start",behavior:"instant"})');
      assert.equal(await evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth"), false);
      await mkdir(new URL("../local/qa/", import.meta.url), { recursive: true });
      const screenshot = await cdp.call("Page.captureScreenshot", { format: "png" });
      await writeFile(new URL("../local/qa/board-backup-" + width + ".png", import.meta.url), Buffer.from(screenshot.data, "base64"));
    }
    console.log("黑板備份畫面通過：釘選、取消、釘選單獨匯回、新舊備份、預覽取消、去重合併、回顧同步、純文字、跨頁失效、部分寫入回復與兩尺寸版面。");
    return [];
  } finally {
    await evaluate('window.releaseBoardArchive?.();if(window.originalBoardUrl)URL.createObjectURL=window.originalBoardUrl;if(window.originalBoardDownload)HTMLAnchorElement.prototype.click=window.originalBoardDownload;if(window.boardStorageWrite)Storage.prototype.setItem=window.boardStorageWrite');
  }
}
