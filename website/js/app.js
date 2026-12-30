const decks = window.DEBATE_DECKS;
const modes = window.DEBATE_MODES;
const modeLifecycle = window.DEBATE_MODE_LIFECYCLE || {};
const modeControllers = window.DEBATE_MODE_CONTROLLERS || {};
const { iconFor } = window;
const { text: uiText, renderStatic: renderStaticUiText } = window.DEBATE_UI_TEXT;
if (!decks.needs && decks.concepts) {
  decks.needs = {
    label: "需求卡",
    icon: "◇",
    cards: (decks.concepts.cards || []).filter((card) => (card.rarity || "") === "需求")
  };
}
const URL_PARAMS = new URLSearchParams(window.location.search);
const EDIT_MODE = URL_PARAMS.get("edit") === "1";
const REQUESTED_MODE_ID = document.body.dataset.playMode || URL_PARAMS.get("mode") || "";
const historyService = window.DEBATE_HISTORY_SERVICE.create();
const imageService = window.DEBATE_IMAGE_SERVICE.create({
  baseLayouts: window.DEBATE_IMAGE_LAYOUTS || {},
  editMode: EDIT_MODE
});
const uiState = window.DEBATE_STATE.create({
  resetConfirmActive: false,
  resetConfirmTimer: null
});
const salesState = window.DEBATE_STATE.create({
  variant: "supply",
  noConcept: false,
  audienceDeck: "creatures"
});
const metaphorState = window.DEBATE_STATE.create({
  variant: "concrete",
  prefixDeck: "",
  suffixDeck: "",
  lifePrefixLocked: true,
  locks: { prefix: false, relation: false, suffix: false },
  currentCards: null
});
const survivalState = window.DEBATE_STATE.create({
  variant: "survival",
  deckSelection: new Set(["items"]),
  groupCount: 3,
  counts: {
    items: 1,
    roles: 1,
    creatures: 1,
    aliens: 1,
    powers: 1,
    specialists: 1
  },
  lockEnvironment: false,
  noEnvironment: false
});
const survivalResultState = window.DEBATE_STATE.create({
  kind: "",
  environment: null,
  cards: [],
  groups: [],
  locks: { environment: false, cards: new Set() },
  notice: ""
});
const drawState = window.DEBATE_STATE.create({
  drawing: false,
  spinInterval: 0,
  spinTimeout: 0,
  stageCard: null
});
const summonState = window.DEBATE_STATE.create({
  categorySelection: new Set(["異族", "超能", "特職"])
});
const importanceState = window.DEBATE_STATE.create({
  selectedDecks: new Set(),
  redDeck: "",
  blueDeck: ""
});
const genericLockState = window.DEBATE_STATE.create({ byMode: {} });

function genericLockBucket() {
  return genericLockState.byMode[activeMode.id] ||= { locks: new Set(), cards: {} };
}

function lockedResultCard(slot, allowedDeckIds = []) {
  const bucket = genericLockBucket();
  const card = bucket.locks.has(slot) ? bucket.cards[slot] : null;
  if (!card) return null;
  return !allowedDeckIds.length || allowedDeckIds.includes(card.deckId) ? card : null;
}

function drawWithLockedSlots(prefix, count, pool, eligible = () => true) {
  const cards = Array.from({ length: count }, (_, index) => lockedResultCard(`${prefix}-${index}`)).map((card) => card && eligible(card) ? card : null);
  const usedKeys = new Set(cards.filter(Boolean).map(cardKey));
  const replacements = pickFromPool(pool.filter((card) => !usedKeys.has(cardKey(card))), cards.filter((card) => !card).length);
  let replacementIndex = 0;
  return cards.map((card) => card || replacements[replacementIndex++]).filter(Boolean);
}

function genericResultControl(card, slot, title) {
  const bucket = genericLockBucket();
  if (bucket.cards[slot] && cardKey(bucket.cards[slot]) !== cardKey(card)) bucket.locks.delete(slot);
  bucket.cards[slot] = card;
  return {
    key: slot,
    locked: bucket.locks.has(slot),
    title: title || card.deckLabel || "卡牌",
    compact: true
  };
}
const DEFAULT_IMAGE_LAYOUT = imageService.defaultLayout;
const {
  targetForCard: editTargetForCard,
  layoutForTarget,
  minScaleForTarget,
  setLayoutForTarget,
  imageStyleForTarget,
  exportableLayouts
} = imageService;

let activeMode = modes.find((mode) => mode.id === (REQUESTED_MODE_ID || URL_PARAMS.get("pick"))) || modes[0];
let activeLibrary = activeMode.primaryDeck;
let activeSecondaryLibrary = activeMode.secondaryDeck || "";
let activePreview = activeMode.secondaryDeck || activeMode.primaryDeck;

const modeGrid = document.querySelector("#modeGrid");
const activityMenuToggle = document.querySelector("#activityMenuToggle");
const activityMenu = document.querySelector("#activityMenu");
const activityMenuPanel = activityMenu?.querySelector(".activity-menu-panel");
const mobileHomeScreen = document.querySelector("#mobileHomeScreen");
const mobileHomeGrid = document.querySelector("#mobileHomeGrid");
const playArea = document.querySelector(".play-area");
const controlBand = document.querySelector(".control-band");
const cardDictionaryPanel = document.querySelector(".card-dictionary-panel");
const historyPanel = document.querySelector(".history-panel");
const libraryBand = document.querySelector(".library-band");
const mobileModeBanner = document.querySelector("#mobileModeBanner");
const mobileModeEmblem = document.querySelector("#mobileModeEmblem");
const mobileModeTrack = document.querySelector("#mobileModeTrack");
const mobileModeTitle = document.querySelector("#mobileModeTitle");
const mobileModeRule = document.querySelector("#mobileModeRule");
const mobileSurvivalDashboard = document.querySelector("#mobileSurvivalDashboard");
const mobileResultActions = document.querySelector("#mobileResultActions");
const mobileCardModal = document.querySelector("#mobileCardModal");
const mobileCardModalTitle = document.querySelector("#mobileCardModalTitle");
const mobileCardModalList = document.querySelector("#mobileCardModalList");
const mobileArtModal = document.querySelector("#mobileArtModal");
const mobileArtModalTitle = document.querySelector("#mobileArtModalTitle");
const mobileArtPreview = document.querySelector("#mobileArtPreview");
const desktopCardDetail = document.querySelector("#desktopCardDetail");
const desktopCardDetailContent = document.querySelector("#desktopCardDetailContent");
const deckSelect = document.querySelector("#deckSelect");
const primaryDeckField = document.querySelector("#primaryDeckField");
const secondaryDeckSelect = document.querySelector("#secondaryDeckSelect");
const secondaryDeckField = document.querySelector("#secondaryDeckField");
const primaryDeckLabel = document.querySelector("#primaryDeckLabel");
const secondaryDeckLabel = document.querySelector("#secondaryDeckLabel");
const fixedPools = document.querySelector("#fixedPools");
const drawCount = document.querySelector("#drawCount");
const drawCountField = drawCount.closest(".field");
const drawCountLabel = drawCountField.querySelector("[data-ui-text]");
const drawButton = document.querySelector("#drawButton");
const quickResetActivePool = document.querySelector("#quickResetActivePool");
const reel = document.querySelector("#reel");
const cardGrid = document.querySelector("#cardGrid");
const drawHistory = document.querySelector("#drawHistory");
const cardDictionary = document.querySelector("#cardDictionary");
const drawDictionaryCards = document.querySelector("#drawDictionaryCards");
const clearDictionaryDecks = document.querySelector("#clearDictionaryDecks");
const dictionaryResult = document.querySelector("#dictionaryResult");
const libraryTools = document.querySelector("#libraryTools");
const tokenCloud = document.querySelector("#tokenCloud");
const selectAllCards = document.querySelector("#selectAllCards");
const clearCards = document.querySelector("#clearCards");
const resetActivePool = document.querySelector("#resetActivePool");
const scenePreview = document.querySelector("#scenePreview");
const sceneEmblem = document.querySelector("#sceneEmblem");
const sceneBadge = document.querySelector("#sceneBadge");
const sceneTitle = document.querySelector("#sceneTitle");
const sceneDescription = document.querySelector("#sceneDescription");
const controlNote = document.querySelector("#controlNote");
const dictionaryDeckOrder = ["worlds", "creatures", "items", "roles", "locations", "celebrities", "needs", "concepts", "relations", "missions", "summons"];
const derivedDeckIds = new Set(["needs"]);
const hiddenImportanceDecks = new Set([...derivedDeckIds]);
const hiddenSalesAudienceDecks = new Set(["items", "needs", "concepts", "relations", "missions"]);

function editTargetForMode(mode = activeMode) {
  return imageService.targetForMode(mode);
}

function layoutFor(card) {
  return layoutForTarget(editTargetForCard(card));
}

function imageStyleFor(card) {
  return imageStyleForTarget(editTargetForCard(card));
}

function lifecycleFor(mode = activeMode) {
  return {
    ...(modeLifecycle.default || {}),
    ...(modeLifecycle[mode?.id] || {})
  };
}

function normalizeCard(raw, deckId) {
  const card = typeof raw === "object" ? raw : { name: raw[0], lore: raw[1] };
  return {
    ...card,
    deckId,
    deckLabel: decks[deckId].label,
    deckIcon: decks[deckId].icon,
    hooks: buildHooks(card.name, deckId, card.rarity)
  };
}

const cardHooks = window.DEBATE_CARD_HOOKS.create({
  getActiveMode: () => activeMode,
  getMetaphorVariant: () => metaphorState.variant
});
const {
  build: buildHooks,
  dictionary: dictionaryHooks,
  withEnvironment: cardWithEnvironmentHooks,
  withSalesNeed: cardWithSalesNeedHooks,
  withSalesStory: cardWithSalesStoryHooks,
  withSalesTarget: cardWithSalesTargetHooks
} = cardHooks;

const summonCategories = ["異族", "超能", "特職"];
const deckCore = window.DEBATE_DECK_CORE.create({
  decks,
  getActiveMode: () => activeMode,
  normalizeCard,
  summonCategories
});
const {
  cardKey,
  cardsFrom,
  ensureDeckSelection,
  pickFrom,
  pickFromAvailable,
  pickFromPool,
  raritiesFrom,
  rarityDisplayName,
  resetDeckSelectionToDefault,
  selectedCardsFrom,
  selectedCount,
  selectedKeysForDeck,
  setCardsSelection,
  setDeckSelection
} = deckCore;
const historyReplay = window.DEBATE_HISTORY_REPLAY.create({
  cardKey,
  cardsFrom,
  normalizeCard,
  withEnvironmentHooks: cardWithEnvironmentHooks
});
const survivalResultService = window.DEBATE_SURVIVAL_RESULT_SERVICE.create({
  cardKey,
  pickFromPool,
  selectedCardsFrom,
  withEnvironmentHooks: cardWithEnvironmentHooks
});

function summonCategoryLabel(category) {
  return `${category}卡`;
}

function selectedSummonCards() {
  return selectedCardsFrom("summons").filter((card) => summonState.categorySelection.has(card.rarity || ""));
}

function defaultSummonCategorySelection(mode = activeMode) {
  return mode.cardMode === "salesPitch"
    ? new Set(["異族"])
    : new Set(["異族", "超能", "特職"]);
}

function selectedSalesAudienceCards() {
  ensureSalesAudienceDeck();
  if (salesState.audienceDeck === "summons") return selectedSummonCards();
  return selectedCardsFrom(salesState.audienceDeck);
}

function orderedDeckIds(options = {}) {
  const includeDerived = Boolean(options.includeDerived);
  const preferred = [
    ...dictionaryDeckOrder.filter((deckId) => decks[deckId]),
    ...Object.keys(decks).filter((deckId) => !dictionaryDeckOrder.includes(deckId))
  ];
  return preferred.filter((deckId, index, list) => (
    list.indexOf(deckId) === index &&
    decks[deckId] &&
    (includeDerived || !derivedDeckIds.has(deckId))
  ));
}

function salesAudienceDeckIds() {
  const configuredDecks = activeMode.salesAudienceDecks;
  return Array.isArray(configuredDecks) ? configuredDecks.filter((deckId, index, list) => decks[deckId] && list.indexOf(deckId) === index) : orderedDeckIds().filter((deckId) => !hiddenSalesAudienceDecks.has(deckId));
}

function defaultSalesAudienceDeck() {
  const audienceDecks = salesAudienceDeckIds();
  if (audienceDecks.includes("summons")) return "summons";
  return audienceDecks[0] || "";
}

function ensureSalesAudienceDeck() {
  const audienceDecks = salesAudienceDeckIds();
  if (audienceDecks.includes(salesState.audienceDeck)) return;
  salesState.audienceDeck = defaultSalesAudienceDeck();
}

function salesVariantLabel(variant = salesState.variant) {
  return {
    supply: "供需版",
    story: "故事版",
    target: "目標版"
  }[variant] || "供需版";
}

function salesVariantRule(variant = salesState.variant) {
  return {
    supply: "供需版：你的產品如何滿足客戶們的專屬需求？",
    story: "故事版：先抽概念，再抽商品，替商品鋪陳一個有記憶點的故事。",
    target: "目標版：先抽目標，再抽商品，判斷產品該怎麼賣給不同客戶。"
  }[variant] || activeMode.controlRule || uiText("control.note.default");
}

function modeStatusKey(mode = activeMode) {
  if (mode.cardMode === "itemEnvironment") {
    if (survivalState.variant === "battle") return "battle";
    if (survivalState.noEnvironment) return "survival_no_environment";
    return "survival";
  }

  if (mode.cardMode === "salesPitch") {
    if (salesState.variant === "story" && salesState.noConcept) return "story_no_concept";
    if (salesState.variant === "target") return `target_${salesState.audienceDeck}`;
    return salesState.variant;
  }

  if (mode.cardMode === "metaphorCompass") return metaphorState.variant;
  if (mode.cardMode === "importanceDuel") return "duel";
  if (mode.cardMode === "secretPlace") return activeLibrary ? `deck_${activeLibrary}` : "default";
  if (mode.cardMode === "summonMission") return "summon";
  if (mode.cardMode === "cardDictionary") return "dictionary";
  return "default";
}

function modeStatusText(mode = activeMode) {
  const rules = mode.statusRules || {};
  const key = modeStatusKey(mode);
  const fallbackKey = key.startsWith("target_")
    ? "target"
    : key.startsWith("deck_")
      ? "default"
      : "";
  return rules[key]
    || (fallbackKey ? rules[fallbackKey] : "")
    || rules.default
    || mode.controlRule
    || (mode.cardMode === "salesPitch" ? salesVariantRule() : "")
    || uiText("control.note.default");
}

function availableDeckIdsForMode(mode = activeMode) {
  if (mode.cardMode === "importanceDuel") return importanceAvailableDeckIds(mode);
  if (mode.cardMode === "secretPlace" || mode.cardMode === "cardDictionary") return orderedDeckIds();
  if (Array.isArray(mode.availableDecks) && mode.availableDecks.length) {
    return mode.availableDecks.filter((deckId) => decks[deckId]);
  }
  if (mode.cardMode === "metaphorCompass") {
    return [mode.secondaryDeck, ...metaphorAllDeckOptions(mode)].filter((deckId) => deckId && decks[deckId]);
  }
  if (Array.isArray(mode.variantDecks) && mode.variantDecks.length) {
    const survivalExtraDecks = mode.cardMode === "itemEnvironment" ? ["creatures", "summons"] : [];
    return [mode.secondaryDeck, ...mode.variantDecks, ...survivalExtraDecks]
      .filter((deckId, index, list) => deckId && decks[deckId] && list.indexOf(deckId) === index);
  }
  if (mode.cardMode === "salesPitch") {
    return ["items", "needs", "concepts", ...salesAudienceDeckIds()]
      .filter((deckId, index, list) => decks[deckId] && list.indexOf(deckId) === index);
  }
  return [mode.secondaryDeck, mode.primaryDeck].filter(Boolean);
}

function shouldSwitchPrimaryDeckWithPreview(mode = activeMode) {
  return Array.isArray(mode.availableDecks) && mode.availableDecks.length && !mode.secondaryDeck;
}

function primaryVariantDeckIds(mode = activeMode) {
  if (Array.isArray(mode.variantDecks) && mode.variantDecks.length) {
    return mode.variantDecks.filter((deckId) => decks[deckId]);
  }
  if (mode.cardMode === "importanceDuel") {
    return importanceAvailableDeckIds(mode);
  }
  return [];
}

function variantLabel(deckId) {
  return activeMode.variantLabels?.[deckId] || (decks[deckId]?.label || deckId).replace(/卡$/, "");
}

function deckTone(deckId) {
  const baseDeck = String(deckId || "").split(":")[0];
  const tones = {
    worlds: "worlds",
    items: "items",
    roles: "roles",
    creatures: "creatures",
    locations: "locations",
    concepts: "concepts",
    relations: "relations",
    celebrities: "celebrities",
    summons: "summons",
    missions: "missions",
    needs: "needs"
  };
  return tones[baseDeck] || "default";
}

function resetModeSelections() {
  for (const deckId of availableDeckIdsForMode()) {
    resetDeckSelectionToDefault(deckId);
  }
  resetImportanceDeckSelection();
}

function markDrawn(cards) {
  for (const card of cards) {
    selectedKeysForDeck(card.deckId).delete(cardKey(card));
  }
}

function historyScope() {
  return activeMode.id;
}

function historyVariantLabel() {
  if (activeMode.cardMode === "itemEnvironment") {
    return survivalState.variant === "battle"
      ? `冒險版：${survivalState.groupCount} 組`
      : `求生版：${survivalActiveDeckIds().map((deckId) => variantLabel(deckId)).join(" + ")}`;
  }
  if (activeMode.cardMode === "salesPitch") {
    return salesVariantLabel();
  }
  if (activeMode.cardMode === "metaphorCompass") {
    const variantLabel = metaphorVariantLabel();
    const prefixLabel = decks[metaphorState.prefixDeck]?.label || "";
    const suffixLabel = decks[metaphorState.suffixDeck]?.label || "";
    if (metaphorState.variant === "concrete") return `${variantLabel}：人生 → ${suffixLabel}`;
    return prefixLabel && suffixLabel ? `${variantLabel}：${prefixLabel} → ${suffixLabel}` : variantLabel;
  }
  if (activeMode.cardMode === "secretPlace") return decks[activeLibrary]?.label || "";
  if (activeMode.cardMode === "importanceDuel") {
    return (isMobileAppView() ? importanceActiveDeckIds() : importanceSideDeckIds()).map(variantLabel).join(" + ");
  }
  const variantDecks = primaryVariantDeckIds();
  if (variantDecks.length) return variantLabel(activeLibrary);
  return "";
}

function resetImportanceDeckSelection(mode = activeMode) {
  if (mode.cardMode !== "importanceDuel") return;
  const available = importanceAvailableDeckIds(mode);
  const defaultDeck = mode.primaryDeck && available.includes(mode.primaryDeck) ? mode.primaryDeck : available[0];
  importanceState.redDeck = defaultDeck || "";
  importanceState.blueDeck = defaultDeck || "";
  importanceState.selectedDecks = new Set([importanceState.redDeck, importanceState.blueDeck].filter(Boolean));
}

function importanceAvailableDeckIds(mode = activeMode) {
  const explicitDecks = Array.isArray(mode.availableDecks) && mode.availableDecks.length
    ? mode.availableDecks
    : orderedDeckIds({ includeDerived: true });
  return explicitDecks.filter((deckId) => decks[deckId] && !hiddenImportanceDecks.has(deckId));
}

function survivalActiveDeckIds(mode = activeMode) {
  if (mode.cardMode !== "itemEnvironment" || survivalState.variant !== "survival") return [];
  const available = primaryVariantDeckIds(mode);
  const selected = available.filter((deckId) => survivalState.deckSelection.has(deckId));
  if (selected.length) return selected;
  const fallback = mode.primaryDeck && available.includes(mode.primaryDeck) ? mode.primaryDeck : available[0];
  return fallback ? [fallback] : [];
}

function isMobileAppView() {
  return Boolean(window.matchMedia?.("(max-width: 560px)")?.matches);
}

function importanceActiveDeckIds(mode = activeMode) {
  if (mode.cardMode !== "importanceDuel") return [];
  const available = primaryVariantDeckIds(mode);
  const selected = available.filter((deckId) => importanceState.selectedDecks.has(deckId));
  if (selected.length) return selected;
  const fallback = mode.primaryDeck && available.includes(mode.primaryDeck) ? mode.primaryDeck : available[0];
  return fallback ? [fallback] : [];
}

function importanceSideDeckIds(mode = activeMode) {
  if (mode.cardMode !== "importanceDuel") return [];
  const available = importanceAvailableDeckIds(mode);
  const red = available.includes(importanceState.redDeck) ? importanceState.redDeck : available[0];
  const blue = available.includes(importanceState.blueDeck) ? importanceState.blueDeck : available[1] || red;
  return [red, blue].filter(Boolean);
}

function cardHistoryLabel(card) {
  const deckLabel = card.deckLabel || decks[card.deckId]?.label || "卡牌";
  return `${deckLabel}：${activeMode.cardMode === "cardDictionary" ? dictionaryView.choiceName?.(card) || card.name : card.name}`;
}

const historyView = window.DebateVisionHistory.create({
  container: drawHistory,
  historyService,
  cardLabel: cardHistoryLabel
});

const renderDrawHistory = () => historyView.render(historyScope());
async function rememberDraw(cards, options = {}) {
  if (!Array.isArray(cards) || !cards.length || (activeMode.cardMode === "secretPlace" && !options.includeSecret)) return;
  const meta = historyReplay.entryMeta(activeMode, survivalState) || {
    salesVariant: activeMode.cardMode === "salesPitch" ? salesState.variant : undefined,
    metaphorVariant: activeMode.cardMode === "metaphorCompass" ? metaphorState.variant : undefined,
    summonLocks: activeMode.cardMode === "summonMission" ? [...genericLockBucket().locks] : undefined,
    salesLocks: window.DEBATE_SALES_ROOM ? [...genericLockBucket().locks] : undefined
  };
  const confirmRound = (window.DEBATE_SALES_ROOM || window.DEBATE_DISCUSSION_ROOM)?.pendingRound();
  const entry = historyReplay.describeRound({
    mode: activeMode, variant: historyVariantLabel(), meta, cards, deckLabel: (id) => decks[id]?.label
  });
  return window.DEBATE_ROUND_WRITER.remember(historyService, historyScope(), entry, {
    completion: options.includeSecret ? window.DEBATE_INFERENCE_ROOM?.finishRound() : null,
    onSaved(key) { renderDrawHistory(); confirmRound?.(key, !historyService.storageUnavailable); }
  });
}

function restoreStoredHistoryEntry(entry, options = {}) {
  const cards = historyReplay.cardsForEntry(entry);
  if (!cards.length) return false;
  stopDraw();
  delete genericLockState.byMode[activeMode.id];
  const [first, second, third] = cards;
  const kind = activeMode.cardMode;
  drawState.stageCard = first;
  if (kind === "summonMission") {
    const { stage, cards: roles } = historyReplay.stageAndCards(cards, activeMode.secondaryDeck);
    if (!stage) {
      resultsView.empty("這筆舊紀錄缺少任務，請重新抽一場。");
      drawState.stageCard = null;
    } else {
      const bucket = genericLockBucket();
      bucket.cards.stage = stage;
      const locks = options.locks ?? entry.meta?.summonLocks ?? options.fallbackLocks;
      const slots = roles.map((_, index) => `card-${index}`);
      if (Array.isArray(locks)) bucket.locks = new Set(slots.filter((slot) => locks.includes(slot)));
      drawCount.value = roles.length;
      window.DEBATE_SUMMON_ROOM?.restore(stage, historyService.entryKey(entry));
      renderCombo(stage, roles, "本輪任務", { hideStageInDesktopResults: true });
    }
  } else if (kind === "itemEnvironment") {
    const replay = historyReplay.itemEnvironment(entry, cards, activeSecondaryLibrary);
    survivalState.variant = replay.kind === "battle" ? "battle" : "survival";
    survivalState.noEnvironment = !replay.environment;
    survivalState.lockEnvironment = false;
    if (replay.kind === "battle") {
      survivalState.groupCount = replay.groups.length;
      for (const key of Object.keys(survivalState.counts)) survivalState.counts[key] = replay.groups[0]?.[key].length || 0;
      survivalResults.startBattle(replay.environment, replay.groups);
    } else {
      drawCount.value = replay.cards.length;
      survivalState.deckSelection = new Set(replay.cards.map((card) => card.deckId));
      survivalResults.startSurvival(replay.environment || null, replay.cards);
    }
  } else if (kind === "importanceDuel" && second) {
    importanceState.redDeck = first.deckId;
    importanceState.blueDeck = second.deckId;
    importanceState.selectedDecks = new Set(cards.map((card) => card.deckId));
    Object.assign(genericLockBucket(), { cards: {}, locks: new Set(historyReplay.discussionLocks(entry, activeMode.id)) });
    renderDuel(cards);
  } else if (kind === "metaphorCompass" && third) {
    metaphorState.variant = entry.meta?.metaphorVariant || (entry.variant?.startsWith("抽象版") ? "abstract" : "concrete");
    metaphorState.lifePrefixLocked = first.name === "人生";
    metaphorState.prefixDeck = first.deckId;
    metaphorState.suffixDeck = third.deckId;
    Object.assign(genericLockBucket(), { cards: {}, locks: new Set(historyReplay.discussionLocks(entry, activeMode.id)) });
    renderMetaphorCompass([first, third], second);
  } else if (kind === "salesPitch") {
    salesState.variant = entry.meta?.salesVariant || (entry.variant?.startsWith("故事版") ? "story" : entry.variant?.startsWith("目標版") ? "target" : "supply");
    salesState.noConcept = salesState.variant === "story" && (first.deckId === "items" || first.name === "無概念");
    const products = first.deckId === "items" ? cards : cards.slice(1);
    const challenge = salesState.noConcept ? modeControllers.salesPitch.noConceptCard : first;
    if (salesState.variant === "target") salesState.audienceDeck = challenge.deckId;
    drawCount.value = products.length;
    if (window.DEBATE_SALES_ROOM) genericLockBucket().locks = new Set(historyReplay.salesLocks(entry, products.length));
    renderSalesPair(products, challenge, { left: "我的產品", right: modeControllers.salesPitch.challengeLabels[salesState.variant] });
    window.DEBATE_SALES_ROOM?.identify(historyService.entryKey(entry), entry.meta?.salesProductSlot);
  } else if (kind === "cardDictionary") {
    dictionaryView.restore(cards);
  } else if (kind === "secretPlace") {
    activeLibrary = activePreview = first.deckId;
    window.DEBATE_INFERENCE_ROOM?.restore(historyService.entryKey(entry), entry.meta?.sessionResult, !historyService.storageUnavailable);
    secretPlace.clear();
    secretPlace.render(first, true, false);
  } else resultsView.cards(cards);
  renderAll();
  if (isMobileAppView() || options.mobileResult) {
    document.body.classList.add("has-mobile-draw-result");
    setMobileHistoryVisible(false);
  }

  return true;
}

function restoreHistoryItem(item, options = {}) {
  const key = item.dataset.historyKey;
  const entry = item.matches("[data-pinned-history-index]")
    ? historyService.pinnedEntry(historyScope(), key)
    : historyService.entry(historyScope(), key);
  return restoreStoredHistoryEntry(entry, options);
}
const deckCovers = window.DebateVisionDeckCovers.create({ cardKey, cardsFrom, getActiveMode: () => activeMode, iconFor, isMobileView: isMobileAppView, normalizeCard, selectedKeysForDeck });
const { cards: mobileDeckCards, cover: sharedDeckCover, target: mobileDeckTarget } = deckCovers;

function mobileResourceKey(deckId) {
  return {
    items: "items",
    roles: "roles",
    creatures: "creatures",
    "summons:異族": "aliens",
    "summons:超能": "powers",
    "summons:特職": "specialists"
  }[deckId] || deckId;
}

function setMobileHistoryVisible(visible) {
  document.body.classList.toggle("show-mobile-history", Boolean(visible));
  document.querySelector('[data-mobile-nav="history"]')?.setAttribute("aria-pressed", String(Boolean(visible)));
}

function showMobileSetup() {
  document.body.classList.remove("has-mobile-draw-result");
  setMobileHistoryVisible(false);
  survivalResults.clear();
  const bucket = genericLockBucket();
  bucket.locks.clear();
  bucket.cards = {};
  renderEmptyState();
  renderAll();
}

function metaphorVariantLabel(value = metaphorState.variant) {
  return {
    concrete: "具體版",
    abstract: "抽象版"
  }[value] || "隱喻";
}

function metaphorAllDeckOptions(mode = activeMode) {
  const base = [
    ...(mode.metaphorConcreteDecks || []),
    ...(mode.metaphorDecks || [])
  ];
  if (!base.length) return [mode.primaryDeck];
  return [...new Set(base)].filter((deckId) => deckId && decks[deckId]);
}

function metaphorDeckOptions(part = "prefix") {
  if (metaphorState.variant === "concrete") {
    return part === "suffix" ? metaphorConcreteDeckOptions() : [];
  }
  return metaphorAbstractDeckOptions();
}

function metaphorConcreteDeckOptions() {
  return (activeMode.metaphorConcreteDecks || ["items", "creatures"]).filter((deckId) => decks[deckId]);
}

function metaphorAbstractDeckOptions() {
  return (activeMode.metaphorDecks || [activeMode.primaryDeck]).filter((deckId) => decks[deckId]);
}

function metaphorFreeDeckOptions() {
  return (activeMode.metaphorFreeDecks || Object.keys(decks).filter((deckId) => deckId !== activeMode.secondaryDeck))
    .filter((deckId) => decks[deckId] && deckId !== activeMode.secondaryDeck);
}

function fixedMetaphorPrefixCard() {
  return cardsFrom("concepts").find((card) => card.name === "人生" && card.rarity === "人生");
}

function fixedMetaphorRelationCard() {
  return cardsFrom(activeSecondaryLibrary).find((card) => card.name === "就像" && card.rarity === "人生");
}

function syncMetaphorVariantDecks() {
  const resultLocks = genericLockBucket();
  ["prefix", "relation", "suffix"].forEach((slot) => {
    resultLocks.locks.delete(slot);
    delete resultLocks.cards[slot];
  });
  if (metaphorState.variant === "concrete") {
    metaphorState.prefixDeck = "concepts";
    metaphorState.suffixDeck = metaphorConcreteDeckOptions().includes(metaphorState.suffixDeck)
      ? metaphorState.suffixDeck
      : metaphorConcreteDeckOptions()[0] || "";
    metaphorState.locks = { prefix: metaphorState.lifePrefixLocked, relation: true, suffix: false };
    activePreview = metaphorState.lifePrefixLocked ? metaphorState.suffixDeck || activeSecondaryLibrary : metaphorState.prefixDeck;
    return;
  }

  const options = metaphorDeckOptions("prefix");
  metaphorState.prefixDeck = options.includes(metaphorState.prefixDeck) ? metaphorState.prefixDeck : options[0] || "";
  metaphorState.suffixDeck = options.includes(metaphorState.suffixDeck) ? metaphorState.suffixDeck : options[0] || "";
  // 具體版的前綴與介係是玩法固定卡，不應把舊鎖定狀態帶進抽象版。
  // 抽象版的保留狀態統一由結果卡牌上的鎖頭管理。
  metaphorState.locks = { prefix: false, relation: false, suffix: false };
  activePreview = metaphorState.prefixDeck || activeSecondaryLibrary;
}

function survivalCountValue(key) {
  return key === "groups" ? survivalState.groupCount : survivalState.counts[key] || 0;
}

function setSurvivalCountValue(key, value) {
  if (key === "groups") survivalState.groupCount = value;
  if (Object.hasOwn(survivalState.counts, key)) survivalState.counts[key] = value;
}

function activeDeckIds() {
  if (activeMode.cardMode === "metaphorCompass") {
    return [activeSecondaryLibrary, ...metaphorDeckOptions("prefix"), ...metaphorDeckOptions("suffix")]
      .filter((deckId, index, list) => deckId && decks[deckId] && list.indexOf(deckId) === index);
  }
  return availableDeckIdsForMode();
}

function renderLibraryTools() {
  libraryTools.innerHTML = activeDeckIds().map((id) => `
    <button class="filter-chip ${id === activePreview ? "is-active" : ""}" data-preview="${id}" type="button">
      ${decks[id].label}
      <span>${selectedCount(id)}/${cardsFrom(id).length}</span>
    </button>
  `).join("");
}

function renderTokenCloud() {
  if (!libraryBand.open) return;
  ensureDeckSelection(activePreview);
  const deck = decks[activePreview];
  const cards = deck.cards.map((card) => normalizeCard(card, activePreview));
  const rarities = raritiesFrom(activePreview);
  const selectedKeys = selectedKeysForDeck(activePreview);

  if (rarities.length <= 1) {
    tokenCloud.innerHTML = cards.map((normalized) => tokenMarkup(normalized, selectedKeys.has(cardKey(normalized)))).join("");
    return;
  }

  tokenCloud.innerHTML = rarities.map((rarity) => {
    const groupCards = cards.filter((card) => (card.rarity || "C") === rarity);
    const selectedInGroup = groupCards.filter((card) => selectedKeys.has(cardKey(card))).length;
    const rarityLabel = rarityDisplayName(rarity);
    return `
      <section class="token-rarity-section" data-rarity="${rarity}">
        <div class="token-rarity-head">
          <h3>${rarityLabel} <span>${selectedInGroup}/${groupCards.length}</span></h3>
          <div class="token-rarity-actions">
            <button type="button" data-rarity="${rarity}" data-rarity-action="select">全選 ${rarityLabel}</button>
            <button type="button" data-rarity="${rarity}" data-rarity-action="clear">取消 ${rarityLabel}</button>
          </div>
        </div>
        <div class="token-rarity-cloud">
          ${groupCards.map((card) => tokenMarkup(card, selectedKeys.has(cardKey(card)))).join("")}
        </div>
      </section>
    `;
  }).join("");
}

const imageEditor = window.DebateVisionImageEditor.create({
  cardGrid,
  defaultLayout: DEFAULT_IMAGE_LAYOUT,
  editTargetForCard,
  editTargetForMode,
  exportableLayouts,
  getActiveMode: () => activeMode,
  imageStyleForTarget,
  isEditMode: EDIT_MODE,
  layoutForTarget,
  minScaleForTarget,
  setLayoutForTarget,
  visibleCards
});
const {
  ensurePanel: ensureEditPanel,
  getSelectedTarget,
  resetSelection: resetEditSelection,
  selectCard: selectEditCard,
  selectTarget: selectEditTarget,
  updatePanel: updateEditPanel
} = imageEditor;

const cardView = window.DebateVisionCards.create({
  rarityDisplayName,
  cardKey,
  editTargetForCard,
  getSelectedEditTarget: getSelectedTarget,
  iconFor,
  imageService,
  imageStyleFor,
  isEditMode: EDIT_MODE
});
const { cardMarkup, tokenIconMarkup, tokenMarkup } = cardView;
const desktopCardDetailView = window.DebateVisionDesktopCardDetail.create({ modal: desktopCardDetail, content: desktopCardDetailContent, cardMarkup });
const mobileModals = window.DebateVisionMobileModals.create({
  artModal: mobileArtModal,
  artPreview: mobileArtPreview,
  artTitle: mobileArtModalTitle,
  cardKey,
  cardList: mobileCardModalList,
  cardModal: mobileCardModal,
  cardTitle: mobileCardModalTitle,
  cardsForDeck: mobileDeckCards,
  deckTarget: mobileDeckTarget,
  decks,
  imageService,
  raritiesFrom,
  rarityDisplayName,
  selectedKeysForDeck,
  tokenIconMarkup
});
const {
  closeCardModal: closeMobileCardModal,
  openArt: openMobileArtPreview,
  openCardModal: openMobileCardModal,
  renderCardModal: renderMobileCardModal
} = mobileModals;
const mobileDashboard = window.DebateVisionMobileDashboard.create({
  availableDeckIdsForMode,
  cardsFrom,
  dashboard: mobileSurvivalDashboard,
  deckTone,
  decks,
  fixedMetaphorPrefixCard,
  fixedMetaphorRelationCard,
  getActiveLibrary: () => activeLibrary,
  getActiveMode: () => activeMode,
  getActiveSecondaryLibrary: () => activeSecondaryLibrary,
  getDrawCount: () => Number(drawCount.value) || 1,
  getImportanceSelection: () => importanceState.selectedDecks,
  getImportanceState: () => importanceState,
  getMetaphorState: () => metaphorState,
  getSalesState: () => salesState,
  getSummonSelection: () => summonState.categorySelection,
  getSurvivalState: () => survivalState,
  getSurvivalResultState: () => survivalResultState,
  importanceAvailableDeckIds,
  metaphorVariantLabel,
  modeStatusText,
  primaryVariantDeckIds,
  resultActions: mobileResultActions,
  salesAudienceDeckIds,
  selectedCardsFrom,
  selectedCount,
  selectedSalesAudienceCards,
  sharedDeckCover,
  summonCategories,
  summonCategoryLabel,
  uiText,
  variantLabel
});
const {
  render: renderMobileSurvivalDashboard,
  renderActions: renderMobileResultActions
} = mobileDashboard;
const mobileModeImages = window.DebateVisionMobileModeImages.create({
  banner: mobileModeBanner,
  homeGrid: mobileHomeGrid,
  homeScreen: mobileHomeScreen,
  imageService,
  isMobileView: isMobileAppView,
  modes,
  uiText
});
const { renderHome: renderMobileHome } = mobileModeImages;
const modeShell = window.DebateVisionModeShell.create({
  editTargetForMode,
  elements: {
    activityMenu,
    activityMenuPanel,
    activityMenuToggle,
    cardDictionaryPanel,
    controlBand,
    controlNote,
    drawButton,
    historyPanel,
    libraryBand,
    mobileModeBanner,
    mobileModeEmblem,
    mobileModeRule,
    mobileModeTitle,
    mobileModeTrack,
    modeGrid,
    playArea,
    sceneBadge,
    sceneDescription,
    sceneEmblem,
    scenePreview,
    sceneTitle
  },
  getActiveMode: () => activeMode,
  imageService,
  imageStyleForTarget,
  lifecycleFor,
  mobileModeImages,
  modes,
  modeStatusText
});
const {
  renderActivity,
  renderButtons: renderModeButtons,
  setMenu: setActivityMenu
} = modeShell;
const deckControls = window.DebateVisionDeckControls.create({
  cardsFrom,
  deckTone,
  decks,
  fixedMetaphorPrefixCard,
  fixedMetaphorRelationCard,
  elements: {
    controlNote,
    drawCount,
    drawCountField,
    drawCountLabel,
    fixedPools,
    primaryDeckField,
    primaryDeckLabel,
    secondaryDeckField,
    secondaryDeckLabel
  },
  ensureSalesAudienceDeck,
  getActiveLibrary: () => activeLibrary,
  getActiveMode: () => activeMode,
  getActiveSecondaryLibrary: () => activeSecondaryLibrary,
  getImportanceSelection: () => importanceState.selectedDecks,
  getImportanceState: () => importanceState,
  getMetaphorState: () => metaphorState,
  getSalesState: () => salesState,
  getSummonSelection: () => summonState.categorySelection,
  getSurvivalState: () => survivalState,
  importanceActiveDeckIds,
  importanceAvailableDeckIds,
  metaphorDeckOptions,
  metaphorVariantLabel,
  modeStatusText,
  primaryVariantDeckIds,
  salesAudienceDeckIds,
  selectedCount,
  selectedSalesAudienceCards,
  sharedDeckCover,
  summonCategories,
  summonCategoryLabel,
  survivalActiveDeckIds,
  uiText,
  variantLabel
});
const { render: renderDeckControlsView } = deckControls;
const dictionaryView = window.DebateVisionCardDictionary.create({
  cardMarkup,
  cardsFrom,
  clearButton: clearDictionaryDecks,
  container: cardDictionary,
  decks,
  dictionaryHooks,
  drawButton: drawDictionaryCards,
  normalizeCard,
  orderedDeckIds,
  rememberDraw, isHistoryStored: () => !historyService.storageUnavailable,
  resultContainer: dictionaryResult,
  tokenIconMarkup,
  uiText
});
const reelView = window.DebateVisionReelView.create({
  container: reel,
  editTargetForCard,
  getActiveMode: () => activeMode,
  getCurrentStageCard: () => drawState.stageCard,
  getEnvironmentLocked: () => survivalResultState.locks.environment,
  getGenericStageLocked: () => genericLockBucket().locks.has("stage"),
  getSurvivalResultKind: () => survivalResultState.kind,
  getSalesVariant: () => salesState.variant,
  imageService,
  imageStyleForTarget,
  sharedDeckCover,
  uiText
});
const { render: renderReelCard } = reelView;
const resultsView = window.DebateVisionResults.create({
  cardKey,
  container: cardGrid,
  cardMarkup,
  resultControlFor: genericResultControl
});
const survivalResults = window.DebateVisionSurvivalResultController.create({
  cardKey,
  getConfig: () => ({
    activeDeckIds: survivalActiveDeckIds(),
    counts: { ...survivalState.counts },
    noEnvironment: survivalState.noEnvironment,
    worldDeckId: activeSecondaryLibrary
  }),
  markDrawn,
  rememberDraw,
  renderBattle: renderSurvivalBattle,
  renderSurvival: (environment, cards, locks) => {
    drawState.stageCard = environment;
    renderReelCard(environment);
    resultsView.survival(environment, cards, locks);
  },
  renderUi: renderMobileResultActions,
  service: survivalResultService,
  state: survivalResultState
});
const secretPlace = window.DebateVisionSecretPlace.create({
  cardKey,
  cardsFrom: selectedCardsFrom,
  container: cardGrid,
  getActiveDeck: () => activeLibrary,
  getActiveMode: () => activeMode,
  getDeckLabel: () => decks[activeLibrary]?.label || activeMode.primaryLabel || "詞庫",
  rememberAnswer: (card) => { if (card) rememberDraw([card], { includeSecret: true }); },
  uiText,
  view: window.DebateVisionSecretPlaceView.create({ cardKey, tokenIconMarkup, uiText })
});
const {
  cardFromIndex: secretCardFromIndex,
  refresh: refreshSecretPlaceBoard,
  render: renderSecretPlace,
  reset: resetSecretPlaceState
} = secretPlace;

function findCardByKey(key) {
  for (const deckId of Object.keys(decks)) {
    const card = cardsFrom(deckId).find((candidate) => cardKey(candidate) === key);
    if (card) return card;
  }
  return null;
}

function visibleCards() {
  return [...cardGrid.querySelectorAll(".battle-card[data-card-key]")]
    .map((element) => findCardByKey(element.dataset.cardKey))
    .filter(Boolean);
}

function renderEmptyState() {
  resultsView.empty(uiText("empty.default", { drawLabel: activeMode.drawLabel }));
}

function renderPoolWarning() {
  resultsView.warning(uiText("warning.pool"));
  return [];
}

function pruneResultLocks(prefix, count) {
  for (let index = count; index < 6; index++) genericLockBucket().locks.delete(`${prefix}-${index}`);
}
function renderCombo(environment, cards, label, options = {}) {
  pruneResultLocks("card", cards.length);
  drawState.stageCard = environment;
  renderReelCard(environment || {
    name: "無異境",
    lore: "本輪刻意不抽異境，直接用抽到的卡牌思考可行方案。",
    icon: activeMode.icon,
    deckLabel: "本輪設定"
  });
  resultsView.combo(environment, cards, options);
}

function renderSurvivalBattle(environment, groups, locks, notice) {
  drawState.stageCard = environment;
  renderReelCard(environment);
  const environmentCard = {
    ...environment,
    hooks: [
      `指出「${environment.name}」最關鍵的生存限制。`,
      `比較各組隊伍面對「${environment.name}」時的優勢與風險。`
    ]
  };
  cardGrid.innerHTML = window.DebateVisionSurvivalBattleView.render({
    environment: environmentCard,
    groups,
    cardMarkup,
    locks,
    notice
  });
}

function renderDuel(cards) {
  drawState.stageCard = cards[0];
  resultsView.duel(cards);
}

function renderMetaphorCompass(concepts, relation) {
  const [left, right] = concepts;
  drawState.stageCard = left;
  metaphorState.currentCards = { prefix: left, relation, suffix: right };
  const guideTitle = metaphorState.variant === "concrete"
    ? `請解釋：${left.name}為什麼「${relation.name}${right.name}」？`
    : `請解釋：為什麼「${left.name}${relation.name}${right.name}」可以成立？`;
  const guideBody = metaphorState.variant === "concrete"
    ? "可以先找相似點，再提出一個生活例子，最後補充這個比喻有哪些限制。"
    : "可以先重新定義兩個概念，再提出一個具體例子，最後回應可能的反例。";
  const fixedRelation = metaphorState.variant === "concrete";
  resultsView.metaphor({ left, relation, right, guideTitle, guideBody, fixedRelation, fixedPrefix: fixedRelation && metaphorState.lifePrefixLocked });
}

function renderSalesPair(items, challenge, labels) {
  pruneResultLocks("product", items.length);
  drawState.stageCard = challenge;
  if (isMobileAppView()) {
    resultsView.combo(challenge, items, {
      hideStageInDesktopResults: true,
      stageCardOptions: { resultControl: genericResultControl(challenge, "challenge", labels.right) },
      cardOptions: (card) => ({ resultControl: genericResultControl(card, `product-${items.indexOf(card)}`, labels.left) })
    });
    return;
  }
  resultsView.salesPair({
    leftLabel: labels.left,
    leftCards: items,
    rightLabel: labels.right,
    rightCard: challenge,
    variant: salesState.variant
  });
}

function createModeContext(count = activeMode.fixedCount || Math.max(1, Math.min(6, Number(drawCount.value) || 1))) {
  return {
    count,
    get activeMode() { return activeMode; },
    get activeLibrary() { return activeLibrary; },
    get activeSecondaryLibrary() { return activeSecondaryLibrary; },
    decks,
    get currentStageCard() { return drawState.stageCard; },
    set currentStageCard(value) { drawState.stageCard = value; },
    get lastSecretCard() { return secretPlace.lastCard; },
    set lastSecretCard(value) { secretPlace.lastCard = value; },
    get secretAnswerIndex() { return secretPlace.answerIndex; },
    get secretRevealed() { return secretPlace.revealed; },
    set secretRevealed(value) { secretPlace.revealed = value; },
    get salesVariant() { return salesState.variant; },
    get salesNoConcept() { return salesState.noConcept; },
    get salesAudienceDeck() { return salesState.audienceDeck; },
    get summonCategorySelection() { return summonState.categorySelection; },
    get chosenSummonMission() { return window.DEBATE_SUMMON_ROOM?.mission; },
    get survivalVariant() { return survivalState.variant; },
    get currentSurvivalCards() { return survivalResultState.cards; },
    get currentSurvivalEnvironment() { return survivalResultState.environment; },
    get survivalResultLocks() { return survivalResultState.locks; },
    get survivalGroupCount() { return survivalState.groupCount; },
    set survivalGroupCount(value) { survivalState.groupCount = value; },
    get survivalItemCount() { return survivalState.counts.items; },
    get survivalRoleCount() { return survivalState.counts.roles; },
    get survivalCreatureCount() { return survivalState.counts.creatures; },
    get survivalAlienCount() { return survivalState.counts.aliens; },
    get survivalPowerCount() { return survivalState.counts.powers; },
    get survivalSpecialistCount() { return survivalState.counts.specialists; },
    get lockEnvironment() { return survivalState.lockEnvironment; },
    get noEnvironment() { return survivalState.noEnvironment; },
    get metaphorVariant() { return metaphorState.variant; },
    set metaphorLifePrefixLocked(value) { metaphorState.lifePrefixLocked = Boolean(value); },
    get metaphorLifePrefixLocked() { return metaphorState.lifePrefixLocked; },
    get metaphorPrefixDeck() { return metaphorState.prefixDeck; },
    get metaphorSuffixDeck() { return metaphorState.suffixDeck; },
    lockedResultCard,
    drawWithLockedSlots,
    cardGrid,
    buildHooks,
    cardKey,
    cardMarkup,
    cardWithEnvironmentHooks,
    cardWithSalesNeedHooks,
    cardWithSalesStoryHooks,
    cardWithSalesTargetHooks,
    fixedMetaphorPrefixCard,
    fixedMetaphorRelationCard,
    importanceActiveDeckIds,
    importanceSideDeckIds,
    get isMobileView() { return isMobileAppView(); },
    markDrawn,
    drawSurvivalGroups: survivalResultService.drawGroups,
    pickFrom,
    pickFromAvailable,
    pickFromPool,
    renderCombo,
    renderDuel,
    renderMetaphorCompass,
    renderSalesPair,
    renderPoolWarning,
    renderSecretPlace,
    startSurvivalBattle: survivalResults.startBattle,
    startSurvivalResult: survivalResults.startSurvival,
    secretCardFromIndex,
    selectedCardsFrom,
    selectedSalesAudienceCards,
    selectedSummonCards,
    survivalActiveDeckIds
  };
}

function drawResult() {
  const count = activeMode.fixedCount || Math.max(1, Math.min(6, Number(drawCount.value) || 1));
  const controller = modeControllers[activeMode.cardMode];
  if (controller?.draw) return controller.draw(createModeContext(count));

  const cards = drawWithLockedSlots("card", count, selectedCardsFrom(activeLibrary));
  if (cards.length < count) return renderPoolWarning();
  cardGrid.innerHTML = cards.map((card) => cardMarkup(card)).join("");
  markDrawn(cards);
  return cards;
}

function reelPoolForActiveMode() {
  const controller = modeControllers[activeMode.cardMode];
  if (controller?.reelPool) return controller.reelPool(createModeContext());
  return activeSecondaryLibrary ? selectedCardsFrom(activeSecondaryLibrary) : selectedCardsFrom(activeLibrary);
}

function shouldSkipReelAnimation() {
  return activeMode.cardMode === "itemEnvironment"
    && survivalState.lockEnvironment
    && drawState.stageCard?.deckId === activeSecondaryLibrary;
}

function stopDraw() {
  window.clearInterval(drawState.spinInterval);
  window.clearTimeout(drawState.spinTimeout);
  reel.classList.remove("is-spinning");
  drawState.drawing = false;
  drawButton.disabled = false;
}

function finishDraw(selected) {
  const saved = selected.length ? rememberDraw(selected) : undefined;
  stopDraw();
  if (selected.length && activeMode.cardMode !== "secretPlace" && activeMode.cardMode !== "cardDictionary" && isMobileAppView()) {
    document.body.classList.add("has-mobile-draw-result");
    setMobileHistoryVisible(false);
  }
  renderAll();
  return saved;
}

function spinDraw() {
  if (drawState.drawing || window.DEBATE_DISCUSSION_ROOM?.canDraw?.() === false) return;

  drawState.drawing = true;
  drawButton.disabled = true;

  if (shouldSkipReelAnimation() || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    finishDraw(drawResult());
    return;
  }

  reel.classList.add("is-spinning");

  const reelPool = reelPoolForActiveMode();

  drawState.spinInterval = window.setInterval(() => {
    if (activeMode.cardMode === "secretPlace") {
      renderReelCard(null, "秘密選號中");
      return;
    }
    const card = reelPool[Math.floor(Math.random() * reelPool.length)];
    if (!card) return;
    renderReelCard(null, card.name);
  }, 60);

  drawState.spinTimeout = window.setTimeout(() => finishDraw(drawResult()), 480);
}
function setMode(modeId, options = {}) {
  stopDraw();
  delete genericLockState.byMode[activeMode.id];
  if (!options.preserveMobileHome) document.body.classList.remove("has-mobile-home");
  document.body.classList.remove("has-mobile-draw-result");
  setMobileHistoryVisible(false);
  closeMobileCardModal();
  activeMode = modes.find((mode) => mode.id === modeId) || activeMode;
  activeLibrary = activeMode.primaryDeck;
  activeSecondaryLibrary = activeMode.secondaryDeck || "";
  activePreview = activeMode.cardMode === "salesPitch" ? activeMode.primaryDeck : activeMode.secondaryDeck || activeMode.primaryDeck;
  secretPlace.clear();
  drawState.stageCard = null;
  survivalResults.clear();
  salesState.variant = "supply";
  salesState.noConcept = false;
  salesState.audienceDeck = defaultSalesAudienceDeck();
  summonState.categorySelection = defaultSummonCategorySelection(activeMode);
  survivalState.variant = "survival";
  survivalState.deckSelection = new Set(["items"]);
  survivalState.groupCount = 3;
  survivalState.counts = {
    items: 1,
    roles: 1,
    creatures: 1,
    aliens: 1,
    powers: 1,
    specialists: 1
  };
  survivalState.lockEnvironment = false;
  survivalState.noEnvironment = false;
  resetImportanceDeckSelection(activeMode);
  metaphorState.variant = "concrete";
  metaphorState.prefixDeck = "";
  metaphorState.suffixDeck = activeMode.metaphorConcreteDecks?.[0] || "items";
  metaphorState.locks = { prefix: true, relation: true, suffix: false };
  if (activeMode.cardMode === "metaphorCompass") syncMetaphorVariantDecks();
  metaphorState.currentCards = null;
  resetEditSelection();
  for (const deckId of activeDeckIds()) ensureDeckSelection(deckId);
  if (!options.deferRender) {
    renderAll();
    if (activeMode.cardMode === "secretPlace") renderSecretPlace(null, false);
    else if (activeMode.cardMode === "cardDictionary") dictionaryView.renderResult([]);
    else renderEmptyState();
    updateEditPanel();
  }
  setActivityMenu(false);
}

function showMobileHome() {
  if (!isMobileAppView()) return;
  stopDraw();
  document.body.classList.remove("has-mobile-draw-result");
  document.body.classList.add("has-mobile-home");
  setMobileHistoryVisible(false);
  closeMobileCardModal();
  setActivityMenu(false);
  modeGrid.replaceChildren();
  fixedPools.replaceChildren();
  mobileSurvivalDashboard.replaceChildren();
  scenePreview?.querySelector(".scene-preview-image")?.remove();
  window.scrollTo({ top: 0 });
}

function renderAll() {
  if (drawState.drawing) stopDraw();
  const mobileView = isMobileAppView();
  if (mobileView) {
    modeShell.renderMenu();
    renderActivity({ skipDesktopVisuals: true });
  } else {
    renderModeButtons();
    renderActivity();
    renderDeckControlsView();
  }
  renderMobileSurvivalDashboard();
  renderMobileResultActions();
  if (!mobileView) {
    renderLibraryTools();
    renderTokenCloud();
  }
  renderDrawHistory();
  dictionaryView.render();
  if (!drawState.drawing) renderReelCard();
  window.DEBATE_SUMMON_ROOM?.sync();
}

function handleModeClick(event) {
  const button = event.target.closest("[data-mode]");
  if (!button) return;
  setMode(button.dataset.mode);
}

modeGrid.addEventListener("click", handleModeClick);
activityMenuToggle?.addEventListener("click", () => {
  modeShell.toggleMenu();
});

activityMenu?.addEventListener("click", (event) => {
  if (event.target === activityMenu) {
    setActivityMenu(false);
    return;
  }
  const button = event.target.closest("[data-menu-mode]");
  if (!button) return;
  if (document.body.dataset.playMode || !REQUESTED_MODE_ID) modeShell.openActivity(button.dataset.menuMode);
  else setMode(button.dataset.menuMode);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && modeShell.isMenuOpen()) setActivityMenu(false);
});

drawButton.addEventListener("click", spinDraw);
drawCount.addEventListener("input", () => {
  if (drawState.drawing) stopDraw();
  if (activeMode.cardMode !== "itemEnvironment" || survivalState.variant !== "battle") return;
  survivalState.groupCount = Math.max(1, Math.min(8, Number(drawCount.value) || 1));
});

window.DebateVisionMobileApi = {
  secretDraft: secretPlace.draft,
  elements: {
    dashboard: mobileSurvivalDashboard,
    resultActions: mobileResultActions,
    cardModal: mobileCardModal,
    cardModalList: mobileCardModalList,
    drawHistory,
    bottomNav: document.querySelector(".mobile-bottom-nav"),
    mobileHomeScreen,
    mobileHomeGrid
  },
  get activeMode() { return activeMode; },
  get activeSecondaryLibrary() { return activeSecondaryLibrary; },
  get activeLibrary() { return activeLibrary; },
  set activeLibrary(value) { activeLibrary = value; },
  get activePreview() { return activePreview; },
  set activePreview(value) { activePreview = value; },
  get cardGrid() { return cardGrid; },
  get currentStageCard() { return drawState.stageCard; },
  set currentStageCard(value) { drawState.stageCard = value; },
  get drawCount() { return drawCount; },
  get lockEnvironment() { return survivalState.lockEnvironment; },
  set lockEnvironment(value) { survivalState.lockEnvironment = value; },
    get metaphorVariant() { return metaphorState.variant; },
    get metaphorLifePrefixLocked() { return metaphorState.lifePrefixLocked; },
  set metaphorVariant(value) { metaphorState.variant = value; },
  get metaphorPrefixDeck() { return metaphorState.prefixDeck; },
  set metaphorPrefixDeck(value) { metaphorState.prefixDeck = value; },
  get metaphorSuffixDeck() { return metaphorState.suffixDeck; },
  set metaphorSuffixDeck(value) { metaphorState.suffixDeck = value; },
  set currentMetaphorCards(value) { metaphorState.currentCards = value; },
  get mobileEditingDeck() { return mobileModals.editingDeck; },
  get noEnvironment() { return survivalState.noEnvironment; },
  set noEnvironment(value) { survivalState.noEnvironment = value; },
  get salesAudienceDeck() { return salesState.audienceDeck; },
  set salesAudienceDeck(value) { salesState.audienceDeck = value; },
  get salesNoConcept() { return salesState.noConcept; },
  set salesNoConcept(value) { salesState.noConcept = value; },
  get salesVariant() { return salesState.variant; },
  set salesVariant(value) { salesState.variant = value; },
  get selectedImportanceDecks() { return importanceState.selectedDecks; },
  get summonCategorySelection() { return summonState.categorySelection; },
  get summonMissions() { return selectedCardsFrom("missions"); },
  get availableSummons() { return selectedSummonCards().length; },
  summonCardImage: imageService.imageForCard,
  async drawSummon() {
    const cards = drawResult();
    const saved = cards.length && await finishDraw(cards);
    return saved && historyService.entryKey(saved);
  },
  restoreRound(key, locks) {
    const scope = historyScope();
    return restoreStoredHistoryEntry(historyService.entry(scope, key) || historyService.pinnedEntry(scope, key), { locks });
  },
  updateRoundLocks(key, field, locks) { return historyService.updateRoundLocks(historyScope(), key, field, locks); },
  updateSalesProduct(key, slot) { return historyService.updateSalesProduct(key, slot); },
  getSessionResult(key) { return (historyService.entry(historyScope(), key) || historyService.pinnedEntry(historyScope(), key))?.meta?.sessionResult; },
  updateSessionResult(key, result) { return historyService.updateSessionResult(historyScope(), key, result); },
  clearSummonResult() {
    delete genericLockState.byMode[activeMode.id];
    drawState.stageCard = null;
    renderEmptyState();
  },
  resetSummonPool() { resetDeckSelectionToDefault("summons"); renderAll(); },
  get survivalDeckSelection() { return survivalState.deckSelection; },
  get survivalGroupCount() { return survivalState.groupCount; },
  set survivalGroupCount(value) { survivalState.groupCount = value; },
  get survivalVariant() { return survivalState.variant; },
  set survivalVariant(value) { survivalState.variant = value; },
  cardKey,
  cardMarkup,
  cardsFromHistoryEntry: historyReplay.cardsForEntry,
  closeMobileCardModal,
  clearSurvivalResult: survivalResults.clear,
  exchangeSurvivalResources: survivalResults.exchange,
  ensureSalesAudienceDeck,
  historyScope,
  isMobileAppView,
  mobileDeckCards,
  mobileDeckTarget,
  mobileResourceKey,
  openMobileArtPreview,
  openMobileCardModal,
  renderAll,
  renderMobileHome,
  renderCombo,
  renderEmptyState,
  renderMobileCardModal,
  renderReelCard,
  rerollSurvivalGroup: survivalResults.rerollGroup,
  restoreHistoryItem,
  resetDeckSelectionToDefault,
  selectedKeysForDeck,
  setActivityMenu,
  setMode,
  showMobileHome,
  openActivity: modeShell.openActivity,
  setMobileHistoryVisible,
  setSurvivalCountValue,
  showMobileSetup,
  spinDraw,
  survivalCountValue,
  syncMetaphorVariantDecks,
  toggleSurvivalResultLock: survivalResults.toggleLock
};

libraryBand.addEventListener("toggle", renderTokenCloud);
libraryTools.addEventListener("click", (event) => {
  const chip = event.target.closest("[data-preview]");
  if (!chip) return;
  activePreview = chip.dataset.preview;
  if (shouldSwitchPrimaryDeckWithPreview()) {
    activeLibrary = activePreview;
    resetSecretPlaceState();
  }
  renderAll();
  refreshSecretPlaceBoard();
});

function handleHistoryItemOpen(item, options = {}) {
  if (!item) return;
  const restored = restoreHistoryItem(item, options);
  if (!restored) return;
  historyView.activate(item);
  if (!options.skipScroll) {
    (activeMode.cardMode === "cardDictionary" ? dictionaryResult : playArea)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

drawHistory?.addEventListener("click", async (event) => {
  const unpinButton = event.target.closest("[data-pinned-unpin-index]");
  if (unpinButton) {
    event.stopPropagation();
    await historyService.unpin(historyScope(), unpinButton.closest(".history-item").dataset.historyKey);
    renderDrawHistory();
    return;
  }
  const pinButton = event.target.closest("[data-history-pin-index]");
  if (pinButton) {
    event.stopPropagation();
    const result = await historyService.togglePin(historyScope(), pinButton.closest(".history-item").dataset.historyKey);
    if (result.full) window.alert(`最多可釘選 ${result.limit} 場紀錄。`);
    renderDrawHistory();
    return;
  }
  if (isMobileAppView()) return;
  handleHistoryItemOpen(event.target.closest("[data-history-index], [data-pinned-history-index]"));
});

drawHistory?.addEventListener("keydown", (event) => {
  if (isMobileAppView() || (event.key !== "Enter" && event.key !== " ")) return;
  const item = event.target.closest("[data-history-index], [data-pinned-history-index]");
  if (!item) return;
  event.preventDefault();
  handleHistoryItemOpen(item);
});

document.addEventListener("click", (event) => {
  const reelMissionLock = event.target.closest("[data-reel-mission-lock]");
  if (reelMissionLock) {
    event.preventDefault();
    event.stopPropagation();
    const bucket = genericLockBucket();
    if (bucket.locks.has("stage")) bucket.locks.delete("stage");
    else bucket.locks.add("stage");
    if (drawState.stageCard) bucket.cards.stage = drawState.stageCard;
    renderReelCard(drawState.stageCard);
    reel.querySelector("[data-reel-mission-lock]")?.focus({ preventScroll: true });
    const resultLock = cardGrid.querySelector('[data-generic-result-lock="stage"]');
    const locked = bucket.locks.has("stage");
    resultLock?.classList.toggle("is-locked", locked);
    resultLock?.setAttribute("aria-pressed", String(locked));
    resultLock?.setAttribute("aria-label", `${locked ? "取消鎖定" : "鎖定"}任務`);
    if (resultLock) {
      resultLock.querySelector("span").textContent = locked ? "🔒" : "🔓";
      resultLock.querySelector("b").textContent = locked ? "已鎖定" : "鎖定";
      resultLock.closest(".battle-card")?.classList.toggle("is-mobile-result-locked", locked);
    }
    return;
  }
  const reelStageLock = event.target.closest("[data-reel-stage-lock]");
  if (reelStageLock) {
    event.preventDefault();
    event.stopPropagation();
    survivalResults.toggleLock("environment");
    return;
  }
  const reroll = event.target.closest("[data-mobile-reroll-group]");
  if (reroll && !isMobileAppView()) return survivalResults.rerollGroup(reroll.dataset.mobileRerollGroup);
  const survivalLockButton = event.target.closest("[data-mobile-result-lock]");
  if (survivalLockButton && !isMobileAppView()) {
    event.preventDefault();
    event.stopPropagation();
    survivalResults.toggleLock(survivalLockButton.dataset.mobileResultLock);
    return;
  }
  const lockButton = event.target.closest("[data-generic-result-lock]");
  if (!lockButton) return;
  event.preventDefault();
  event.stopPropagation();
  const locks = genericLockBucket().locks;
  const slot = lockButton.dataset.genericResultLock;
  if (locks.has(slot)) locks.delete(slot);
  else locks.add(slot);
  lockButton.classList.toggle("is-locked", locks.has(slot));
  lockButton.setAttribute("aria-pressed", String(locks.has(slot)));
  lockButton.setAttribute("aria-label", `${locks.has(slot) ? "取消鎖定" : "鎖定"}卡牌`);
  lockButton.querySelector("span").textContent = locks.has(slot) ? "🔒" : "🔓";
  lockButton.querySelector("b").textContent = locks.has(slot) ? "已鎖定" : "鎖定";
  lockButton.closest(".battle-card")?.classList.toggle("is-mobile-result-locked", locks.has(slot));
  if (slot === "stage" && activeMode.cardMode === "summonMission") renderReelCard();
  window.DEBATE_SUMMON_ROOM?.saveLocks();
  window.DEBATE_SALES_ROOM?.saveLocks();
});

window.DebateVisionDeckControlEvents.bind({
  clearStageCard: () => { stopDraw(); survivalResults.clear(); drawState.stageCard = null; },
  ensureSalesAudienceDeck,
  getActiveMode: () => activeMode,
  renderAll,
  renderDeckControls: renderDeckControlsView,
  renderEmptyState,
  root: fixedPools,
  setActiveDecks: (library, preview) => {
    activeLibrary = library;
    activePreview = preview;
  },
  setActivePreview: (deckId) => { activePreview = deckId; },
  setSurvivalCountValue,
  states: {
    importance: importanceState,
    metaphor: metaphorState,
    sales: salesState,
    summon: summonState,
    survival: survivalState
  },
  survivalCountValue,
  syncMetaphorVariantDecks
});

tokenCloud.addEventListener("change", (event) => {
  const checkbox = event.target.closest("input[data-card-key]");
  if (!checkbox) return;
  ensureDeckSelection(activePreview);
  if (checkbox.checked) {
    selectedKeysForDeck(activePreview).add(checkbox.dataset.cardKey);
  } else {
    selectedKeysForDeck(activePreview).delete(checkbox.dataset.cardKey);
  }
  resetSecretPlaceState();
  renderAll();
  refreshSecretPlaceBoard();
});

tokenCloud.addEventListener("click", (event) => {
  const button = event.target.closest("[data-rarity-action]");
  if (!button) return;
  const rarity = button.dataset.rarity;
  const checked = button.dataset.rarityAction === "select";
  const cards = cardsFrom(activePreview).filter((card) => (card.rarity || "C") === rarity);
  setCardsSelection(activePreview, cards, checked);
  resetSecretPlaceState();
  renderAll();
  refreshSecretPlaceBoard();
});

cardGrid.addEventListener("click", (event) => {
  const cardElement = event.target.closest(".battle-card[data-card-key]");
  if (!cardElement) return;
  const card = findCardByKey(cardElement.dataset.cardKey);
  if (EDIT_MODE || !card) {
    if (EDIT_MODE && card?.imageId) selectEditCard(card);
    return;
  }
  if (!isMobileAppView() && !event.target.closest("button, input, label, a")) {
    desktopCardDetailView.open(card, cardElement);
    return;
  }
  if (isMobileAppView() && event.target.closest(".card-art")) {
    if (activeMode.cardMode === "itemEnvironment" && survivalResultState.kind) {
      const deckId = card.deckId === "summons" && card.rarity
        ? `summons:${card.rarity}`
        : card.deckId;
      openMobileCardModal(deckId);
      return;
    }
    openMobileArtPreview(card);
  }
});

if (scenePreview) {
  scenePreview.addEventListener("click", (event) => {
    if (!EDIT_MODE) return;
    const image = scenePreview.querySelector(".scene-preview-image[data-edit-group]");
    if (!image) return;
    selectEditTarget({
      group: image.dataset.editGroup,
      id: image.dataset.editId,
      name: image.dataset.editName,
      label: "活動大圖",
      cardKey: ""
    });
  });
}

reel.addEventListener("click", (event) => {
  if (!EDIT_MODE) {
    if (drawState.stageCard && !event.target.closest("button")) {
      if (isMobileAppView()) openMobileArtPreview(drawState.stageCard);
      else desktopCardDetailView.open(drawState.stageCard, reel);
    }
    return;
  }
  const image = reel.querySelector(".reel-scene-image[data-edit-group]");
  if (!image) return;
  const card = findCardByKey(image.dataset.cardKey);
  selectEditTarget(card ? editTargetForCard(card) : {
    group: image.dataset.editGroup,
    id: image.dataset.editId,
    name: image.dataset.editName,
    label: "抽卡機圖片",
    cardKey: ""
  });
});

selectAllCards.addEventListener("click", () => {
  setDeckSelection(activePreview, true);
  resetSecretPlaceState();
  renderAll();
  refreshSecretPlaceBoard();
});

clearCards.addEventListener("click", () => {
  setDeckSelection(activePreview, false);
  resetSecretPlaceState();
  renderAll();
  refreshSecretPlaceBoard();
});

function setResetConfirmState(active) {
  uiState.resetConfirmActive = active;
  for (const button of [resetActivePool, quickResetActivePool]) {
    if (!button) continue;
    button.classList.toggle("is-confirming", active);
    button.textContent = active ? "再按一次確認" : (button === quickResetActivePool ? "重置卡片" : uiText("button.pool.reset"));
  }
  if (uiState.resetConfirmTimer) window.clearTimeout(uiState.resetConfirmTimer);
  if (active) {
    uiState.resetConfirmTimer = window.setTimeout(() => setResetConfirmState(false), 2600);
  }
}

function resetActiveModeCards() {
  stopDraw();
  delete genericLockState.byMode[activeMode.id];
  drawState.stageCard = null;
  renderEmptyState();
  resetModeSelections();
  survivalResults.clear();
  resetSecretPlaceState();
  setResetConfirmState(false);
  renderAll();
  refreshSecretPlaceBoard();
}

function handleResetAction() {
  if (!uiState.resetConfirmActive) {
    setResetConfirmState(true);
    return;
  }
  resetActiveModeCards();
}

resetActivePool.addEventListener("click", handleResetAction);
quickResetActivePool?.addEventListener("click", handleResetAction);

ensureEditPanel();
imageService.installFallbackHandler();
window.DEBATE_CLASS_TIMER?.init();
renderStaticUiText();
renderMobileHome();
if (isMobileAppView()) {
  if (REQUESTED_MODE_ID) {
    setMode(activeMode.id);
  } else {
    setMode(activeMode.id, { deferRender: true, preserveMobileHome: true });
    mobileModeImages.renderBanner(activeMode);
    showMobileHome();
  }
} else {
  setMode(activeMode.id);
}
