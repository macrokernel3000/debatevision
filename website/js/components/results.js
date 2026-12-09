(() => {
  const recoveryActions = '<span class="pool-recovery-actions"><button type="button" data-pool-recovery="reset">重置卡池</button><button type="button" data-pool-recovery="choose">重新選牌</button></span>';
  const reset = document.querySelector("#resetActivePool");
  function syncResetControls() {
    const label = reset.classList.contains("is-confirming") ? reset.textContent : "重置卡池";
    for (const button of document.querySelectorAll('[data-pool-recovery="reset"]')) {
      if (button.textContent !== label) button.textContent = label;
    }
  }
  new MutationObserver(syncResetControls).observe(reset, {attributes:true, attributeFilter:["class"], childList:true, subtree:true});
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-pool-recovery]");
    if (!button) return;
    if (button.dataset.poolRecovery === "reset") {
      reset.click();
      return;
    }
    document.querySelector('[data-sales-screen-link="setup"], [data-discussion-link="setup"]')?.click();
    const api = window.DebateVisionMobileApi;
    if (api?.isMobileAppView()) {
      document.body.classList.remove("has-mobile-draw-result", "show-mobile-history");
      document.body.classList.add("scene-settings-open");
      document.querySelector("[data-scene-settings]")?.setAttribute("aria-expanded", "true");
      const decks = document.querySelector("#mobileSurvivalDashboard");
      if (decks) {
        decks.scrollIntoView({block:"start",behavior:"instant"});
        decks.querySelector("button")?.focus({preventScroll:true});
      } else api.openMobileCardModal(api.activeLibrary);
    }
    else {
      const pool = document.querySelector(".library-band");
      pool.open = true;
      pool.querySelector("summary").focus({preventScroll:true});
      pool.scrollIntoView({block:"start",behavior:"instant"});
    }
  });
  function create({ cardKey, container, cardMarkup, resultControlFor }) {
    const control = (card, slot, title = "卡牌") => ({
      resultControl: resultControlFor?.(card, slot, title)
    });
    function empty(message) {
      container.innerHTML = `<div class="empty-state">${message}</div>`;
    }

    function warning(message) {
      container.querySelector(".round-warning")?.remove();
      if (!container.querySelector(".battle-card")) container.replaceChildren();
      container.insertAdjacentHTML("afterbegin", `<div class="empty-state round-warning" role="alert"><strong>${message}</strong>${recoveryActions}</div>`);
      syncResetControls();
    }

    function cards(cardsToRender) {
      container.innerHTML = `<div class="combo-results">${cardsToRender.map((card, index) => cardMarkup(card, "", control(card, `card-${index}`, card.deckLabel))).join("")}</div>`;
    }

    function combo(stage, cardsToRender, options = {}) {
      const showStageInResults = !options.hideStageInResults;
      const showStageInDesktopResults = showStageInResults && !options.hideStageInDesktopResults;
      const desktopStage = stage && showStageInDesktopResults
        ? cardMarkup(stage, "environment-card mobile-stage-result", options.stageCardOptions || control(stage, "stage", stage.deckLabel))
        : "";
      const mobileStage = stage && showStageInResults
        ? cardMarkup(stage, "environment-card mobile-stage-banner", options.stageCardOptions || control(stage, "stage", stage.deckLabel))
        : "";
      container.innerHTML = `
        <div class="combo-board">
          <div class="mobile-stage-lane">${mobileStage}</div>
          <div class="combo-results">
            ${desktopStage}
            ${cardsToRender.map((card, index) => cardMarkup(card, "", options.cardOptions?.(card) || control(card, `card-${index}`, card.deckLabel))).join("")}
          </div>
        </div>
      `;
    }

    function survival(stage, cardsToRender, locks) {
      combo(stage, cardsToRender, {
        hideStageInDesktopResults: true,
        stageCardOptions: stage ? {
          resultControl: {
            key: "environment",
            locked: locks.environment,
            title: "異境",
            desktopCompact: true
          }
        } : {},
        cardOptions: (card) => ({
          resultControl: {
            key: cardKey(card),
            locked: locks.cards.has(cardKey(card)),
            title: card.deckLabel || "資源卡",
            desktopCompact: true
          }
        })
      });
    }

    function duel(cardsToRender) {
      container.innerHTML = `
        <div class="duel-board">
          ${cardMarkup(cardsToRender[0], "", control(cardsToRender[0], "red", "紅角"))}
          <div class="vs-badge">VS</div>
          ${cardMarkup(cardsToRender[1], "", control(cardsToRender[1], "blue", "藍角"))}
        </div>
      `;
    }

    function metaphor({ left, relation, right, guideTitle, guideBody, fixedPrefix, fixedRelation }) {
      const slotOptions = (card, slot, title, fixed) => fixed
        ? { resultControl: { locked: true, fixed: true, compact: true, title } }
        : control(card, slot, title);
      container.innerHTML = `
        <div class="metaphor-board">
          <article class="metaphor-sentence">
            <span>${left.name}</span>
            <strong>${relation.name}</strong>
            <span>${right.name}</span>
          </article>
          <div class="metaphor-guide">
            <p>${guideTitle}</p>
            <p>${guideBody}</p>
          </div>
          <div class="metaphor-cards">
            ${cardMarkup(left, "", slotOptions(left, "prefix", "前綴", fixedPrefix))}
            ${cardMarkup(relation, "relation-card", slotOptions(relation, "relation", "介係", fixedRelation))}
            ${cardMarkup(right, "", control(right, "suffix", "後綴"))}
          </div>
        </div>
      `;
    }

    function salesPair({ leftLabel, leftCards, rightLabel, rightCard, variant }) {
      container.innerHTML = `
        <div class="sales-result-board" data-sales-variant="${variant}">
          <section class="sales-result-slot is-product">
            <p class="sales-result-label">${leftLabel}</p>
            <div class="sales-result-cards">
              ${leftCards.map((card, index) => cardMarkup(card, "", control(card, `product-${index}`, "我的產品"))).join("")}
            </div>
          </section>
          <div class="sales-result-link" aria-hidden="true">→</div>
          <section class="sales-result-slot is-challenge">
            <p class="sales-result-label">${rightLabel}</p>
            <div class="sales-result-cards">
              ${cardMarkup(rightCard, "", control(rightCard, "challenge", rightLabel))}
            </div>
          </section>
        </div>
      `;
    }

    return Object.freeze({ cards, combo, duel, empty, metaphor, salesPair, survival, warning });
  }

  window.DebateVisionResults = Object.freeze({ create });
})();
