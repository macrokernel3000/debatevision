(() => {
  const controllers = window.DEBATE_MODE_CONTROLLERS ||= {};

  const challengeLabels = { supply: "客戶需求", story: "什麼特色", target: "目標客群" };
  const noConceptCard = {
    name: "無概念",
    lore: "本輪不抽概念，直接用商品本身編織一個銷售故事。",
    icon: "$",
    deckId: "concepts",
    deckLabel: "故事版",
    rarity: "",
    hooks: [
      "替商品建立一個有畫面感的使用情境。",
      "說明商品背後可能代表的情緒、回憶或身份。",
      "把平凡商品包裝成讓人願意購買的故事。"
    ]
  };
  controllers.salesPitch = {
    challengeLabels,
    noConceptCard,
    draw(ctx) {
      if (ctx.salesVariant === "supply") return drawSupply(ctx);
      if (ctx.salesVariant === "story") return drawStory(ctx);
      return drawTarget(ctx);
    },
    reelPool(ctx) {
      if (ctx.salesVariant === "supply") return ctx.selectedCardsFrom("needs");
      return ctx.selectedCardsFrom("items");
    }
  };

  function drawSupply(ctx) {
    const need = ctx.lockedResultCard?.("challenge", ["needs"]) || ctx.pickFrom("needs", 1)[0];
    const items = (ctx.drawWithLockedSlots?.("product", ctx.count, ctx.selectedCardsFrom("items")) || ctx.pickFrom("items", ctx.count)).map((card) => ctx.cardWithSalesNeedHooks(card, need));
    if (!need || items.length < ctx.count) return ctx.renderPoolWarning();
    ctx.renderSalesPair(items, need, { left: "我的產品", right: challengeLabels.supply });
    ctx.markDrawn([need, ...items]);
    return [need, ...items];
  }

  function drawStory(ctx) {
    const locked = ctx.lockedResultCard?.("challenge", ["concepts"]);
    const concept = ctx.salesNoConcept ? null : (locked?.name !== noConceptCard.name && locked) || ctx.pickFrom("concepts", 1)[0];
    const items = (ctx.drawWithLockedSlots?.("product", ctx.count, ctx.selectedCardsFrom("items")) || ctx.pickFrom("items", ctx.count)).map((card) => ctx.cardWithSalesStoryHooks(card, concept));
    if ((!ctx.salesNoConcept && !concept) || items.length < ctx.count) return ctx.renderPoolWarning();
    const stageCard = concept || noConceptCard;
    ctx.renderSalesPair(items, stageCard, { left: "我的產品", right: challengeLabels.story });
    if (concept) ctx.markDrawn([concept, ...items]);
    else ctx.markDrawn(items);
    return [stageCard, ...items];
  }

  function drawTarget(ctx) {
    const pool = ctx.selectedSalesAudienceCards();
    const locked = ctx.lockedResultCard?.("challenge", [ctx.salesAudienceDeck]);
    const allowed = locked && (locked.deckId !== "summons" || ctx.summonCategorySelection?.has(locked.rarity));
    const audience = (allowed ? locked : null) || ctx.pickFromPool([...pool], 1)[0];
    const items = (ctx.drawWithLockedSlots?.("product", ctx.count, ctx.selectedCardsFrom("items")) || ctx.pickFrom("items", ctx.count)).map((card) => ctx.cardWithSalesTargetHooks(card, audience));
    if (!audience || items.length < ctx.count) return ctx.renderPoolWarning();
    ctx.renderSalesPair(items, audience, { left: "我的產品", right: challengeLabels.target });
    ctx.markDrawn([audience, ...items]);
    return [audience, ...items];
  }
})();
