(() => {
  function create(options) {
    const {
      cardMarkup,
      cardsFrom,
      clearButton,
      container,
      decks,
      dictionaryHooks,
      drawButton,
      isHistoryStored,
      normalizeCard,
      orderedDeckIds,
      rememberDraw,
      resultContainer,
      tokenIconMarkup,
      uiText
    } = options;

    const selectedDecks = new Set();
    const selectedCards = new Set();
    const catalogs = new Map();
    const presetStorageKey = "debatevision-card-dictionary-presets";
    let activeDeck = "";
    let searchQuery = "";
    let lastDrawKey = "";
    const draftKey = "debatevision:dictionary-selection-v1";
    const keepDraft = container && document.body.dataset.playMode === "card-dictionary";
    const draftStatus = document.createElement("p");
    draftStatus.setAttribute("role", "status");
    draftStatus.hidden = true;
    if (keepDraft) container.before(draftStatus);
    let entryId;
    let draftRevision = 0;
    function draftMessage(message) {
      draftStatus.hidden = !message;
      if (draftStatus.textContent !== message) draftStatus.textContent = message;
    }
    function discardDraft() {
      if (!keepDraft) return;
      try { sessionStorage.removeItem(draftKey); }
      catch {
        try { history.replaceState({ ...history.state, dictionaryEntry: null }, ""); } catch {}
        entryId = null;
      }
    }
    function checkpoint() {
      if (!keepDraft || container.dataset.dictionaryDraftStage === "table") return;
      draftRevision++;
      if (!selectedDecks.size) { discardDraft(); draftMessage(""); return; }
      try {
        if (!entryId) {
          const id = crypto.randomUUID?.() || Date.now() + "-" + Math.random().toString(36).slice(2);
          history.replaceState({ ...history.state, dictionaryEntry: id }, "");
          entryId = id;
        }
        sessionStorage.setItem(draftKey, JSON.stringify({ version: 1, entryId,
          stage: container.dataset.dictionaryDraftStage, activeDeck, searchQuery, decks: [...selectedDecks],
          cards: [...selectedCards], lastDrawKey: selectedCards.has(lastDrawKey) ? lastDrawKey : "" }));
        draftMessage("");
      } catch {
        discardDraft();
        draftMessage("選牌仍在本頁，但無法保存挑牌進度。重新整理前請先儲存收藏或記下卡名。");
      }
    }
    function resume() {
      if (!keepDraft) return;
      container.dataset.dictionaryDraftStage = "pools";
      try {
        if (performance.getEntriesByType("navigation")[0]?.type !== "reload" || !history.state?.dictionaryEntry) {
          discardDraft();
          return;
        }
        entryId = history.state.dictionaryEntry;
        const raw = sessionStorage.getItem(draftKey);
        if (raw === null) return;
        const s = raw.length <= 524288 && JSON.parse(raw);
        if (s?.version !== 1 || Object.keys(s).length !== 8 || typeof entryId !== "string" || entryId.length > 80 || s.entryId !== entryId || !["pools", "cards"].includes(s.stage)
          || typeof s.searchQuery !== "string" || s.searchQuery.length > 256 || !Array.isArray(s.decks) || !s.decks.length
          || s.decks.length > Object.keys(decks).length || new Set(s.decks).size !== s.decks.length
          || !s.decks.every(id => typeof id === "string" && Object.hasOwn(decks, id)) || !s.decks.includes(s.activeDeck)
          || !Array.isArray(s.cards) || s.cards.length > s.decks.reduce((n, id) => n + decks[id].cards.length, 0)
          || new Set(s.cards).size !== s.cards.length || !s.cards.every(key => s.decks.includes(cardFromKey(key)?.deckId))
          || !(s.lastDrawKey === "" || s.cards.includes(s.lastDrawKey))) throw new Error();
        s.decks.forEach(id => selectedDecks.add(id));
        s.cards.forEach(key => selectedCards.add(key));
        activeDeck = s.activeDeck;
        searchQuery = s.searchQuery;
        lastDrawKey = s.lastDrawKey;
        container.dataset.dictionaryDraftStage = s.stage;
      } catch {
        discardDraft();
        draftMessage("上次選牌草稿無法讀回，請重新挑牌，或從收藏和活動紀錄載入。");
      }
    }
    resume();
    container?.addEventListener("dictionary-stage-change", checkpoint);

    function renderPicker() {
      const picker = container?.querySelector(".dictionary-card-picker");
      if (!picker) return;
      const cards = activeDeck ? [...catalog(activeDeck).exact.values()] : [];
      const query = searchQuery.trim().toLocaleLowerCase();
      const matches = cards.filter((card) => [choiceName(card), card.description, card.lore, ...(Array.isArray(card.tags) ? card.tags : [])].filter(Boolean).join(" ").toLocaleLowerCase().includes(query));
      picker.innerHTML = !activeDeck
        ? `<div class="dictionary-empty compact">${uiText("mobile.dictionary.emptyPicker")}</div>`
        : matches.length ? matches.map(tokenMarkup).join("")
          : '<div class="dictionary-empty compact">沒有符合的卡片。換個關鍵字，或清除搜尋查看全部。</div>';
      container.querySelector("[data-dictionary-search-count]").textContent = activeDeck ? `${decks[activeDeck].label} · 顯示 ${matches.length} / ${cards.length} 張` : "先啟用一個牌組，再搜尋卡片。";
    }

    function escapeHtml(value) {
      return String(value || "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
    }

    function presets(strict = false) {
      try {
        const stored = JSON.parse(window.localStorage.getItem(presetStorageKey) || "{}");
        if (!stored || typeof stored !== "object" || Array.isArray(stored)) throw new Error();
        return stored;
      } catch (error) {
        if (strict) throw error;
        return {};
      }
    }

    function changePreset(name, value) {
      let message;
      try {
        const existing = new Map(Object.entries(presets(true)));
        if (value) existing.set(name, value);
        else existing.delete(name);
        window.localStorage.setItem(presetStorageKey, JSON.stringify(Object.fromEntries(existing)));
        render();
        message = value ? "已儲存收藏組合。" : "已刪除收藏組合。";
      } catch {
        message = "無法更新收藏。選牌仍在本頁，請檢查瀏覽器儲存空間或權限後重試。";
      }
      container.querySelector("[data-dictionary-preset-status]").textContent = message;
    }

    function cardKey(card) {
      return `${card.deckId}::${card.rarity || "C"}::${card.name}`;
    }

    function normalize(raw, deckId) {
      return {
        ...normalizeCard(raw, deckId),
        hooks: dictionaryHooks({ name: raw.name })
      };
    }

    function catalog(deckId) {
      if (!catalogs.has(deckId)) {
        const exact = new Map(), first = new Map(), duplicates = new Set();
        for (const raw of cardsFrom(deckId)) {
          const card = normalize(raw, deckId);
          exact.set(cardKey(card), card);
          if (first.has(card.name)) duplicates.add(card.name);
          else first.set(card.name, card);
        }
        catalogs.set(deckId, { exact, first, duplicates });
      }
      return catalogs.get(deckId);
    }

    function cardFromKey(key, legacy = false) {
      if (typeof key !== "string") return null;
      const [deckId, ...parts] = key.split("::");
      if (!Object.hasOwn(decks, deckId)) return null;
      const { exact, first } = catalog(deckId);
      if (!legacy) return exact.get(key) || null;
      const name = parts.join("::");
      return first.get(name) || window.DEBATE_HISTORY_REPLAY?.findCatalogCard({ deckId, name }, [...first.values()]) || null;
    }

    function choiceName(card) {
      if (!Object.hasOwn(decks, card.deckId)) return card.name;
      const { duplicates, first } = catalog(card.deckId);
      return duplicates.has(card.name) ? card.name + "（" + (card.rarity || first.get(card.name).rarity) + "）" : card.name;
    }

    function selectedCardList() {
      return [...selectedCards].map(key => cardFromKey(key)).filter(Boolean);
    }

    function switchDeck(deckId) {
      if (deckId !== activeDeck) searchQuery = "";
      activeDeck = deckId;
    }

    function ensureActiveDeck() {
      const available = [...selectedDecks].filter((deckId) => decks[deckId]);
      if (!available.includes(activeDeck)) switchDeck(available[0] || "");
      return available;
    }

    function deckMarkup(deckId) {
      const deck = decks[deckId];
      const checked = selectedDecks.has(deckId);
      const selectedInDeck = [...selectedCards].filter((key) => key.startsWith(`${deckId}::`)).length;
      return `
        <label class="dictionary-card ${checked ? "is-selected" : ""}">
          <input type="checkbox" data-dictionary-deck="${deckId}" ${checked ? "checked" : ""} />
          <span class="dictionary-icon">${deck.icon || "□"}</span>
          <span class="dictionary-copy">
            <strong>${deck.label}</strong>
            <span>${selectedInDeck ? `已選 ${selectedInDeck} 張 / ` : ""}${deck.cards.length} 張卡</span>
          </span>
        </label>
      `;
    }

    function tokenMarkup(card) {
      const key = cardKey(card);
      const checked = selectedCards.has(key);
      return `
        <label class="token dictionary-token ${checked ? "" : "is-disabled"}">
          <input type="checkbox" data-dictionary-card-key="${escapeHtml(key)}" ${checked ? "checked" : ""} />
          <span class="token-label">${tokenIconMarkup(card)}<span>${escapeHtml(choiceName(card))}</span></span>
        </label>
      `;
    }

    function render() {
      if (!container) return;
      const available = ensureActiveDeck();
      const chosenCards = selectedCardList();
      const canDraw = activeDeck && [...catalog(activeDeck).exact.keys()].some(key => !selectedCards.has(key));
      const draftName = container.querySelector("[data-dictionary-preset-name]")?.value || "";
      const draftPreset = container.querySelector("[data-dictionary-preset-select]")?.value || "";

      container.innerHTML = `
        <div class="dictionary-preset-toolbar">
          <label><span>預設組合名稱</span><input type="text" data-dictionary-preset-name maxlength="40" placeholder="例如：五年級比較練習" /></label>
          <label><span>載入預設</span><select data-dictionary-preset-select><option value="">選擇已儲存組合</option>${Object.keys(presets()).sort().map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join("")}</select></label>
          <button type="button" data-dictionary-preset-save>儲存預設</button>
          <button type="button" data-dictionary-preset-load>載入</button>
          <button type="button" data-dictionary-preset-delete>刪除</button>
          <span class="dictionary-preset-status" data-dictionary-preset-status role="status" aria-live="polite"></span>
        </div>
        <div class="dictionary-layout">
          <div class="dictionary-decks" aria-label="卡片類型">
            ${orderedDeckIds().map(deckMarkup).join("")}
          </div>
          <div class="dictionary-workbench">
            <div class="dictionary-tabs" aria-label="已啟用卡池">
              ${available.length
                ? available.map((deckId) => `
                  <button type="button" class="${deckId === activeDeck ? "is-active" : ""}" data-dictionary-preview="${deckId}">
                    ${decks[deckId].label}
                  </button>
                `).join("")
                : `<span>${uiText("mobile.dictionary.deckHeading")}</span>`}
            </div>
            <div class="dictionary-search">
              <label><span>搜尋目前牌組</span><input type="search" data-dictionary-search maxlength="256" value="${escapeHtml(searchQuery)}" placeholder="輸入卡名或特色" ${activeDeck ? "" : "disabled"} /></label>
              <button type="button" data-dictionary-search-clear>清除搜尋</button>
              <button type="button" data-dictionary-random ${canDraw ? "" : "disabled"} aria-label="全池抽一張未選卡">全池抽一張</button>
              <span data-dictionary-search-count role="status" aria-live="polite"></span>
              <p class="dictionary-discovery" role="status" hidden></p>
            </div>
            <div class="dictionary-card-picker"></div>
            <div class="dictionary-tray">
              <div class="dictionary-tray-head">
                <strong>${uiText("mobile.dictionary.selectedHeading")}</strong>
                <span>${chosenCards.length} 張</span>
              </div>
              <div class="dictionary-selected-list">
                ${chosenCards.length
                  ? chosenCards.map((card) => `
                    <button type="button" data-remove-dictionary-card="${escapeHtml(cardKey(card))}" ${cardKey(card) === lastDrawKey ? "data-dictionary-last-draw" : ""}>
                      ${tokenIconMarkup(card)}<span>${card.deckLabel}：${escapeHtml(choiceName(card))}</span><strong>×</strong>
                    </button>
                  `).join("")
                  : `<span class="dictionary-selected-empty">${uiText("mobile.dictionary.selectedEmpty")}</span>`}
              </div>
            </div>
          </div>
        </div>
      `;
      container.querySelector("[data-dictionary-preset-name]").value = draftName;
      container.querySelector("[data-dictionary-preset-select]").value = draftPreset;
      renderPicker();
    }

    function renderResult(cards = [], heading = "本場組合") {
      if (!resultContainer) return;
      if (!cards.length) {
        resultContainer.innerHTML = `<div class="dictionary-empty">請先在上方勾選卡片類型，並選出本場要使用的卡。</div>`;
        return;
      }
      const labels = [...new Set(cards.map((card) => card.deckLabel))];
      resultContainer.innerHTML = `
        <div class="dictionary-result-head">
          <strong role="status">${heading}</strong>
          <span>${labels.map((label, index) => `<span>${escapeHtml(label)}${index === labels.length - 1 ? "" : " ×"}</span>`).join(" ")}</span>
        </div>
        <div class="dictionary-result-grid">
          ${cards.map((card) => cardMarkup(card, "dictionary-drawn-card")).join("")}
        </div>
      `;
    }

    container?.addEventListener("input", (event) => {
      if (!event.target.matches("[data-dictionary-search]")) return;
      searchQuery = event.target.value.slice(0, 256);
      renderPicker();
      checkpoint();
    });

    container?.addEventListener("change", (event) => {
      const deckCheckbox = event.target.closest("[data-dictionary-deck]");
      if (deckCheckbox) {
        const deckId = deckCheckbox.dataset.dictionaryDeck;
        if (deckCheckbox.checked) {
          selectedDecks.add(deckId);
          switchDeck(deckId);
        } else {
          selectedDecks.delete(deckId);
          for (const key of [...selectedCards]) {
            if (key.startsWith(`${deckId}::`)) selectedCards.delete(key);
          }
        }
        render();
        checkpoint();
        [...container.querySelectorAll("[data-dictionary-deck]")]
          .find(input => input.dataset.dictionaryDeck === deckId)?.focus({ preventScroll: true });
        return;
      }

      const cardCheckbox = event.target.closest("[data-dictionary-card-key]");
      if (!cardCheckbox) return;
      if (cardCheckbox.checked) selectedCards.add(cardCheckbox.dataset.dictionaryCardKey);
      else selectedCards.delete(cardCheckbox.dataset.dictionaryCardKey);
      const key = cardCheckbox.dataset.dictionaryCardKey;
      render();
      checkpoint();
      [...container.querySelectorAll("[data-dictionary-card-key]")].find((input) => input.dataset.dictionaryCardKey === key)?.focus({ preventScroll: true });
    });

    container?.addEventListener("click", (event) => {
      if (event.target.closest("[data-dictionary-random]")) {
        const remaining = activeDeck ? [...catalog(activeDeck).exact.values()].filter(card => !selectedCards.has(cardKey(card))) : [];
        if (!remaining.length) return;
        const card = remaining[Math.floor(Math.random() * remaining.length)];
        lastDrawKey = cardKey(card);
        selectedCards.add(lastDrawKey);
        searchQuery = "";
        render();
        checkpoint();
        const notice = container.querySelector(".dictionary-discovery");
        notice.hidden = false;
        notice.textContent = "抽到「" + choiceName(card) + "」";
        const draw = container.querySelector("[data-dictionary-random]");
        if (draw.disabled) notice.tabIndex = -1;
        (draw.disabled ? notice : draw).focus({ preventScroll: true });
        notice.scrollIntoView({ block: "nearest", behavior: "instant" });
        return;
      }
      if (event.target.closest("[data-dictionary-search-clear]")) {
        searchQuery = "";
        const input = container.querySelector("[data-dictionary-search]");
        input.value = "";
        renderPicker();
        checkpoint();
        input.focus();
        return;
      }
      const status = container.querySelector("[data-dictionary-preset-status]");
      const presetName = container.querySelector("[data-dictionary-preset-name]")?.value.trim() || "";
      const presetSelect = container.querySelector("[data-dictionary-preset-select]");
      if (event.target.closest("[data-dictionary-preset-save]")) {
        if (!presetName || !selectedCards.size) { if (status) status.textContent = "請輸入名稱並先選擇卡牌。"; return; }
        changePreset(presetName, { version: 2, decks: [...selectedDecks], cards: [...selectedCards] });
        return;
      }
      if (event.target.closest("[data-dictionary-preset-load]")) {
        const selected = presets()[presetSelect?.value];
        if (!selected) { if (status) status.textContent = "請先選擇預設組合。"; return; }
        if ((selected.version !== undefined && selected.version !== 2) || !Array.isArray(selected.decks) || !Array.isArray(selected.cards)) {
          if (status) status.textContent = "無法讀取這份收藏的格式。";
          return;
        }
        selectedDecks.clear(); selectedCards.clear();
        selected.decks.filter(id => typeof id === "string" && Object.hasOwn(decks, id)).forEach(id => selectedDecks.add(id));
        for (const key of selected.cards || []) {
          const card = cardFromKey(key, selected.version === undefined);
          if (card && selectedDecks.has(card.deckId)) selectedCards.add(cardKey(card));
        }
        activeDeck = [...selectedDecks][0] || "";
        searchQuery = "";
        lastDrawKey = "";
        discardDraft();
        draftMessage("");
        render(); renderResult(selectedCardList());
        return;
      }
      if (event.target.closest("[data-dictionary-preset-delete]")) {
        if (!presetSelect?.value) { if (status) status.textContent = "請先選擇要刪除的預設。"; return; }
        changePreset(presetSelect.value, null);
        return;
      }
      const preview = event.target.closest("[data-dictionary-preview]");
      if (preview) {
        switchDeck(preview.dataset.dictionaryPreview);
        render();
        checkpoint();
        return;
      }
      const remove = event.target.closest("[data-remove-dictionary-card]");
      if (!remove) return;
      selectedCards.delete(remove.dataset.removeDictionaryCard);
      render();
      checkpoint();
    });

    function tableStatus() {
      if (!isHistoryStored) return "本場組合";
      return isHistoryStored() ? "已儲存本場" : "紀錄暫留本頁，關閉前請匯出 JSON。";
    }
    drawButton?.addEventListener("click", async () => {
      const cards = selectedCardList();
      if (!cards.length) return;
      const revision = draftRevision;
      renderResult(cards, "正在儲存本場…");
      const status = resultContainer.querySelector(".dictionary-result-head strong");
      try {
        const saved = await rememberDraw(cards);
        status.textContent = saved ? tableStatus() : "本場未能儲存，請保留此頁。";
        if (saved && isHistoryStored?.() && status.isConnected && revision === draftRevision && container.dataset.dictionaryDraftStage === "table") {
          discardDraft();
          draftMessage("");
        }
      }
      catch { status.textContent = "本場未能儲存，請保留此頁。"; }
    });
    clearButton?.addEventListener("click", () => {
      selectedDecks.clear();
      selectedCards.clear();
      activeDeck = "";
      searchQuery = "";
      lastDrawKey = "";
      discardDraft();
      draftMessage("");
      render();
      renderResult([]);
    });

    function restore(cards) {
      const preset = container.querySelector("[data-dictionary-preset-select]");
      if (preset) preset.value = "";
      selectedCards.clear();
      selectedDecks.clear();
      for (const card of cards) {
        selectedDecks.add(card.deckId);
        selectedCards.add(cardKey(card));
      }
      activeDeck = cards[0]?.deckId || "";
      searchQuery = "";
      lastDrawKey = "";
      discardDraft();
      draftMessage("");
      render();
      renderResult(cards, tableStatus());
    }

    return Object.freeze({ render, renderResult, restore, choiceName, selectedCards: selectedCardList });
  }

  window.DebateVisionCardDictionary = Object.freeze({ create });
})();
