(() => {
  function create({ cardKey, tokenIconMarkup, uiText }) {
    function placeOptions({ answerCard, places, revealed, excludedKeys, markMode, wrongKeys }) {
      return places.map((place, index) => {
        const isAnswer = answerCard && cardKey(place) === cardKey(answerCard);
        const excluded = excludedKeys.has(cardKey(place)) && !(revealed && isAnswer);
        const stateClass = revealed && isAnswer ? "is-correct" : excluded ? "is-wrong" : "";
        const stateText = revealed && isAnswer ? `<span>${uiText("secret.correct")}</span>`
          : excluded ? `<span class="secret-mark">${wrongKeys.has(cardKey(place)) ? uiText("secret.wrong") : "已排除"}</span>` : "";
        const markState = markMode ? `aria-pressed="${excluded}"` : "";
        return `
          <button class="secret-place-option ${stateClass}" data-card-key="${cardKey(place)}" type="button" ${markState}>
            <b class="secret-place-number">${index + 1}</b>
            ${tokenIconMarkup(place)}
            <strong>${place.name}</strong>
            ${stateText}
          </button>
        `;
      }).join("");
    }

    function solved(option) {
      const board = option.closest(".secret-board");
      board.classList.add("is-solved");
      option.classList.remove("is-wrong");
      option.querySelector(".secret-mark")?.remove();
      option.classList.add("is-correct");
      for (const card of board.querySelectorAll(".secret-place-option")) {
        card.setAttribute("aria-disabled", "true");
        card.tabIndex = -1;
      }
      board.querySelector("[data-secret-mark-mode]").hidden = true;
      board.querySelector("[data-restart-secret]").hidden = false;
      board.querySelector(".secret-candidate-hint").textContent = "成功破案";
    }

    function revealed({ card, places, excludedKeys, wrongKeys }) {
      return `
        <div class="secret-board is-revealed">
          <div class="secret-banner">
            <h2>${uiText("secret.result.title", { name: `<span class="case-answer-name">${card.name}</span>` })}</h2>
            <button class="reveal-action restart-action" data-restart-secret type="button">${uiText("secret.restart")}</button>
          </div>
          <div class="secret-place-options">
            ${placeOptions({ answerCard: card, places, revealed: true, excludedKeys, wrongKeys })}
          </div>
        </div>
      `;
    }

    function setup({
      answerCard,
      deckLabel,
      excludedKeys,
      hasValidAnswer,
      markMode,
      places,
      secretAnswerIndex,
      secretShowAnswerNumber,
      statusText,
      wrongKeys
    }) {
      const total = places.length;
      const remaining = places.filter((place) => !excludedKeys.has(cardKey(place))).length;
      return `
        <div class="secret-board">
          <div class="secret-banner">
            <h2>${uiText("secret.setup.title")}</h2>
            <p>主持人設定秘密編號</p>
            <div class="secret-teacher-panel">
              <label class="secret-answer-field">
                <span>${uiText("secret.answer.label")}</span>
                <input
                  id="secretAnswerIndex"
                  type="${secretShowAnswerNumber ? "text" : "password"}"
                  inputmode="numeric"
                  pattern="[0-9]*"
                  min="1"
                  max="${total}"
                  value="${secretAnswerIndex}"
                  placeholder="1-${total || 0}"
                  autocomplete="off"
                />
              </label>
              <label class="secret-show-toggle">
                <input id="secretShowAnswerNumber" type="checkbox" ${secretShowAnswerNumber ? "checked" : ""} />
                <span>${uiText("secret.showNumber")}</span>
              </label>
              <p class="secret-answer-status" id="secretAnswerStatus">${statusText}</p>
            </div>
            <button class="reveal-action" data-reveal-secret type="button" ${hasValidAnswer ? "" : "disabled"}>${uiText("secret.reveal")}</button>
          </div>
          <div class="secret-candidate-tools">
            <button class="secret-mark-toggle" type="button" data-restart-secret hidden>再來一案</button>
            <button class="secret-mark-toggle" type="button" data-secret-mark-mode aria-pressed="${markMode}">${markMode ? "完成排除" : "排除候選"}</button>
            <p class="secret-candidate-count" role="status">剩餘 <strong>${remaining}</strong> / ${total} 個候選</p>
            <p class="secret-candidate-hint">${markMode ? "點牌排除／恢復" : "點牌猜答案"}</p>
          </div>
          <div class="secret-place-options">
            ${placeOptions({ answerCard, places, revealed: false, excludedKeys, markMode, wrongKeys })}
          </div>
        </div>
      `;
    }

    return Object.freeze({ solved, revealed, setup });
  }

  window.DebateVisionSecretPlaceView = Object.freeze({ create });
})();
