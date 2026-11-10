(() => {
  const controllers = window.DEBATE_MODE_CONTROLLERS ||= {};

  controllers.summonMission = {
    draw(ctx) {
      const chosen = ctx.chosenSummonMission;
      const mission = chosen || ctx.lockedResultCard?.("stage", [ctx.activeSecondaryLibrary]) || ctx.pickFrom(ctx.activeSecondaryLibrary, 1)[0];
      const pool = [...ctx.selectedSummonCards()];
      const eligibleLock = chosen ? (card) => ctx.summonCategorySelection.has(card.rarity) : undefined;
      const cards = (ctx.drawWithLockedSlots?.("card", ctx.count, pool, eligibleLock) || ctx.pickFromPool(pool, ctx.count)).map((card) => ({
        ...card,
        hooks: ctx.buildHooks(card.name, card.deckId, card.rarity, {
          mission: mission?.name || "",
          missionName: mission?.name || "",
          role: card.name,
          roleName: card.name
        })
      }));
      if (!mission || cards.length < ctx.count) return ctx.renderPoolWarning();
      ctx.renderCombo(mission, cards, "本輪任務", { hideStageInDesktopResults: true });
      ctx.markDrawn(chosen ? cards : [mission, ...cards]);
      return [mission, ...cards];
    },
    reelPool(ctx) {
      return ctx.selectedSummonCards();
    }
  };
})();
