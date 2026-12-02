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
    const presetStorageKey = "debatevision-card-dictionary-presets";
    let activeDeck = "";
    let searchQuery = "";
    let lastDrawKey = "";

    function renderPicker() {
      const picker = container?.querySelector(".dictionary-card-picker");
      if (!picker) return;
      const cards = activeDeck ? cardsFrom(activeDeck).map((card) => normalize(card, activeDeck)) : [];
      const query = searchQuery.trim().toLocaleLowerCase();
      const matches = cards.filter((card) => [card.name, card.description, card.lore, ...(Array.isArray(card.tags) ? card.tags : [])].filter(Boolean).join(" ").toLocaleLowerCase().includes(query));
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

    function description(deckId) {
      const descriptions = {
        worlds: "特殊的世界觀，適合發揮想像力，需要臨機應變與危機判斷。",
        creatures: "我們的好朋友或者小生命，適合比較特色、建立觀察角度與討論生命關係。",
        items: "具體可操作的道具與物件，適合練用途發想、銷售包裝與生存策略。",
        roles: "不同身份與職業，適合練自我辯護、價值比較與團隊分工。",
        locations: "各種可能所在位置，適合推理、提問、排除法與情境觀察。",
        celebrities: "不同文化、領域與時代的真實人物，適合比較影響力與建立判準。",
        needs: "人們心中的需求與動機，適合銷售、心理洞察與價值連結。",
        concepts: "抽象概念與價值詞，適合隱喻、定義、哲學思考與概念辯護。",
        relations: "連接兩個詞的關係詞，適合造句、隱喻羅盤與因果比較。",
        missions: "現實世界中的具體任務，適合練策略設計、可行性檢查與風險回應。",
        summons: "被召喚出的角色與身份，適合把特殊能力轉成現實方案並接受質疑。"
      };
      return descriptions[deckId] || `${decks[deckId]?.label || deckId} 詞庫，可用來自行組合臨時活動。`;
    }

    function cardKey(deckId, cardName) {
      return `${deckId}::${cardName}`;
    }

    function normalize(raw, deckId) {
      return {
        ...normalizeCard(raw, deckId),
        hooks: dictionaryHooks({ name: raw.name })
      };
    }

    function cardFromKey(key) {
      const [deckId, ...nameParts] = String(key).split("::");
      const name = nameParts.join("::");
      const rawCard = cardsFrom(deckId).find((card) => card.name === name);
      return rawCard ? normalize(rawCard, deckId) : null;
    }

    function selectedCardList() {
      return [...selectedCards].map(cardFromKey).filter(Boolean);
    }

    function ensureActiveDeck() {
      const available = [...selectedDecks].filter((deckId) => decks[deckId]);
      if (!available.includes(activeDeck)) activeDeck = available[0] || "";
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
            <small>${description(deckId)}</small>
          </span>
        </label>
      `;
    }

    function tokenMarkup(card) {
      const key = cardKey(card.deckId, card.name);
      const checked = selectedCards.has(key);
      return `
        <label class="token dictionary-token ${checked ? "" : "is-disabled"}">
          <input type="checkbox" data-dictionary-card-key="${key}" ${checked ? "checked" : ""} />
          <span class="token-label">${tokenIconMarkup(card)}<span>${card.name}</span></span>
        </label>
      `;
    }

    function render() {
      if (!container) return;
      const available = ensureActiveDeck();
      const chosenCards = selectedCardList();
      const canDraw = activeDeck && cardsFrom(activeDeck).some(card => !selectedCards.has(cardKey(activeDeck, card.name)));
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
              <label><span>搜尋目前牌組</span><input type="search" data-dictionary-search value="${escapeHtml(searchQuery)}" placeholder="輸入卡名或特色" ${activeDeck ? "" : "disabled"} /></label>
              <button type="button" data-dictionary-search-clear>清除搜尋</button>
              <button type="button" data-dictionary-random ${canDraw ? "" : "disabled"} aria-label="從目前牌組抽一張未選卡">✦ 抽一張</button>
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
                    <button type="button" data-remove-dictionary-card="${cardKey(card.deckId, card.name)}" ${cardKey(card.deckId, card.name) === lastDrawKey ? "data-dictionary-last-draw" : ""}>
                      ${tokenIconMarkup(card)}<span>${card.deckLabel}：${card.name}</span><strong>×</strong>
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
      resultContainer.innerHTML = `
        <div class="dictionary-result-head">
          <strong role="status">${heading}</strong>
          <span>${cards.map((card) => card.deckLabel).join(" × ")}</span>
        </div>
        <div class="dictionary-result-grid">
          ${cards.map((card) => cardMarkup(card, "dictionary-drawn-card")).join("")}
        </div>
      `;
    }

    container?.addEventListener("input", (event) => {
      if (!event.target.matches("[data-dictionary-search]")) return;
      searchQuery = event.target.value;
      renderPicker();
    });

    container?.addEventListener("change", (event) => {
      const deckCheckbox = event.target.closest("[data-dictionary-deck]");
      if (deckCheckbox) {
        const deckId = deckCheckbox.dataset.dictionaryDeck;
        if (deckCheckbox.checked) {
          selectedDecks.add(deckId);
          activeDeck = deckId;
        } else {
          selectedDecks.delete(deckId);
          for (const key of [...selectedCards]) {
            if (key.startsWith(`${deckId}::`)) selectedCards.delete(key);
          }
        }
        render();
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
      [...container.querySelectorAll("[data-dictionary-card-key]")].find((input) => input.dataset.dictionaryCardKey === key)?.focus({ preventScroll: true });
    });

    container?.addEventListener("click", (event) => {
      if (event.target.closest("[data-dictionary-random]")) {
        const remaining = activeDeck ? cardsFrom(activeDeck).filter(card => !selectedCards.has(cardKey(activeDeck, card.name))) : [];
        if (!remaining.length) return;
        const card = remaining[Math.floor(Math.random() * remaining.length)];
        lastDrawKey = cardKey(activeDeck, card.name);
        selectedCards.add(lastDrawKey);
        searchQuery = "";
        render();
        const notice = container.querySelector(".dictionary-discovery");
        notice.hidden = false;
        notice.textContent = "抽到「" + card.name + "」";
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
        input.focus();
        return;
      }
      const status = container.querySelector("[data-dictionary-preset-status]");
      const presetName = container.querySelector("[data-dictionary-preset-name]")?.value.trim() || "";
      const presetSelect = container.querySelector("[data-dictionary-preset-select]");
      if (event.target.closest("[data-dictionary-preset-save]")) {
        if (!presetName || !selectedCards.size) { if (status) status.textContent = "請輸入名稱並先選擇卡牌。"; return; }
        changePreset(presetName, { decks: [...selectedDecks], cards: [...selectedCards] });
        return;
      }
      if (event.target.closest("[data-dictionary-preset-load]")) {
        const selected = presets()[presetSelect?.value];
        if (!selected) { if (status) status.textContent = "請先選擇預設組合。"; return; }
        selectedDecks.clear(); selectedCards.clear();
        (selected.decks || []).filter((deckId) => decks[deckId]).forEach((deckId) => selectedDecks.add(deckId));
        (selected.cards || []).filter((key) => cardFromKey(key)).forEach((key) => selectedCards.add(key));
        activeDeck = [...selectedDecks][0] || "";
        searchQuery = "";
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
        activeDeck = preview.dataset.dictionaryPreview;
        render();
        return;
      }
      const remove = event.target.closest("[data-remove-dictionary-card]");
      if (!remove) return;
      selectedCards.delete(remove.dataset.removeDictionaryCard);
      render();
    });

    function tableStatus() {
      if (!isHistoryStored) return "本場組合";
      return isHistoryStored() ? "已儲存本場" : "紀錄暫留本頁，關閉前請匯出 JSON。";
    }
    drawButton?.addEventListener("click", async () => {
      const cards = selectedCardList();
      if (!cards.length) return;
      renderResult(cards, "正在儲存本場…");
      const status = resultContainer.querySelector(".dictionary-result-head strong");
      try { status.textContent = await rememberDraw(cards) ? tableStatus() : "本場未能儲存，請保留此頁。"; }
      catch { status.textContent = "本場未能儲存，請保留此頁。"; }
    });
    clearButton?.addEventListener("click", () => {
      selectedDecks.clear();
      selectedCards.clear();
      activeDeck = "";
      searchQuery = "";
      render();
      renderResult([]);
    });

    function restore(cards) {
      selectedCards.clear();
      selectedDecks.clear();
      for (const card of cards) {
        selectedDecks.add(card.deckId);
        selectedCards.add(cardKey(card.deckId, card.name));
      }
      activeDeck = cards[0]?.deckId || "";
      searchQuery = "";
      render();
      renderResult(cards, tableStatus());
    }

    return Object.freeze({ render, renderResult, restore, selectedCards: selectedCardList });
  }

  window.DebateVisionCardDictionary = Object.freeze({ create });
})();
