(() => {
  function create({ container, historyService, cardLabel, replay = true }) {
    let renderedScope;
    let importMessage = "";
    let preview = null;
    let fileRequest = 0;
    let historyPage = "recent";
    let managementOpen = false;
    if (container) historyService.watch(() => {
      if (renderedScope) render(renderedScope);
    });

    function roundTitle(roundNumber) {
      return `第${roundNumber}場`;
    }

    function variantLabel(value) {
      return String(value || "").replace(/^人生版/, "具體版");
    }

    function textMarkup(value) {
      return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
    }

    function summary(entry) {
      const result = entry.meta?.sessionResult;
      const salesSlot = entry.meta?.salesProductSlot ?? (result?.kind === "sales" ? result.productSlot : undefined);
      if (Number.isInteger(salesSlot)) {
        const product = entry.cards.filter((card) => card.deckId === "items")[salesSlot];
        return product ? `主推商品 · ${product.name}` : "";
      }
      if (result?.version !== 1) return "";
      if (result.kind === "expedition") {
        const item = window.DEBATE_HISTORY_REPLAY.expeditionEquipment(entry, result);
        return item ? `${result.team === null ? "求生出發" : "第 " + result.team + " 組出發"} · ${item.name}` : "";
      }
      if (result.kind === "metaphor") return result.condition ? "命題完成 · " + result.condition : "命題完成";
      if (result.kind === "inference") {
        const outcome = { solved: "成功破案", exhausted: "三猜未破案", revealed: "主持人揭曉" }[result.outcome];
        const answers = result.questions ? `已記錄 ${result.questions} 筆回答` : "未記錄回答";
        return outcome ? `${result.challenge ? "挑戰 · " : ""}${outcome} · ${answers}` : "";
      }
      if (result.kind === "duel") {
        const winner = { red: "紅角勝出", blue: "藍角勝出", "more-reasons": "暫不分勝負" }[result.verdict];
        return winner ? `對決完成 · ${winner} · ${result.context || "自由比較"} · ${result.aspect}` : "";
      }
      if (result.kind !== "summon") return "";
      const role = Number.isInteger(result.proposalSlot) && entry.cards.filter((card) => card.deckId !== "missions")[result.proposalSlot];
      return role ? `召喚完成 · 標記角色 ${role.name}` : "召喚完成";
    }

    function render(scope) {
      if (!container) return;
      managementOpen = container.querySelector(".history-management")?.open ?? managementOpen;
      if (renderedScope !== scope) {
        historyPage = "recent";
        importMessage = "";
        preview = null;
        fileRequest++;
        managementOpen = false;
      }
      renderedScope = scope;
      const compact = scope === "sales-command" && document.body.dataset.playMode === "sales-command";
      container.classList.toggle("sales-history-compact", compact);
      const cardMarkup = (card) => {
        const display = scope === "sales-command" && card.deckId === "concepts" && card.name === "無概念"
          ? { ...card, name: "自由創作" } : card;
        const label = textMarkup(cardLabel(display));
        return compact ? `<span data-history-deck="${textMarkup(display.deckId)}" title="${label}">${textMarkup(display.name)}</span>` : `<span>${label}</span>`;
      };
      const entries = historyService.entries(scope);
      const pinnedEntries = historyService.pinnedEntries(scope);
      const pinnedKeys = new Set(pinnedEntries.map(historyService.entryKey));
      const entryMarkup = (entry, index, { pinned = false } = {}) => {
        const roundNumber = Number(entry.roundNumber) || entries.length - index;
        const key = historyService.entryKey(entry);
        const isPinned = pinnedKeys.has(key);
        return `
          <article class="history-item${pinned ? " is-pinned" : ""}" data-history-key="${key}" ${replay ? `${pinned ? `data-pinned-history-index="${index}"` : `data-history-index="${index}"`} role="button" tabindex="0" aria-label="查看${roundTitle(roundNumber)}紀錄"` : ""}>
            <div class="history-item-head">
              ${compact ? "" : `<strong>${roundTitle(roundNumber)}</strong>`}
              <div class="history-item-meta">
                ${!compact && entry.variant ? `<span>${textMarkup(variantLabel(entry.variant))}</span>` : ""}
                ${pinned ? `<button class="history-pin is-selected" type="button" data-pinned-unpin-index="${index}" aria-label="取消釘選${roundTitle(roundNumber)}" title="取消釘選">📌</button>` : `<button class="history-pin${isPinned ? " is-selected" : ""}" type="button" data-history-pin-index="${index}" aria-label="${isPinned ? "取消釘選" : "釘選"}${roundTitle(roundNumber)}" title="${isPinned ? "取消釘選" : "釘選"}">📌</button>`}
              </div>
            </div>
            <div class="history-card-list">
              ${entry.cards.map(cardMarkup).join("")}
            </div>
          </article>
        `;
      };

      container.innerHTML = `
        <div class="history-toolbar">
          <button type="button" data-history-export>匯出紀錄</button>
          <button type="button" data-history-import>匯入紀錄</button>
          <input type="file" accept=".json,application/json" data-history-file hidden>
          <button type="button" data-history-clear>清除紀錄</button>
          <span class="history-toolbar-hint" role="status"${historyService.storageUnavailable ? "" : " hidden"}>${historyService.storageUnavailable ? "無法儲存，離開前請匯出紀錄。" : ""}</span>
          <div class="history-import-preview" data-history-preview hidden>
            <span data-history-import-message role="status" aria-live="polite"></span>
            <span data-history-import-actions hidden><button type="button" data-history-confirm>確認合併</button> <button type="button" data-history-cancel>取消</button></span>
          </div>
        </div>
        ${compact ? `<div class="sales-history-tabs" role="tablist" aria-label="紀錄頁面"><button type="button" role="tab" id="sales-history-recent-tab" data-history-page="recent" aria-controls="sales-history-recent">最近紀錄 <span>${entries.length}</span></button><button type="button" role="tab" id="sales-history-pinned-tab" data-history-page="pinned" aria-controls="sales-history-pinned">釘選紀錄 <span>${pinnedEntries.length}</span></button></div>` : ""}
        <div class="history-column history-recent-column" ${compact ? 'id="sales-history-recent" role="tabpanel" aria-labelledby="sales-history-recent-tab"' : ""}>
          <div class="history-column-head"><h3>最近 20 場</h3><span>${entries.length} / 20</span></div>
          <div class="history-list">
            ${entries.length ? entries.map((entry, index) => entryMarkup(entry, index)).join("") : `<div class="history-empty">尚無紀錄</div>`}
          </div>
        </div>
        <div class="history-column history-pinned-column" ${compact ? 'id="sales-history-pinned" role="tabpanel" aria-labelledby="sales-history-pinned-tab"' : ""}>
          <div class="history-column-head"><h3>釘選紀錄</h3><span>${pinnedEntries.length} / ${historyService.pinnedLimit}</span></div>
          <div class="history-list">
            ${pinnedEntries.length ? pinnedEntries.map((entry, index) => entryMarkup(entry, index, { pinned: true })).join("") : `<div class="history-empty">尚無釘選紀錄</div>`}
          </div>
        </div>
      `;
      if (document.body.dataset.playMode && document.body.dataset.playMode !== "debate-board") {
        const management = document.createElement("details");
        management.className = "history-management";
        management.open = managementOpen || historyService.storageUnavailable || Boolean(importMessage);
        const label = document.createElement("summary");
        label.textContent = "管理紀錄";
        const toolbar = container.querySelector(".history-toolbar");
        container.append(toolbar.querySelector(".history-toolbar-hint"));
        management.append(label, toolbar);
        container.append(management);
      }
      if (compact) {
        const tabs = [...container.querySelectorAll("[data-history-page]")];
        function selectPage(page) {
          historyPage = page;
          for (const tab of tabs) {
            const selected = tab.dataset.historyPage === page;
            tab.setAttribute("aria-selected", String(selected));
            tab.tabIndex = selected ? 0 : -1;
            container.querySelector(`#${tab.getAttribute("aria-controls")}`).hidden = !selected;
          }
        }
        for (const tab of tabs) tab.addEventListener("click", () => selectPage(tab.dataset.historyPage));
        container.querySelector(".sales-history-tabs").addEventListener("keydown", event => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === "Home" ? tabs[0] : event.key === "End" ? tabs[1] : tabs.find(tab => tab.dataset.historyPage !== historyPage);
          next.click(); next.focus({preventScroll:true});
        });
        selectPage(historyPage);
        for (const pin of container.querySelectorAll(".history-pin")) pin.addEventListener("keydown", event => {
          if (event.key === "Enter" || event.key === " ") event.stopPropagation();
        });
      }
      const displayedEntries = [...entries, ...pinnedEntries];
      container.querySelectorAll(".history-item").forEach((item, index) => {
        const label = summary(displayedEntries[index]);
        if (!label) return;
        const line = document.createElement("p");
        line.className = "history-outcome";
        line.textContent = label;
        item.append(line);
        if (replay) item.setAttribute("aria-label", item.getAttribute("aria-label") + "，" + label);
      });
      const fileInput = container.querySelector("[data-history-file]");
      const importButton = container.querySelector("[data-history-import]");
      function showPreview() {
        if (importMessage) {
          const management = container.querySelector(".history-management");
          if (management) management.open = true;
        }
        container.querySelector("[data-history-preview]").hidden = !importMessage;
        container.querySelector("[data-history-import-message]").textContent = importMessage;
        container.querySelector("[data-history-import-actions]").hidden = !preview;
      }
      showPreview();
      importButton.addEventListener("click", () => fileInput.click());
      fileInput.addEventListener("change", async () => {
        const file = fileInput.files[0];
        if (!file) return;
        const request = ++fileRequest;
        fileInput.value = "";
        preview = null;
        importMessage = "正在讀取備份…";
        showPreview();
        try {
          const data = await window.DEBATE_HISTORY_IMPORT.readFile(file, scope);
          if (fileRequest !== request) return;
          const { plan, revision } = historyService.previewImport(scope, data);
          const counts = plan.map(({ add, duplicates, full, limit }, i) => {
            return `${i ? "釘選" : "最近"}（上限 ${limit}）新增 ${add.length} 筆、重複 ${duplicates} 筆、容量不足略過 ${full} 筆。`;
          });
          preview = plan.some((part) => part.add.length) ? { data, revision } : null;
          importMessage = [`備份「${file.name}」。`, ...counts, preview ? "合併會將新紀錄加在原有清單後方。" : "沒有可新增的紀錄。"].join(" ");
        } catch (error) {
          if (fileRequest !== request) return;
          importMessage = error.message;
        }
        showPreview();
        if (preview) container.querySelector("[data-history-confirm]").focus();
      });
      container.querySelector("[data-history-cancel]").addEventListener("click", () => {
        preview = null;
        importMessage = "已取消匯入。";
        showPreview();
        importButton.focus();
      });
      container.querySelector("[data-history-confirm]").addEventListener("click", async () => {
        if (!preview) return;
        const { data, revision } = preview;
        const request = ++fileRequest;
        preview = null;
        importMessage = "正在儲存…";
        showPreview();
        try {
          const [recent, pinned] = await historyService.mergeImport(scope, data, revision);
          if (fileRequest !== request) return;
          importMessage = `已儲存最近 ${recent.add.length} 筆、釘選 ${pinned.add.length} 筆。`;
        } catch (error) {
          if (fileRequest !== request) return;
          importMessage = error.message;
        }
        render(scope);
        container.querySelector("[data-history-import]").focus();
      });
      container.querySelector("[data-history-export]")?.addEventListener("click", () => {
        const data = historyService.exportScope(scope);
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = `debatevision-${scope}-history.json`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      });
      container.querySelector("[data-history-clear]")?.addEventListener("click", async () => {
        if (!entries.length && !pinnedEntries.length) return;
        if (!window.confirm("確定要清除目前活動的所有最近與釘選紀錄嗎？")) return;
        await historyService.clearScope(scope);
        render(renderedScope);
      });
    }

    function activate(item) {
      if (!container || !item) return;
      container.querySelectorAll(".history-item.is-active").forEach((activeItem) => {
        activeItem.classList.remove("is-active");
      });
      const attribute = item.matches("[data-pinned-history-index]") ? "data-pinned-history-index" : "data-history-index";
      container.querySelector(`[${attribute}][data-history-key="${item.dataset.historyKey}"]`)?.classList.add("is-active");
    }

    return Object.freeze({ activate, render });
  }

  window.DebateVisionHistory = Object.freeze({ create });
})();
