(() => {
  const prefix = "debatevision:debate-board:match:";
  const pinnedPrefix = "debatevision:debate-board:pinned-match:";
  const limit = 20, pinnedLimit = 15;
  const fields = (value, keys) => value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).every(key => keys.includes(key));
  const text = (value, max) => typeof value === "string" && value.length <= max && !/[\u0000-\u0008\u000b-\u001f\u007f]/u.test(value);
  function valid(record) {
    return fields(record, ["version", "id", "at", "topic", "pro", "con"]) && record.version === 1
      && typeof record.id === "string" && /^[A-Za-z0-9-]{1,100}$/.test(record.id)
      && Number.isSafeInteger(record.at) && record.at >= 0 && record.at <= 8640000000000000
      && text(record.topic, 200) && ["pro", "con"].every(side => {
        const team = record[side];
        return fields(team, ["team", "seats", "clock"]) && text(team.team, 80)
          && Array.isArray(team.seats) && team.seats.length >= 1 && team.seats.length <= 5
          && team.seats.every(seat => text(seat, 80)) && typeof team.clock === "string"
          && /^(?:\d{2,4}:)?[0-5]\d:[0-5]\d\.\d$/.test(team.clock);
      });
  }
  const newestFirst = (a, b) => b.at - a.at || b.id.localeCompare(a.id);
  // Property order can differ between a local snapshot and an imported copy.
  const content = record => JSON.stringify(record, ["version", "id", "at", "topic", "pro", "con", "team", "seats", "clock"]);
  function checkConflicts(records) {
    const byId = new Map();
    for (const record of records) {
      const value = content(record);
      if (byId.has(record.id) && byId.get(record.id) !== value) throw new Error("同一場紀錄的內容不一致，請檢查備份。");
      byId.set(record.id, value);
    }
  }
  function validateBatch(records, max) {
    if (!Array.isArray(records) || records.length > max || !records.every(valid)
      || new Set(records.map(record => record.id)).size !== records.length) throw new Error("備份的版本或完場紀錄格式不符。");
  }
  function additions(incoming, existing, max) {
    const ids = new Set(existing.map(record => record.id));
    const fresh = incoming.filter(record => !ids.has(record.id)).sort((a, b) => b.at - a.at);
    const added = fresh.slice(0, Math.max(0, max - existing.length));
    return { added, duplicates: incoming.length - fresh.length, full: fresh.length - added.length };
  }
  function create(storage = window.localStorage) {
    const exclusive = task => window.navigator?.locks ? window.navigator.locks.request("debatevision-board-archive", task) : task();
    function snapshot() {
      const rows = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key?.startsWith(prefix) || key?.startsWith(pinnedPrefix)) rows.push([key, storage.getItem(key)]);
      }
      return rows.sort((a, b) => a[0].localeCompare(b[0]));
    }
    function records(rows, base, skipInvalid = false) {
      const result = [];
      for (const [key, raw] of rows) {
        if (!key.startsWith(base)) continue;
        try {
          const record = JSON.parse(raw);
          if (!valid(record) || key !== base + record.id) throw new Error();
          result.push(record);
        } catch {
          if (!skipInvalid) throw new Error("目前有無法辨識的完場紀錄，請先保留原瀏覽器資料。");
        }
      }
      return result.sort(newestFirst);
    }
    function list() {
      const rows = snapshot();
      return { matches: records(rows, prefix, true).slice(0, limit), pinnedMatches: records(rows, pinnedPrefix, true).slice(0, pinnedLimit) };
    }
    function exportText() {
      const rows = snapshot();
      const matches = records(rows, prefix).slice(0, limit);
      const pinnedMatches = records(rows, pinnedPrefix).slice(0, pinnedLimit);
      checkConflicts([...matches, ...pinnedMatches]);
      return JSON.stringify({ schemaVersion: 2, kind: "debate-board-matches", matches, pinnedMatches }, null, 2);
    }
    function prepare(matches, pinnedMatches, rows) {
      validateBatch(matches, limit);
      validateBatch(pinnedMatches, pinnedLimit);
      const recent = records(rows, prefix), pinned = records(rows, pinnedPrefix);
      checkConflicts([...recent, ...pinned, ...matches, ...pinnedMatches]);
      return { ...additions(matches, recent, limit), pins: additions(pinnedMatches, pinned, pinnedLimit), signature: JSON.stringify(rows) };
    }
    function preview(raw) {
      if (typeof raw !== "string" || raw.length > 262144) throw new Error("備份超過 256 KB。");
      let file;
      try { file = JSON.parse(raw); } catch { throw new Error("請選擇完場紀錄的 JSON 備份。"); }
      const allowed = ["schemaVersion", "kind", "matches"];
      if (file?.schemaVersion === 2) allowed.push("pinnedMatches");
      if (!fields(file, allowed) || ![1, 2].includes(file.schemaVersion) || file.kind !== "debate-board-matches") {
        throw new Error("備份的版本或完場紀錄格式不符。");
      }
      return prepare(file.matches, file.schemaVersion === 2 ? file.pinnedMatches : [], snapshot());
    }
    async function merge(plan) {
      if (!window.navigator?.locks) throw new Error("此瀏覽器無法安全合併多分頁紀錄，請改用新版瀏覽器；仍可匯出備份。");
      return exclusive(() => {
        const rows = snapshot();
        if (JSON.stringify(rows) !== plan.signature) throw new Error("完場紀錄已在其他分頁變更，請重新選檔預覽。");
        const checked = prepare(plan.added, plan.pins.added, rows);
        if (checked.full || checked.pins.full || checked.duplicates || checked.pins.duplicates) throw new Error("紀錄已變更，請重新預覽。");
        const written = [];
        try {
          for (const [base, batch] of [[prefix, checked.added], [pinnedPrefix, checked.pins.added]]) {
            for (const record of batch) {
              const key = base + record.id;
              if (storage.getItem(key) !== null) throw new Error("紀錄已變更，請重新預覽。");
              const raw = JSON.stringify(record);
              storage.setItem(key, raw);
              written.push([key, raw]);
            }
          }
        } catch (error) {
          let remaining = 0;
          for (const [key, raw] of written) {
            try { if (storage.getItem(key) === raw) storage.removeItem(key); }
            catch { remaining++; }
          }
          if (remaining) throw new Error("仍有 " + remaining + " 場新增紀錄未能回復，請重新選檔預覽以補齊；原紀錄保留。");
          throw error;
        }
        return written.length;
      });
    }
    function checkStored(record, base) {
      const key = base + record.id, raw = storage.getItem(key);
      if (raw === null) return false;
      checkConflicts([record, ...records([[key, raw]], base)]);
      return true;
    }
    async function setPinned(record, desired, confirmLast = false) {
      if (!valid(record) || typeof desired !== "boolean") throw new Error("完場紀錄格式不符。");
      if (!window.navigator?.locks) throw new Error("此瀏覽器無法安全更新釘選，請改用新版瀏覽器。");
      return exclusive(() => {
        const key = pinnedPrefix + record.id;
        const pinned = checkStored(record, pinnedPrefix);
        if (desired === pinned) return { pinned };
        const inRecent = checkStored(record, prefix);
        if (!desired) {
          if (!inRecent && !confirmLast) return { pinned, needsConfirmation: true };
          storage.removeItem(key);
        } else {
          if (!inRecent) throw new Error("這場已不在最近紀錄中。");
          if (snapshot().filter(([id]) => id.startsWith(pinnedPrefix)).length >= pinnedLimit) throw new Error("最多釘選 15 場，請先取消其他釘選。");
          storage.setItem(key, JSON.stringify(record));
        }
        return { pinned: desired };
      });
    }
    async function save(record) {
      if (!valid(record)) throw new Error("完場紀錄格式不符。");
      return exclusive(() => {
        checkStored(record, pinnedPrefix);
        if (!checkStored(record, prefix)) storage.setItem(prefix + record.id, JSON.stringify(record));
        let cleanupFailed = false;
        try {
          // Keep this completion even when imported clocks are dated in the future.
          const others = records(snapshot(), prefix).filter(item => item.id !== record.id);
          for (const old of others.slice(limit - 1)) {
            try { storage.removeItem(prefix + old.id); } catch { cleanupFailed = true; }
          }
        } catch { cleanupFailed = true; }
        return { cleanupFailed };
      });
    }
    return Object.freeze({ exportText, preview, merge, save, list, setPinned });
  }
  window.DEBATE_BOARD_ARCHIVE = Object.freeze({ create, prefix, pinnedPrefix });
})();
