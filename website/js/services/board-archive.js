(() => {
  const prefix = "debatevision:debate-board:match:";
  const limit = 20;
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
  function create(storage = window.localStorage) {
    const exclusive = task => window.navigator?.locks ? window.navigator.locks.request("debatevision-board-archive", task) : task();
    function snapshot() {
      const rows = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key?.startsWith(prefix)) rows.push([key, storage.getItem(key)]);
      }
      rows.sort((a, b) => a[0].localeCompare(b[0]));
      return rows;
    }
    function records(rows) {
      return rows.map(([key, raw]) => {
        const value = JSON.parse(raw);
        if (!valid(value) || key !== prefix + value.id) throw new Error("目前有無法辨識的完場紀錄，請先保留原瀏覽器資料。");
        return value;
      }).sort((a, b) => b.at - a.at || b.id.localeCompare(a.id));
    }
    function exportText() {
      return JSON.stringify({ schemaVersion: 1, kind: "debate-board-matches", matches: records(snapshot()).slice(0, limit) }, null, 2);
    }
    function preview(raw) {
      if (typeof raw !== "string" || raw.length > 262144) throw new Error("備份超過 256 KB。");
      let file;
      try { file = JSON.parse(raw); } catch { throw new Error("請選擇完場紀錄的 JSON 備份。"); }
      if (!fields(file, ["schemaVersion", "kind", "matches"]) || file.schemaVersion !== 1 || file.kind !== "debate-board-matches"
        || !Array.isArray(file.matches) || file.matches.length > limit || !file.matches.every(valid)
        || new Set(file.matches.map(record => record.id)).size !== file.matches.length) throw new Error("備份的版本或完場紀錄格式不符。");
      const rows = snapshot();
      const existing = records(rows);
      const ids = new Set(existing.map(record => record.id));
      const fresh = file.matches.filter(record => !ids.has(record.id)).sort((a, b) => b.at - a.at);
      const added = fresh.slice(0, Math.max(0, limit - existing.length));
      return { added, duplicates: file.matches.length - fresh.length, full: fresh.length - added.length, signature: JSON.stringify(rows) };
    }
    async function merge(plan) {
      if (!window.navigator?.locks) throw new Error("此瀏覽器無法安全合併多分頁紀錄，請改用新版瀏覽器；仍可匯出備份。");
      const perform = () => {
        if (JSON.stringify(snapshot()) !== plan.signature) throw new Error("完場紀錄已在其他分頁變更，請重新選檔預覽。");
        const written = [];
        try {
          for (const record of plan.added) {
            if (!valid(record)) throw new Error("完場紀錄格式不符。");
            const key = prefix + record.id;
            if (storage.getItem(key) !== null) throw new Error("紀錄已變更，請重新預覽。");
            storage.setItem(key, JSON.stringify(record));
            written.push([key, JSON.stringify(record)]);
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
      };
      return exclusive(perform);
    }
    async function save(record) {
      if (!valid(record)) throw new Error("完場紀錄格式不符。");
      return exclusive(() => {
        const key = prefix + record.id;
        storage.setItem(key, JSON.stringify(record));
        let cleanupFailed = false;
        try {
          // Keep this completion even when imported clocks are dated in the future.
          const others = records(snapshot()).filter(item => item.id !== record.id);
          for (const old of others.slice(limit - 1)) {
            try { storage.removeItem(prefix + old.id); } catch { cleanupFailed = true; }
          }
        } catch { cleanupFailed = true; }
        return { cleanupFailed };
      });
    }
    return Object.freeze({ exportText, preview, merge, save });
  }
  window.DEBATE_BOARD_ARCHIVE = Object.freeze({ create });
})();
