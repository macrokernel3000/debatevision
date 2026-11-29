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
  if (mode === "item-survival") {
    // Return a resumed discussion to resource selection before running the turn.
    while (Number(q(".discussion-desk").dataset.expeditionPhase) > 0) click("[data-expedition-back]");
    click(".expedition-kit-choice");
    for (let phase = 1; phase <= 4; phase++) {
      click("[data-expedition-next]");
      expect(q(".discussion-desk").dataset.expeditionPhase === String(phase), "expedition skipped a phase");
    }
    if (!q(".expedition-teams").hidden) click(".expedition-teams button");
    expect(!q(".expedition-outcome").hidden, "expedition did not show departure");
  }
  if (mode === "importance-duel") {
    expect(q(".duel-judging-bench h3").textContent === "考慮面向", "duel aspect heading is incorrect");
    expect(document.querySelectorAll(".duel-standards button").length === 4, "duel fourth aspect missing");
    click(".duel-standards button:nth-child(4)");
    const custom = q(".duel-custom-standard input");
    custom.value = "長期影響";
    custom.dispatchEvent(new Event("input", { bubbles: true }));
    expect(custom.checkVisibility(), "custom aspect input is hidden");
    for (let phase = 1; phase <= 3; phase++) {
      click("[data-duel-next]");
      expect(q(".discussion-desk").dataset.duelPhase === String(phase), "duel skipped a phase");
    }
    click(".duel-verdicts button");
    expect(q(".discussion-desk").dataset.duelPhase === "4" && Boolean(q(".is-duel-winner")), "duel verdict did not highlight winner");
    expect(q(".duel-outcome").textContent.includes("長期影響"), "duel verdict lost the custom aspect");
  }
  if (mode === "metaphor-compass") {
    click('.discussion-play .discussion-choices button');
    for (let phase = 1; phase <= 3; phase++) {
      click("[data-metaphor-next]");
      expect(q(".discussion-desk").dataset.metaphorPhase === String(phase), "metaphor skipped a phase");
    }
    expect(!q(".metaphor-finish").hidden, "metaphor completion missing");
    click("[data-metaphor-retry]");
    expect(q(".discussion-desk").dataset.metaphorPhase === "0", "metaphor retry did not restart");
  }
  if (["item-survival", "importance-duel", "metaphor-compass", "sales-command"].includes(mode)) {
    expect(history() === before, "discussion actions added draw history");
  }
  if (mode === "where-am-i") {
    if (q(".secret-board.is-revealed")) click("[data-inference-next]");
    click(".secret-place-option:nth-child(2)");
    expect(q("#secretAnswerIndex").value === "2", "host selection did not set the secret");
    click("[data-inference-next]");
    expect(document.body.dataset.inferenceStage === "clues", "inference did not start clues");
    expect(!q(".secret-teacher-panel").getBoundingClientRect().height && q("#secretAnswerIndex").type === "password", "secret answer is exposed");
    click(".secret-place-option:first-child");
    expect(q(".secret-place-option:first-child").classList.contains("is-wrong"), "exclusion did not mark a candidate");
    click("[data-inference-next]");
    click(".secret-place-option:nth-child(2)");
    await settle();
    expect(Boolean(q(".secret-board.is-revealed")), "correct guess did not reveal");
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
    expect(drawn.getBoundingClientRect().bottom <= guidance.getBoundingClientRect().top + 1, "guidance appears before drawn cards");
    expect(Boolean(drawn.compareDocumentPosition(guidance) & Node.DOCUMENT_POSITION_FOLLOWING), "keyboard order puts guidance before cards");
  }
  if (mode === "reality-summon") {
    const roster = q(".summon-roster");
    const brief = q(".summon-brief");
    const turn = q(".summon-turn");
    expect(roster.getBoundingClientRect().bottom <= brief.getBoundingClientRect().top + 1, "summon advice appears before role cards");
    expect(roster.getBoundingClientRect().bottom <= turn.getBoundingClientRect().top + 1, "summon speaking stage appears before role cards");
  }
  const back = q(".play-room-back");
  expect(back?.textContent.includes("活動選單") && getComputedStyle(back).textDecorationLine === "none", "activity back button presentation regressed");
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
