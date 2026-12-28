(() => {
  function create(options) {
    const {
      cardKey,
      cardsFrom,
      container,
      getActiveDeck,
      getActiveMode,
      getDeckLabel,
      rememberAnswer,
      uiText,
      view
    } = options;
    const state = window.DEBATE_STATE.create({
      lastCard: null,
      revealed: false,
      answerIndex: "",
      showAnswerNumber: false,
      markMode: false,
      excludedKeys: new Set(),
      wrongKeys: new Set()
    });

    function places() {
      return cardsFrom(getActiveDeck());
    }

    function cardFromIndex(indexValue) {
      const cards = places();
      const index = Number(indexValue);
      if (!Number.isInteger(index) || index < 1 || index > cards.length) return null;
      return cards[index - 1];
    }

    function updateAnswerState() {
      const input = container.querySelector("#secretAnswerIndex");
      const status = container.querySelector("#secretAnswerStatus");
      const revealButton = container.querySelector("[data-reveal-secret]");
      if (!input) return;

      state.answerIndex = input.value.replace(/[^\d]/g, "");
      if (input.value !== state.answerIndex) input.value = state.answerIndex;
      const chosen = cardFromIndex(state.answerIndex);
      if (state.lastCard && (!chosen || cardKey(chosen) !== cardKey(state.lastCard)) &&
          (state.markMode || state.excludedKeys.size)) {
        state.excludedKeys.clear();
        state.wrongKeys.clear();
        state.markMode = false;
        const editing = document.activeElement === input;
        render(chosen, false, false);
        if (editing) container.querySelector("#secretAnswerIndex")?.focus();
        return;
      }
      state.lastCard = chosen;
      state.revealed = false;

      if (state.lastCard) {
        status.textContent = uiText("secret.status.set");
        revealButton.disabled = false;
        return;
      }

      status.textContent = uiText("secret.status.prompt", { total: places().length || 0 });
      revealButton.disabled = true;
    }

    function bindAnswerControls() {
      const input = container.querySelector("#secretAnswerIndex");
      const showToggle = container.querySelector("#secretShowAnswerNumber");
      if (!input) return;

      input.addEventListener("input", updateAnswerState);
      showToggle?.addEventListener("change", () => {
        state.showAnswerNumber = showToggle.checked;
        input.type = state.showAnswerNumber ? "text" : "password";
        input.focus();
      });
    }

    function bindOptions() {
      const optionList = container.querySelector(".secret-place-options");
      if (!optionList) return;

      container.querySelector("[data-secret-mark-mode]")?.addEventListener("click", () => {
        state.markMode = !state.markMode;
        render(state.lastCard, false, false);
        container.querySelector("[data-secret-mark-mode]")?.focus();
      });

      optionList.addEventListener("click", (event) => {
        const option = event.target.closest(".secret-place-option");
        if (!option || option.disabled || state.revealed) return;

        if (state.markMode) {
          const key = option.dataset.cardKey;
          if (state.excludedKeys.has(key)) {
            state.excludedKeys.delete(key);
            state.wrongKeys.delete(key);
          } else state.excludedKeys.add(key);
          render(state.lastCard, false, false);
          [...container.querySelectorAll(".secret-place-option")]
            .find((candidate) => candidate.dataset.cardKey === key)?.focus();
          return;
        }

        if (!state.lastCard) {
          const status = container.querySelector("#secretAnswerStatus");
          if (status) status.textContent = uiText("secret.status.needAnswer");
          return;
        }

        if (option.dataset.cardKey === cardKey(state.lastCard)) {
          const room = window.DEBATE_INFERENCE_ROOM;
          if (room?.solved) {
            // Freeze the existing board before saving. A double click cannot finish twice.
            state.revealed = true;
            view.solved(option);
            rememberAnswer(state.lastCard);
            room.solved(state.lastCard.name);
          } else render(state.lastCard, true);
          return;
        }

        const key = option.dataset.cardKey;
        state.excludedKeys.add(key);
        state.wrongKeys.add(key);
        render(state.lastCard, false, false);
        [...container.querySelectorAll(".secret-place-option")]
          .find((candidate) => candidate.dataset.cardKey === key)?.focus();
      });

      container.querySelector("[data-reveal-secret]")?.addEventListener("click", () => {
        updateAnswerState();
        if (state.lastCard) render(state.lastCard, true);
      });
      container.querySelector("[data-restart-secret]")?.addEventListener("click", restart);
    }

    function render(card, revealed = false, save = true) {
      state.revealed = revealed;
      const availablePlaces = places();
      if (!revealed) card = cardFromIndex(state.answerIndex);
      state.lastCard = card || null;

      if (revealed && card) {
        if (save) rememberAnswer(card);
        container.innerHTML = view.revealed({ card, places: availablePlaces, excludedKeys: state.excludedKeys, wrongKeys: state.wrongKeys });
        bindOptions();
        if (save) {
          const heading = container.querySelector(".secret-banner h2");
          heading.tabIndex = -1;
          // The journey's board observer makes the result banner visible first.
          queueMicrotask(() => {
            heading.focus({ preventScroll:true });
            heading.scrollIntoView({ block:"center", behavior:"instant" });
          });
        }
        return;
      }

      const chosenNumber = Number(state.answerIndex);
      const hasValidAnswer = Number.isInteger(chosenNumber)
        && chosenNumber >= 1
        && chosenNumber <= availablePlaces.length;
      const statusText = hasValidAnswer
        ? uiText("secret.status.set")
        : uiText("secret.status.prompt", { total: availablePlaces.length || 0 });

      container.innerHTML = view.setup({
        answerCard: card,
        deckLabel: getDeckLabel(),
        excludedKeys: state.excludedKeys,
        hasValidAnswer,
        markMode: state.markMode,
        places: availablePlaces,
        secretAnswerIndex: state.answerIndex,
        secretShowAnswerNumber: state.showAnswerNumber,
        statusText,
        wrongKeys: state.wrongKeys
      });
      bindOptions();
      bindAnswerControls();
    }

    function restart() {
      clear();
      render(null, false);
    }

    function clear() {
      state.answerIndex = "";
      state.showAnswerNumber = false;
      state.revealed = false;
      state.lastCard = null;
      state.markMode = false;
      state.excludedKeys.clear();
      state.wrongKeys.clear();
    }

    function reset() {
      if (getActiveMode().cardMode !== "secretPlace") return;
      clear();
    }

    function refresh() {
      if (state.revealed && container.querySelector(".secret-board.is-solved")) return;
      if (getActiveMode().cardMode === "secretPlace") render(state.lastCard, state.revealed, false);
    }

    // Store only a position for the host's selection. The ordered public candidate
    // list guards against restoring that position against a different deck version.
    function snapshot() {
      if (state.revealed) return null;
      const pool = places().map(cardKey);
      const positions = keys => pool.flatMap((key, index) => keys.has(key) ? [index + 1] : []);
      return { deck:getActiveDeck(), pool, answer:state.lastCard ? Number(state.answerIndex) : 0,
        marking:state.markMode, excluded:positions(state.excludedKeys), wrong:positions(state.wrongKeys) };
    }

    function restore(board, selectDeck) {
      if (!board || typeof board.deck !== "string" || !/^[a-z][\w-]{0,63}$/i.test(board.deck) ||
          !Array.isArray(board.pool) || typeof board.marking !== "boolean") return false;
      const pool = cardsFrom(board.deck).map(cardKey);
      if (!pool.length || pool.length !== board.pool.length || !pool.every((key, i) => key === board.pool[i])) return false;
      const position = n => Number.isInteger(n) && n >= 1 && n <= pool.length;
      const positions = list => Array.isArray(list) && list.length <= pool.length &&
        list.every(position) && new Set(list).size === list.length;
      if (!(board.answer === 0 || position(board.answer)) || !positions(board.excluded) || !positions(board.wrong) ||
          board.wrong.some(n => n === board.answer || !board.excluded.includes(n))) return false;
      selectDeck(board.deck);
      clear();
      state.answerIndex = board.answer ? String(board.answer) : "";
      state.markMode = board.marking;
      state.excludedKeys = new Set(board.excluded.map(n => pool[n - 1]));
      state.wrongKeys = new Set(board.wrong.map(n => pool[n - 1]));
      render(null, false, false);
      return true;
    }

    return Object.freeze({
      cardFromIndex,
      clear,
      draft: Object.freeze({ snapshot, restore }),
      get answerIndex() { return state.answerIndex; },
      get lastCard() { return state.lastCard; },
      set lastCard(value) { state.lastCard = value; },
      refresh,
      render,
      reset,
      get revealed() { return state.revealed; },
      set revealed(value) { state.revealed = value; },
      restart
    });
  }

  window.DebateVisionSecretPlace = Object.freeze({ create });
})();
