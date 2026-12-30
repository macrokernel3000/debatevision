(() => {
  function findCatalogCard(card, candidates) {
    // Both imports and replay recognize the historic profession name and prefer the saved rarity.
    const name = card.deckId === "roles" && card.name === "老師" ? "學習策劃員" : card.name;
    return candidates.find((candidate) => candidate.name === name && candidate.rarity === card.rarity)
      || candidates.find((candidate) => candidate.name === name);
  }

  const groupKeys = ["items", "roles", "creatures", "aliens", "powers", "specialists"];

  function isBattleEntry(entry) {
    return entry?.meta?.survivalVariant === "battle" || String(entry?.variant || "").startsWith("冒險版");
  }

  function groupCountFor(entry, memberCount) {
    const stored = Number(entry?.meta?.groupCount);
    if (stored > 0) return stored;
    const matched = String(entry?.variant || "").match(/冒險版：(\d+)\s*組/);
    if (Number(matched?.[1]) > 0) return Number(matched[1]);
    return memberCount ? 1 : 0;
  }

  function groupSizeFor(entry, memberCount, groupCount) {
    const counts = entry?.meta?.counts || {};
    const storedSize = groupKeys.reduce((sum, key) => sum + Math.max(0, Number(counts[key]) || 0), 0);
    if (storedSize > 0 && storedSize * groupCount <= memberCount) return storedSize;
    return groupCount ? Math.ceil(memberCount / groupCount) : 0;
  }

  function groupFor(index, members) {
    return {
      id: index,
      index,
      items: members.filter((card) => card.deckId === "items"),
      roles: members.filter((card) => card.deckId === "roles"),
      creatures: members.filter((card) => card.deckId === "creatures"),
      aliens: members.filter((card) => card.deckId === "summons" && card.rarity === "異族"),
      powers: members.filter((card) => card.deckId === "summons" && card.rarity === "超能"),
      specialists: members.filter((card) => card.deckId === "summons" && card.rarity === "特職")
    };
  }

  function expeditionGroups(entry, members) {
    const groupCount = groupCountFor(entry, members.length);
    const groupSize = groupSizeFor(entry, members.length, groupCount);
    return Array.from({ length: groupCount }, (_, groupIndex) => {
      const start = groupIndex * groupSize;
      return groupFor(groupIndex + 1, members.slice(start, start + groupSize));
    });
  }

  function expeditionEquipment(entry, result) {
    const members = entry.cards.filter(card => card.deckId !== "worlds");
    const battle = members.length < entry.cards.length && isBattleEntry(entry);
    if (result.variant !== (battle ? "battle" : "survival")) return null;
    if (!battle) return result.team === null ? members[result.equipmentSlot] : null;
    const groupCount = groupCountFor(entry, members.length);
    if (!Number.isInteger(groupCount) || groupCount < 1 || groupCount > 8) return null;
    const groups = expeditionGroups(entry, members.map(card => card.deckId === "summons" && !card.rarity
      ? { ...card, rarity: findCatalogCard(card, window.DEBATE_DECKS.summons.cards)?.rarity } : card));
    let slot = result.equipmentSlot;
    for (const group of groups) {
      const kit = groupKeys.flatMap(key => group[key]);
      if (slot < kit.length) return group.index === result.team ? kit[slot] : null;
      slot -= kit.length;
    }
    return null;
  }

  function create(options) {
    function entryMeta(mode, survivalState) {
      if (mode.cardMode !== "itemEnvironment") return undefined;
      return {
        survivalVariant: survivalState.variant,
        groupCount: survivalState.groupCount,
        counts: { ...survivalState.counts },
        noEnvironment: Boolean(survivalState.noEnvironment)
      };
    }

    function describeRound({ mode, variant, meta, cards, deckLabel }) {
      return {
        modeId: mode.id,
        modeTitle: mode.title,
        variant,
        time: new Date().toISOString(),
        meta,
        cards: cards.map((card) => ({
          name: card.name,
          deckId: card.deckId,
          deckLabel: card.deckLabel || deckLabel(card.deckId) || "",
          rarity: card.rarity || "",
          hooks: Array.isArray(card.hooks) ? [...card.hooks] : []
        }))
      };
    }

    function cardsForEntry(entry) {
      return (entry?.cards || []).map((card) => {
        const found = findCatalogCard(card, options.cardsFrom(card.deckId));
        const base = found || options.normalizeCard({ ...card, lore: "", hooks: [] }, card.deckId);
        return {
          ...base,
          hooks: Array.isArray(card.hooks) && card.hooks.length ? [...card.hooks] : base.hooks
        };
      });
    }

    function salesLocks(entry, count) {
      const locks = entry.meta?.salesLocks;
      if (!Array.isArray(locks)) return [];
      const slots = ["challenge", ...Array.from({ length: count }, (_, index) => `product-${index}`)];
      return slots.filter((slot) => locks.includes(slot));
    }

    function itemEnvironment(entry, cards, secondaryDeck) {
      if (!entry || !cards.length) return null;
      const environment = cards.find((card) => card.deckId === secondaryDeck) || null;
      const rawMembers = environment
        ? cards.filter((card) => options.cardKey(card) !== options.cardKey(environment))
        : cards;
      const members = rawMembers.map((card) => options.withEnvironmentHooks(card, environment));

      if (isBattleEntry(entry) && environment) {
        const groups = expeditionGroups(entry, members);
        return { kind: "battle", environment, groups };
      }

      if (environment) {
        return {
          kind: "combo",
          environment,
          cards: members,
          hideStageInDesktopResults: true
        };
      }

      return { kind: "cards", cards: members };
    }

    function stageAndCards(cards, stageDeckId) {
      const savedStage = cards.find((card) => card.deckId === stageDeckId) || null;
      const savedHookText = cards
        .flatMap((card) => Array.isArray(card.hooks) ? card.hooks : [])
        .join("\n");
      const recoveredStage = savedStage || options.cardsFrom(stageDeckId).find((candidate) => (
        savedHookText.includes(`「${candidate.name}」`)
      )) || null;
      const stage = savedStage || recoveredStage;
      return {
        stage,
        cards: savedStage ? cards.filter((card) => options.cardKey(card) !== options.cardKey(savedStage)) : cards,
        recovered: Boolean(!savedStage && recoveredStage)
      };
    }

    function discussionLocks(entry, scope = entry.modeId) {
      const slots = scope === "importance-duel" ? ["red", "blue"]
        : scope === "metaphor-compass" ? ["prefix", "relation", "suffix"] : [];
      const saved = entry.meta?.discussionLocks;
      return Array.isArray(saved) ? slots.filter(slot => saved.includes(slot)) : [];
    }

    return Object.freeze({
      cardsForEntry,
      discussionLocks,
      entryMeta,
      describeRound,
      salesLocks,
      itemEnvironment,
      stageAndCards
    });
  }

  window.DEBATE_HISTORY_REPLAY = Object.freeze({ create, findCatalogCard, expeditionEquipment });
})();
