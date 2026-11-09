(() => {
  const controllers = window.DEBATE_MODE_CONTROLLERS ||= {};

  controllers.importanceDuel = {
    draw(ctx) {
      const [redDeck, blueDeck] = ctx.isMobileView ? [] : ctx.importanceSideDeckIds();
      const pool = (deck) => (deck ? ctx.selectedCardsFrom(deck) : ctx.importanceActiveDeckIds().flatMap(ctx.selectedCardsFrom));
      const allowed = (deck) => deck ? [deck] : ctx.importanceActiveDeckIds();
      const differentFrom = (card) => (candidate) => !card || ctx.cardKey(candidate) !== ctx.cardKey(card);
      const lockedBlue = ctx.lockedResultCard?.("blue", allowed(blueDeck));
      const red = ctx.lockedResultCard?.("red", allowed(redDeck)) || ctx.pickFromPool(pool(redDeck).filter(differentFrom(lockedBlue)), 1)[0];
      const blue = lockedBlue || ctx.pickFromPool(pool(blueDeck).filter(differentFrom(red)), 1)[0];
      if (!red || !blue || !differentFrom(red)(blue)) return ctx.renderPoolWarning();
      const cards = [red, blue];
      ctx.renderDuel(cards);
      ctx.markDrawn(cards);
      return cards;
    },
    reelPool(ctx) {
      if (!ctx.isMobileView) return ctx.importanceSideDeckIds().flatMap((deckId) => ctx.selectedCardsFrom(deckId));
      return ctx.importanceActiveDeckIds().flatMap((deckId) => ctx.selectedCardsFrom(deckId));
    }
  };
})();
