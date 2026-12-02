(() => {
  const storageKey = "debatevision:summon-resume-v1";
  const skippedKey = storageKey + ":skipped";
  const maximumLength = 32768;
  function create({ room, results, api, restore, fresh }) {
    const history = window.DEBATE_HISTORY_SERVICE.create();
    const poolKeys = new Set((window.DEBATE_DECKS.summons?.cards || []).map((card) => api.cardKey({ ...card, deckId: "summons" })));
    const categories = new Set([...room.querySelectorAll("[data-summon-type]")].map((button) => button.dataset.summonType));
    const warning = document.createElement("p");
    warning.className = "summon-resume-warning";
    warning.setAttribute("role", "status");
    const dialog = document.createElement("dialog");
    dialog.className = "summon-resume";
    dialog.setAttribute("aria-labelledby", "summon-resume-title");
    dialog.setAttribute("aria-describedby", "summon-resume-copy");
    dialog.innerHTML = '<span aria-hidden="true">↻</span><h2 id="summon-resume-title">繼續上局</h2><p id="summon-resume-copy"></p><div><button type="button" data-summon-resume>繼續上局</button><button type="button" data-summon-new>新開一局</button></div><p role="status" data-summon-resume-status></p>';
    document.body.append(dialog);
    const continueButton = dialog.querySelector("[data-summon-resume]");
    const newButton = dialog.querySelector("[data-summon-new]");
    let offered;
    const text = (value, limit) => typeof value === "string" && value.length > 0 && value.length <= limit;
    const list = (value, limit, test) => Array.isArray(value) && value.length <= limit && new Set(value).size === value.length && value.every(test);
    function validate(value) {
      const draft = value?.draft;
      const table = draft?.table;
      if (value?.version !== 1 || !Number.isSafeInteger(value.savedAt) || value.savedAt < 1 || value.savedAt > Date.now() + 60000 ||
          !text(draft?.roundId, 2048) || !text(draft?.mission, 120) || typeof draft.count !== "string" || !/^[1-6]$/.test(draft.count) ||
          !list(draft?.types, 3, (type) => categories.has(type)) || !draft.types.length ||
          !list(draft?.locks, 6, (slot) => typeof slot === "string" && /^card-[0-5]$/.test(slot)) ||
          !list(value.pool, poolKeys.size, (key) => text(key, 256) && poolKeys.has(key)) ||
          typeof table?.roleKey !== "string" || table.roleKey.length > 256 || !Number.isInteger(table.phase) || table.phase < 0 || table.phase > 3 ||
          !Number.isInteger(table.turns) || table.turns < 0 || table.turns > 998) throw new Error("上局續玩資料已失效，請新開一局。");
      const entry = history.entry("reality-summon", draft.roundId) || history.pinnedEntry("reality-summon", draft.roundId);
      if (!entry) throw new Error("找不到上局紀錄，請新開一局。");
      const mission = entry.cards?.find((card) => card.deckId === "missions");
      const roles = api.cardsFromHistoryEntry(entry).filter((card) => card.deckId === "summons");
      if (mission?.name !== draft.mission || !roles.length || roles.length > 6 ||
          draft.locks.some((slot) => Number(slot.slice(5)) >= roles.length) ||
          (table.roleKey && !roles.some((card) => api.cardKey(card) === table.roleKey)) || (!table.roleKey && table.phase > 0)) {
        throw new Error("上局任務或角色已變更，請新開一局。");
      }
      return { version: 1, savedAt: value.savedAt, pool: [...value.pool], draft: {
        roundId: draft.roundId, mission: draft.mission, browsed: draft.mission, count: draft.count,
        types: [...draft.types], locks: [...draft.locks], table: { roleKey: table.roleKey, phase: table.phase, turns: table.turns }
      } };
    }
    function read() {
      let raw;
      try {
        raw = localStorage.getItem(storageKey);
        if (raw === null || localStorage.getItem(skippedKey) === raw) return { raw: null };
        if (raw.length > maximumLength) throw new Error("上局續玩資料過大，請新開一局。");
        return { raw, snapshot: validate(JSON.parse(raw)) };
      } catch (error) { return { raw, error: /^(上局|找不到)/.test(error.message) ? error.message : "無法讀取上局續玩資料，請新開一局。" }; }
    }
    function warn(message) {
      warning.textContent = message;
      if (!results.hidden) results.querySelector(".section-head").after(warning);
      else room.prepend(warning);
    }
    function save(draft, pool) {
      try {
        const snapshot = validate({ version: 1, savedAt: Date.now(), draft, pool });
        const raw = JSON.stringify(snapshot);
        if (raw.length > maximumLength) throw new Error("續玩資料過大。");
        localStorage.setItem(storageKey, raw);
        warn("");
      } catch { warn("無法保存續玩進度，關閉後不能接續。請先匯出活動紀錄。"); }
    }
    function offer(latest = read(), message = "") {
      offered = latest;
      if (offered.raw === null && !dialog.open) return;
      dialog.querySelector("#summon-resume-title").textContent = offered.snapshot ? "繼續上局" : "上局無法續玩";
      dialog.querySelector("#summon-resume-copy").textContent = offered.snapshot?.draft.mission || offered.error || "目前沒有待接續的進度。";
      dialog.querySelector("[data-summon-resume-status]").textContent = message;
      continueButton.hidden = !offered.snapshot;
      if (!dialog.open) dialog.showModal();
      (offered.snapshot ? continueButton : newButton).focus();
    }
    const changedMessage = "上局資料已更新，請確認目前顯示的任務，再選擇繼續或新開。";
    continueButton.addEventListener("click", () => {
      const latest = read();
      if (!latest.snapshot || latest.raw !== offered.raw) {
        offer(latest, latest.error || changedMessage);
        return;
      }
      if (restore(latest.snapshot)) dialog.close();
      else dialog.querySelector("[data-summon-resume-status]").textContent = "無法恢復這一局，請新開一局。";
    });
    newButton.addEventListener("click", () => {
      let message = "";
      try {
        const latest = read();
        if (latest.raw === undefined) throw new Error();
        if (latest.raw !== null) {
          if (latest.raw !== offered.raw) { offer(latest, changedMessage); return; }
          // The active tab may save between this read and write. Only dismiss the exact offer.
          localStorage.setItem(skippedKey, latest.raw);
          const remaining = read();
          if (remaining.raw !== null) {
            if (remaining.raw === undefined || remaining.raw === latest.raw) throw new Error();
            offer(remaining, changedMessage);
            return;
          }
        }
      } catch { message = "無法確認已略過上局。本頁可新開，關閉後可能仍看到舊進度。"; }
      dialog.close();
      fresh();
      warn(message);
    });
    dialog.addEventListener("cancel", (event) => event.preventDefault());
    dialog.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); }
    });
    return Object.freeze({ save, offer });
  }
  window.DebateVisionSummonResume = Object.freeze({ create });
})();
