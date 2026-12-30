(() => {
  const panel = document.querySelector("#debateBoardPanel .forum-journey");
  if (!panel) return;
  const root = document.createElement("details");
  root.className = "board-backup";
  root.innerHTML = '<summary>備份完場紀錄</summary><div><button type="button" data-board-export>匯出最近與釘選</button><button type="button" data-board-import>匯入紀錄</button><input type="file" accept=".json,application/json" hidden><p role="status"></p><div data-board-preview hidden><button type="button" data-board-merge>合併匯入</button><button type="button" data-board-cancel>取消</button></div></div>';
  panel.append(root);
  const file = root.querySelector("input");
  const status = root.querySelector("[role=status]");
  const actions = root.querySelector("[data-board-preview]");
  let plan;
  let request = 0;
  const service = () => window.DEBATE_BOARD_ARCHIVE.create();
  root.addEventListener("click", async event => {
    if (event.target.closest("[data-board-export]")) {
      try {
        const blob = new Blob([service().exportText()], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url; link.download = "debate-board-matches.json"; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        status.textContent = "已產生備份檔，只包含已儲存的完場紀錄。";
      } catch (error) { status.textContent = "無法匯出：" + error.message; }
    } else if (event.target.closest("[data-board-import]")) {
      request++; plan = null; actions.hidden = true; file.value = ""; file.click();
    } else if (event.target.closest("[data-board-cancel]")) {
      request++; plan = null; actions.hidden = true; status.textContent = "已取消，原紀錄保留。";
    } else if (event.target.closest("[data-board-merge]") && plan) {
      const current = plan; plan = null; actions.hidden = true;
      try {
        await service().merge(current);
        status.textContent = "已加入 " + current.added.length + " 場，新增釘選 " + current.pins.added.length + " 場。原紀錄保留。";
        window.dispatchEvent(new Event("debatevision:board-archive-changed"));
      } catch (error) { status.textContent = "匯入未完成，原紀錄保留。" + error.message; }
    }
  });
  file.addEventListener("change", async () => {
    const current = ++request;
    plan = null; actions.hidden = true;
    const selected = file.files[0];
    if (!selected) return;
    try {
      if (selected.size > 262144) throw new Error("備份超過 256 KB。");
      const raw = await selected.text();
      if (current !== request) return;
      plan = service().preview(raw);
      const describe = batch => "新增 " + batch.added.length + " 場，重複 " + batch.duplicates + " 場，容量不足略過 " + batch.full + " 場。";
      status.textContent = "最近紀錄" + describe(plan) + "釘選" + describe(plan.pins) + "原紀錄保留。";
      actions.hidden = !plan.added.length && !plan.pins.added.length;
    } catch (error) { if (current === request) status.textContent = error.message; }
  });
})();
