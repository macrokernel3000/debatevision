// This function is serialized into the browser by check-browser-smoke.mjs.
export async function checkPlayJourney(mode) {
  const problems = [];
  const q = (selector) => document.querySelector(selector);
  const click = (selector) => {
    const button = q(selector);
    if (!button || button.disabled || !button.getBoundingClientRect().height) {
      throw new Error(`${mode}: action unavailable ${selector}`);
    }
    button.click();
  };
  const expect = (condition, message) => { if (!condition) problems.push(message); };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
  const history = () => JSON.parse(localStorage.getItem("debatevision-draw-history") || "{}")[mode]?.length || 0;
  const before = history();
  if (["item-survival", "importance-duel", "metaphor-compass"].includes(mode)) {
    expect(q("[data-mobile-partial-redraw]")?.checkVisibility(), "round redraw control missing on this viewport");
    expect(q("[data-mobile-again]")?.checkVisibility(), "round setup control missing on this viewport");
  }
  if (mode === "item-survival") {
    expect(Boolean(q(".expedition-field .battle-card")), "expedition cards missing");
    expect(!q(".expedition-progress, .expedition-kit-choice, [data-expedition-next]"), "expedition still requires staged steps");
  }
  if (mode === "importance-duel") {
    expect(q(".duel-judging-bench h3").textContent === "考慮面向", "duel aspect heading is incorrect");
    expect(document.querySelectorAll(".duel-standards button").length === 4, "duel fourth aspect missing");
    expect(!q(".duel-comparison-settings").open, "comparison settings should start collapsed");
    expect(q(".duel-verdicts").checkVisibility(), "duel verdict should precede optional configuration");
    click(".duel-comparison-settings > summary");
    click(".duel-standards button:nth-child(4)");
    const custom = q(".duel-custom-standard input");
    custom.value = "長期影響";
    custom.dispatchEvent(new Event("input", { bubbles: true }));
    expect(custom.checkVisibility(), "custom aspect input is hidden");
    expect(q(".duel-verdicts").checkVisibility(), "duel verdict should be directly available");
    expect(!q(".duel-speaking-guide").open, "speaking guide should be optional and collapsed");
    click(".duel-verdicts button");
    expect(q(".discussion-desk").dataset.duelPhase === "4" && Boolean(q(".is-duel-winner")), "duel verdict did not highlight winner");
    expect(q(".duel-outcome").textContent.includes("長期影響"), "duel verdict lost the custom aspect");
  }
  if (mode === "metaphor-compass") {
    click('.discussion-play .discussion-choices button');
    click('.metaphor-turn .discussion-choices button:nth-child(3)');
    expect(q(".discussion-desk").dataset.metaphorPhase === "2", "metaphor direction should be freely selectable");
    expect(!q(".metaphor-turn .is-complete"), "unvisited directions should not be marked complete");
    click("[data-metaphor-next]");
    expect(q(".discussion-desk").dataset.metaphorPhase === "3", "metaphor completion missing");
    expect(!q(".metaphor-finish").hidden, "metaphor completion missing");
    click("[data-metaphor-retry]");
    expect(q(".discussion-desk").dataset.metaphorPhase === "0", "metaphor retry did not restart");
  }
  if (["item-survival", "importance-duel", "metaphor-compass", "sales-command"].includes(mode)) {
    expect(history() === before, "discussion actions added draw history");
  }
  if (["importance-duel", "metaphor-compass"].includes(mode)) {
    const locks = [...document.querySelectorAll("#cardGrid .mobile-result-lock:not(:disabled)")];
    const original = locks.map(button => button.getAttribute("aria-pressed"));
    locks.forEach(button => { if (button.getAttribute("aria-pressed") !== "true") button.click(); });
    const phase = JSON.stringify(q(".discussion-desk").dataset);
    const cards = [...document.querySelectorAll("#cardGrid .battle-card")].map(card => card.dataset.cardKey).join("|");
    const roundIds = () => (JSON.parse(localStorage.getItem("debatevision-draw-history") || "{}")[mode] || []).map(row => row.id).join("|");
    const beforeIds = roundIds();
    click("[data-mobile-partial-redraw]");
    await settle();
    expect(history() === before, "all-locked redraw created a duplicate round");
    expect(roundIds() === beforeIds, "all-locked redraw changed the saved round IDs");
    expect(JSON.stringify(q(".discussion-desk").dataset) === phase, "all-locked redraw reset the discussion phase");
    expect(cards === [...document.querySelectorAll("#cardGrid .battle-card")].map(card => card.dataset.cardKey).join("|"), "all-locked redraw replaced cards");
    expect(q("[data-draw-notice]")?.checkVisibility(), "all-locked redraw did not explain the blocked action");
    locks[0].click();
    expect(!q("[data-draw-notice]"), "unlocking left the all-locked notice visible");
    locks.forEach((button, index) => { if (button.getAttribute("aria-pressed") !== original[index]) button.click(); });
  }
  if (mode === "where-am-i") {
    if (q(".secret-board.is-revealed, .secret-board.is-solved")) click("[data-restart-secret]");
    click(".secret-place-option:nth-child(2)");
    expect(q("#secretAnswerIndex").value === "2", "host selection did not set the secret");
    click("[data-inference-next]");
    expect(document.body.dataset.inferenceStage === "clues", "inference did not start clues");
    expect(!q(".secret-teacher-panel").getBoundingClientRect().height && q("#secretAnswerIndex").type === "password", "secret answer is exposed");
    click(".secret-place-option:first-child");
    expect(q(".secret-place-option:first-child").classList.contains("is-wrong"), "direct guess did not mark a wrong candidate");
    click(".secret-place-option:nth-child(2)");
    await settle();
    expect(Boolean(q(".secret-board.is-solved")) && q(".case-solved-dialog").open && !q(".secret-board.is-revealed"), "correct guess did not keep the board and open congratulations");
    click("[data-solved-close]");
  }
  if (mode === "debate-board") {
    const input = q('[data-debate-field="topic"]');
    input.value = "我們要先探索哪一座島？";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    click("[data-forum-next]");
    expect(document.body.dataset.forumStage === "debate" && q("#debateBoardPanel").classList.contains("is-projecting"), "forum did not enter the speaking stage");
    click('[data-forum-speaker="pro"]');
    await settle();
    expect(q('[data-stopwatch-toggle="pro"]').textContent === "暫停", "pro timer did not start");
    click('[data-forum-speaker="con"]');
    expect(q('[data-stopwatch-toggle="con"]').textContent === "暫停" && q('[data-stopwatch-toggle="pro"]').textContent === "開始", "speaker switch did not swap timers");
    click("[data-forum-next]");
    expect(document.body.dataset.forumStage === "closing" && !q(".forum-closing").hidden, "forum recap missing");
    expect(q('[data-stopwatch-toggle="con"]').textContent === "開始", "forum closing left a timer running");
    click("[data-forum-rematch]");
    expect(q('[data-stopwatch-display="pro"]').textContent === "00:00.0" && q('[data-stopwatch-display="con"]').textContent === "00:00.0", "forum rematch kept old totals");
    click("[data-forum-next]");
  }
  if (mode === "card-dictionary") {
    click('button[data-dictionary-stage="pools"]');
    const pool = q("[data-dictionary-deck]");
    if (!pool.checked) pool.click();
    else click('button[data-dictionary-stage="cards"]');
    await settle();
    const card = q("[data-dictionary-card-key]:not(:checked)");
    card?.click();
    click("[data-dictionary-journey-next]");
    expect(document.body.dataset.dictionaryStage === "table" && Boolean(q("#dictionaryResult .battle-card")), "dictionary did not reach saved table");
  }
  const guidance = q(".cards-zone > .discussion-desk, .cards-zone > .sales-desk");
  const drawn = q(".cards-zone > .round-result");
  if (guidance && drawn && guidance.checkVisibility()) {
    const cardsBox = drawn.getBoundingClientRect();
    const adviceBox = guidance.getBoundingClientRect();
    const cardsAbove = cardsBox.bottom <= adviceBox.top + 1;
    const cardsLeadLeft = cardsBox.right <= adviceBox.left + 1 && cardsBox.top <= adviceBox.top + 1 && cardsBox.width >= adviceBox.width;
    expect(cardsAbove || cardsLeadLeft, "drawn cards must lead guidance vertically or dominate the left column");
    expect(Boolean(drawn.compareDocumentPosition(guidance) & Node.DOCUMENT_POSITION_FOLLOWING), "keyboard order puts guidance before cards");
  }
  if (mode === "reality-summon") {
    const roster = q(".summon-roster");
    const brief = q(".summon-brief");
    const turn = q(".summon-turn");
    const cards = roster.querySelector(".combo-results");
    if (innerWidth <= 560) expect(brief.getBoundingClientRect().bottom <= cards.getBoundingClientRect().top + 1, "summon mission summary should precede roles on mobile");
    for (const advice of roster.querySelectorAll("details:not([hidden])")) expect(cards.getBoundingClientRect().bottom <= advice.getBoundingClientRect().top + 1, "summon role cards should precede optional advice");
    expect(roster.getBoundingClientRect().bottom <= turn.getBoundingClientRect().top + 1, "summon speaking stage appears before role cards");
  }
  expect(!q(".play-room-back, #tabletopBack"), "duplicate activity menu entry returned");
  expect(q(".brand-lockup")?.checkVisibility(), "header home link missing");
  expect(document.documentElement.scrollWidth <= document.documentElement.clientWidth, "journey caused horizontal page overflow");
  return problems;
}

export async function checkSceneFailureRecovery() {
  const api = window.DebateVisionMobileApi;
  const button = document.querySelector("[data-scene-draw]");
  const decks = [...api.selectedImportanceDecks];
  const historyCount = () => JSON.parse(localStorage.getItem("debatevision-draw-history") || "{}")["importance-duel"]?.length || 0;
  const before = historyCount();
  for (const deck of decks) api.selectedKeysForDeck(deck).clear();
  api.renderAll();
  button.click();
  const busy = button.disabled && button.getAttribute("aria-busy") === "true";
  await new Promise((resolve) => setTimeout(resolve, 650));
  const visible = (selector) => document.querySelector(selector)?.checkVisibility();
  const warning = document.querySelector(".scene-draw-status");
  const failureVisible = visible(".scene-draw-status") && warning.textContent.trim() && visible("[data-scene-draw]") && visible("[data-scene-settings]");
  const unchanged = historyCount() === before;
  document.querySelector("[data-scene-settings]").click();
  const settingsOpen = document.querySelector("[data-scene-settings]").getAttribute("aria-expanded") === "true";
  for (const deck of decks) api.resetDeckSelectionToDefault(deck);
  api.renderAll();
  document.querySelector("[data-scene-settings]").click();
  button.click();
  await new Promise((resolve) => setTimeout(resolve, 650));
  const recovered = document.body.dataset.discussionScreen === "round" && document.querySelector(".duel-board .battle-card") && !warning.textContent.trim();
  return [!busy && "graphical draw did not show busy state", !failureVisible && "empty-pool warning or recovery controls were hidden", !unchanged && "failed draw wrote a history record", !settingsOpen && "empty-pool settings did not open", !recovered && "draw did not recover after refilling the pool"].filter(Boolean);
}
export function checkSceneLoadout() {
  const launch = document.querySelector(".illustrated-launch");
  if (!launch) return [];
  const problems = [];
  const amount = launch.querySelector("[data-scene-count]");
  if (amount) {
    const before = Number(amount.value);
    const plus = launch.querySelector('[data-scene-count-step="1"]');
    const minus = launch.querySelector('[data-scene-count-step="-1"]');
    if (!plus.disabled) {
      plus.click();
      if (Number(amount.value) !== before + 1) problems.push("scene count stepper did not increase actual loadout");
      minus.click();
      if (Number(amount.value) !== before) problems.push("scene count stepper did not restore loadout");
    }
  }
  const seat = launch.querySelector('[data-scene-deck="red"]');
  if (seat && window.DebateVisionMobileApi.isMobileAppView()) {
    const settings = document.querySelector("[data-scene-settings]");
    const wasOpen = settings.getAttribute("aria-expanded") === "true";
    seat.click();
    if (settings.getAttribute("aria-expanded") !== "true") return [...problems, "arena shared-pool summary did not open settings"];
    const choices = [...document.querySelectorAll("#mobileSurvivalDashboard [data-mobile-generic-deck-toggle]")];
    if (choices.length !== 10) return [...problems, "arena settings should retain all ten native pool choices"];
    const before = [...window.DebateVisionMobileApi.selectedImportanceDecks].sort().join("|");
    const other = choices.find((button) => button.getAttribute("aria-pressed") === "false");
    if (!other) return [...problems, "arena mobile pool cannot exercise multiple selection"];
    const deck = other.dataset.mobileGenericDeckToggle;
    other.click();
    const native = () => document.querySelector(`#mobileSurvivalDashboard [data-mobile-generic-deck-toggle="${deck}"]`);
    if (!window.DebateVisionMobileApi.selectedImportanceDecks.has(deck) || native()?.getAttribute("aria-pressed") !== "true") problems.push("arena settings did not update native multiple selection");
    const red = launch.querySelector('[data-scene-deck="red"] strong').textContent;
    const blue = launch.querySelector('[data-scene-deck="blue"] strong').textContent;
    if (red !== blue) problems.push("mobile red and blue summaries should describe the same shared pool");
    native().click();
    if ([...window.DebateVisionMobileApi.selectedImportanceDecks].sort().join("|") !== before) problems.push("arena mobile pools did not restore selection");
    if (!wasOpen) settings.click();
  } else if (seat) {
    const dialog = document.querySelector(".scene-deck-dialog");
    const current = (side) => document.querySelector(`#fixedPools [data-importance-${side}][aria-pressed="true"]`)?.getAttribute(`data-importance-${side}`);
    for (const side of ["red", "blue"]) {
      const opposite = side === "red" ? "blue" : "red";
      const original = current(side);
      const untouched = current(opposite);
      const change = launch.querySelector(`[data-scene-deck="${side}"] small`);
      if (!change || change.getBoundingClientRect().height < 44) problems.push(`${side} deck control is missing or too short`);
      change?.click();
      if (!dialog.open) return [...problems, `${side} deck selection did not open`];
      const other = dialog.querySelector('[data-scene-deck-option][aria-pressed="false"]');
      const chosen = other.dataset.sceneDeckOption;
      other.click();
      if (dialog.open || current(side) !== chosen || current(opposite) !== untouched) problems.push(`${side} deck did not change independently`);
      change.click();
      dialog.querySelector(`[data-scene-deck-option="${original}"]`).click();
      if (dialog.open || current(side) !== original || current(opposite) !== untouched) problems.push(`${side} deck did not restore independently`);
    }
  }
  return problems;
}

// Start on a freshly loaded mobile duel so desktop controls have never been rendered.
export async function checkDuelViewportChange({ resize, evaluate, waitFor }) {
  const problems = [];
  const history = 'JSON.parse(localStorage.getItem("debatevision-draw-history") || "{}")["importance-duel"]?.map(row => row.id) || []';
  const changeWidth = async (width) => {
    await resize(width);
    await waitFor(() => evaluate(`innerWidth === ${width}`));
    await evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))");
  };
  await changeWidth(1000);
  await evaluate('document.querySelector(\'[data-scene-deck="red"]\').click()');
  if (!await evaluate('document.querySelector(".scene-deck-dialog").open && Boolean(document.querySelector("[data-scene-deck-option]"))')) {
    problems.push("mobile to desktop opened an empty arena deck dialog");
  }
  await changeWidth(390);
  if (!await evaluate(`!document.querySelector(".scene-deck-dialog").open && document.querySelector('[data-scene-deck="red"]')?.checkVisibility()`)) {
    problems.push("desktop dialog did not yield to mobile shared-pool summaries");
  }
  const before = await evaluate(history);
  const busy = await evaluate('(() => { document.querySelector("[data-scene-draw]").click(); return document.querySelector("#drawButton").disabled; })()');
  if (!busy) problems.push("draw did not start before resizing");
  await changeWidth(1000);
  await waitFor(() => evaluate('!document.querySelector("#drawButton").disabled'));
  // The history writer flushes after the cards have been dealt.
  try {
    await waitFor(async () => (await evaluate(history))[0] !== before[0]);
  } catch { return [...problems, "resizing canceled the pending duel draw"]; }
  const after = await evaluate(history);
  if (!await evaluate('Boolean(document.querySelector(".duel-stage"))') || after.filter((id) => !before.includes(id)).length !== 1) {
    problems.push("resizing a pending draw did not produce exactly one recorded match");
  }
  return problems;
}
