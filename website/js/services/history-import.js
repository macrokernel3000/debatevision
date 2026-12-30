(() => {
  "use strict";
  const maxBytes = 4 * 1024 * 1024;
  const countKeys = ["items", "roles", "creatures", "aliens", "powers", "specialists"];

  function requireValue(ok, message) {
    if (!ok) throw new Error(message);
  }

  function fields(value, names) {
    return value !== null && typeof value === "object" && !Array.isArray(value)
      && Object.keys(value).every((key) => names.includes(key));
  }

  // Saved text also reaches older replay views that build HTML attributes.
  function plain(value, max) {
    return typeof value === "string" && value.length <= max
      && !/[<>&"'`\\\u0000-\u001f\u007f]/u.test(value)
      && !/[\ud800-\udfff]/u.test(value);
  }

  function integer(value, min, max) {
    return Number.isSafeInteger(value) && value >= min && value <= max;
  }

  function shortResultText(value, max = 40) {
    return typeof value === "string" && value.length <= max && Boolean(value.trim())
      && !/[\u0000-\u001f\u007f]/u.test(value);
  }

  function validSessionResult(scope, result) {
    if (!result || result.version !== 1 || typeof result.completedAt !== "string"
      || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(result.completedAt)) return false;
    const time = Date.parse(result.completedAt);
    const timestamp = result.completedAt.includes(".") ? result.completedAt : result.completedAt.slice(0, -1) + ".000Z";
    if (!Number.isFinite(time) || new Date(time).toISOString() !== timestamp) return false;
    const common = ["version", "kind", "completedAt"];
    if (scope === "item-survival" && result.kind === "expedition") {
      return fields(result, [...common, "variant", "equipmentSlot", "team"]) && integer(result.equipmentSlot, 0, 2047)
        && ((result.variant === "survival" && result.team === null) || (result.variant === "battle" && integer(result.team, 1, 8)));
    }
    if (scope === "metaphor-compass" && result.kind === "metaphor") {
      return fields(result, [...common, "condition"]) && (!("condition" in result) || shortResultText(result.condition, 80));
    }
    if (scope === "sales-command" && result.kind === "sales") {
      return fields(result, [...common, "decision", "productSlot"]) && ["buy", "consider", "decline"].includes(result.decision)
        && integer(result.productSlot, 0, 5);
    }
    if (scope === "where-am-i" && result.kind === "inference") {
      return fields(result, [...common, "challenge", "outcome", "questions", "guesses"])
        && typeof result.challenge === "boolean" && ["solved", "exhausted", "revealed"].includes(result.outcome)
        && integer(result.questions, 0, 5) && integer(result.guesses, 0, result.challenge ? 3 : 0)
        && (result.outcome === "exhausted") === (result.guesses === 3);
    }
    if (scope === "importance-duel" && result.kind === "duel") {
      return fields(result, [...common, "aspect", "context", "verdict"]) && shortResultText(result.aspect)
        && (!("context" in result) || shortResultText(result.context)) && ["red", "blue", "more-reasons"].includes(result.verdict);
    }
    return scope === "reality-summon" && result.kind === "summon" && fields(result, [...common, "proposalSlot", "turns"])
      && (result.proposalSlot === null || integer(result.proposalSlot, 0, 7)) && integer(result.turns, 0, 999);
  }

  function validMeta(meta, scope) {
    if (!fields(meta, ["sessionResult", "survivalVariant", "groupCount", "counts", "noEnvironment", "summonLocks", "salesVariant", "metaphorVariant", "salesLocks", "salesProductSlot", "islandLocks", "discussionLocks"])) return false;
    if ("discussionLocks" in meta) {
      const slots = scope === "importance-duel" ? ["red", "blue"]
        : scope === "metaphor-compass" ? ["prefix", "relation", "suffix"] : [];
      const locks = meta.discussionLocks;
      if (!Array.isArray(locks) || locks.length > slots.length || new Set(locks).size !== locks.length
        || !locks.every(slot => slots.includes(slot)) || !slots.length) return false;
    }
    if ("salesProductSlot" in meta && (scope !== "sales-command" || !integer(meta.salesProductSlot, 0, 5))) return false;
    if ("sessionResult" in meta && !validSessionResult(scope, meta.sessionResult)) return false;
    for (const [name, values] of Object.entries({
      survivalVariant: ["battle", "survival"], salesVariant: ["supply", "story", "target"], metaphorVariant: ["abstract", "concrete"]
    })) {
      if (name in meta && !values.includes(meta[name])) return false;
    }
    if ("groupCount" in meta && !integer(meta.groupCount, 1, 8)) return false;
    if ("noEnvironment" in meta && typeof meta.noEnvironment !== "boolean") return false;
    if ("counts" in meta && (!fields(meta.counts, countKeys) || !Object.values(meta.counts).every((n) => integer(n, 0, 12)))) return false;
    return ["summonLocks", "salesLocks", "islandLocks"].every((key) => !(key in meta) || (
      Array.isArray(meta[key]) && meta[key].length <= 32 && meta[key].every((v) => plain(v, 128))
    ));
  }

  function validCard(card, island) {
    if (!fields(card, ["name", "deckId", "deckLabel", "rarity", "hooks"]) || !plain(card.name, 256) || !card.name.trim()) return false;
    if (!island && !(typeof card.deckId === "string" && Object.hasOwn(window.DEBATE_DECKS, card.deckId))) return false;
    return ["deckId", "deckLabel", "rarity"].every((key) => !(key in card) || plain(card[key], 128))
      && (!("hooks" in card) || (Array.isArray(card.hooks) && card.hooks.length <= 64 && card.hooks.every((v) => plain(v, 2048))));
  }

  function validEntry(entry, scope) {
    if (!fields(entry, ["id", "modeId", "modeTitle", "variant", "time", "meta", "cards", "roundNumber", "drawCount"])) return false;
    if ("modeId" in entry && entry.modeId !== scope) return false;
    if ("id" in entry && (!plain(entry.id, 256) || !entry.id.trim())) return false;
    if ("roundNumber" in entry && !integer(entry.roundNumber, 1, 100000000)) return false;
    if ("drawCount" in entry && !integer(entry.drawCount, 1, 6)) return false;
    if ("time" in entry && (!plain(entry.time, 64) || !Number.isFinite(Date.parse(entry.time)))) return false;
    if (!["modeTitle", "variant"].every((key) => !(key in entry) || plain(entry[key], 256))) return false;
    const groups = entry.variant?.match(/冒險版：(\d+)\s*組/);
    if (groups && !integer(Number(groups[1]), 1, 8)) return false;
    return (!("meta" in entry) || validMeta(entry.meta, scope)) && Array.isArray(entry.cards)
      && integer(entry.cards.length, 1, 2048) && entry.cards.every((card) => validCard(card, scope === "wonder-island"));
  }

  async function readFile(file, scope) {
    requireValue(file.size <= maxBytes, "檔案超過 4 MB，請選擇單一活動的紀錄備份。");
    let data;
    try { data = JSON.parse(await file.text()); }
    catch { throw new Error("無法讀取 JSON，請選擇從「匯出目前活動紀錄」下載的檔案。"); }
    requireValue(data && typeof data === "object" && !Array.isArray(data), "備份格式不符。");
    requireValue(!("schemaVersion" in data) || data.schemaVersion === 1, "此備份版本尚不支援，請用匯出時的版本開啟。");
    requireValue(data.scope === scope, "這是其他活動的備份，請到原活動的紀錄區匯入。");
    for (const [key, label] of [["recent", "最近"], ["pinned", "釘選"]]) {
      requireValue(Array.isArray(data[key]) && data[key].length <= 100, label + "紀錄必須是清單，且每份最多可讀取 100 筆。");
      data[key].forEach((entry, i) => {
        const position = label + "紀錄第 " + (i + 1) + " 筆";
        requireValue(validEntry(entry, scope), position + "的欄位、卡牌或設定無法辨識。");
        const result = entry.meta?.sessionResult;
        if (result?.kind === "expedition") requireValue(window.DEBATE_HISTORY_REPLAY.expeditionEquipment(entry, result),
          position + "的出發裝備、隊伍與原始牌組不符。");
        if (result?.kind === "metaphor") {
          requireValue(entry.cards.length === 3 && entry.cards[1].deckId === "relations", position + "的命題缺少兩端的詞或中間的關係。");
        }
        if (result?.kind === "sales" || entry.meta?.salesProductSlot !== undefined) {
          const products = entry.cards[0].deckId === "items" ? entry.cards : entry.cards.slice(1);
          requireValue(products.every((card) => card.deckId === "items") &&
            [entry.meta?.salesProductSlot, result?.productSlot].every((slot) => slot === undefined || slot < products.length),
            position + "的主推設定指向不存在的商品。");
        }
        if (scope === "wonder-island") return;
        for (const [index, card] of entry.cards.entries()) {
          // The sales story may start with a generated placeholder when no concept is drawn.
          if (scope === "sales-command" && index === 0 && card.deckId === "concepts" && card.name === "無概念") continue;
          const deck = window.DEBATE_DECKS[card.deckId];
          requireValue(window.DEBATE_HISTORY_REPLAY.findCatalogCard(card, deck.cards),
            position + "的「" + card.name + "」不在目前的" + deck.label + "中。請使用包含這張牌的遊戲版本匯入。");
        }
      });
    }
    return { recent: data.recent, pinned: data.pinned };
  }

  function plan(data, buckets, keyFor) {
    const originals = new Map();
    for (const { current } of buckets) {
      for (const entry of current) originals.set(keyFor(entry), entry);
    }
    return buckets.map(({ name, current, limit }) => {
      const keys = new Set(current.map(keyFor));
      const add = [];
      let duplicates = 0, full = 0;
      for (const entry of data[name]) {
        const key = keyFor(entry);
        if (keys.has(key)) { duplicates++; continue; }
        keys.add(key);
        if (current.length + add.length >= limit) { full++; continue; }
        if (!originals.has(key)) originals.set(key, entry);
        add.push(originals.get(key));
      }
      return { add, duplicates, full, limit };
    });
  }

  window.DEBATE_HISTORY_IMPORT = Object.freeze({ readFile, plan, validSessionResult });
})();
