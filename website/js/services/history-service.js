(() => {
  function createHistoryService({
    storageKey = "debatevision-draw-history",
    limit = 20,
    pinnedLimit = 15
  } = {}) {
    const pinnedStorageKey = `${storageKey}-pinned`;
    const cached = new Map();
    const pending = new Map();
    const listeners = new Set();

    function read(key) {
      try {
        const stored = JSON.parse(window.localStorage.getItem(key) || "{}");
        cached.set(key, stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {});
      } catch { /* Use the last readable data while storage is unavailable. */ }
      const data = { ...cached.get(key) };
      for (const apply of pending.get(key) || []) apply(data);
      return data;
    }

    function change(key, apply) {
      const data = read(key);
      apply(data);
      try {
        window.localStorage.setItem(key, JSON.stringify(data));
        cached.set(key, data);
        pending.delete(key);
      } catch {
        pending.set(key, [...(pending.get(key) || []), apply]);
      }
      return data;
    }

    function transact(action) {
      // Web Locks serialize the full read and write across tabs on HTTPS and localhost.
      return window.navigator?.locks
        ? window.navigator.locks.request(storageKey, action)
        : Promise.resolve(action());
    }

    function entryKey(entry) {
      return encodeURIComponent(entry.id || JSON.stringify({
        roundNumber: entry.roundNumber,
        variant: entry.variant || "",
        cards: entry.cards || []
      }));
    }

    function entries(scope) {
      return (read(storageKey)[scope] || []).slice(0, limit);
    }

    function remember(scope, value) {
      return transact(() => {
        const current = entries(scope);
        const existing = value.id && current.find((entry) => entry.id === value.id);
        if (existing) return existing;
        const storedEntry = {
          ...value,
          id: value.id || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
        };
        const saved = change(storageKey, (data) => {
          const recent = data[scope] || [];
          if (recent.some((entry) => entry.id === storedEntry.id)) return;
          const roundNumber = Math.max(0, ...recent.map((entry) => Number(entry.roundNumber) || 0)) + 1;
          data[scope] = [{ ...storedEntry, roundNumber }, ...recent].slice(0, limit);
        });
        return saved[scope][0];
      });
    }

    function entry(scope, key) {
      return entries(scope).find((item) => entryKey(item) === key);
    }

    function pinnedEntries(scope) {
      return (read(pinnedStorageKey)[scope] || []).slice(0, pinnedLimit);
    }

    function pinnedEntry(scope, key) {
      return pinnedEntries(scope).find((item) => entryKey(item) === key);
    }

    function removePin(scope, key) {
      change(pinnedStorageKey, (data) => {
        data[scope] = (data[scope] || []).filter((item) => entryKey(item) !== key);
      });
    }

    function togglePin(scope, key) {
      return transact(() => {
        if (pinnedEntry(scope, key)) {
          removePin(scope, key);
          return { changed: true, pinned: false };
        }
        const selected = entry(scope, key);
        if (!selected) return { changed: false, pinned: false };
        if (pinnedEntries(scope).length >= pinnedLimit) {
          return { changed: false, pinned: false, full: true, limit: pinnedLimit };
        }
        change(pinnedStorageKey, (data) => {
          const current = (data[scope] || []).filter((item) => entryKey(item) !== key);
          data[scope] = [selected, ...current].slice(0, pinnedLimit);
        });
        return { changed: true, pinned: true };
      });
    }

    function unpin(scope, key) {
      return transact(() => {
        if (!pinnedEntry(scope, key)) return { changed: false };
        removePin(scope, key);
        return { changed: true };
      });
    }

    function updateMeta(scope, key, field, value) {
      return transact(() => {
        let changed = false;
        let persisted = true;
        for (const storage of [storageKey, pinnedStorageKey]) {
          if (!(read(storage)[scope] || []).some((item) => entryKey(item) === key)) continue;
          change(storage, (data) => {
            if (data[scope]) data[scope] = data[scope].map((item) => (
              entryKey(item) === key ? { ...item, meta: { ...item.meta, [field]: value } } : item
            ));
          });
          changed = true;
          if (pending.has(storage)) persisted = false;
        }
        return { changed, persisted: changed && persisted };
      });
    }

    async function updateSummary(scope, key, field, value) {
      const status = await updateMeta(scope, key, field, value);
      if (status.changed) for (const listener of listeners) listener();
      return status;
    }

    async function updateSessionResult(scope, key, result) {
      if (!window.DEBATE_HISTORY_IMPORT.validSessionResult(scope, result)) throw new Error("這份結算結果的欄位與活動不符。");
      return updateSummary(scope, key, "sessionResult", { ...result });
    }

    function updateSalesProduct(key, slot) {
      const scope = "sales-command";
      const row = entry(scope, key) || pinnedEntry(scope, key);
      const count = row?.cards.filter((card) => card.deckId === "items").length || 0;
      if (!Number.isInteger(slot) || slot < 0 || slot >= count || slot > 5) return Promise.resolve({ changed: false });
      return updateSummary(scope, key, "salesProductSlot", slot);
    }

    function exportScope(scope) {
      return {
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        scope,
        recent: entries(scope),
        pinned: pinnedEntries(scope)
      };
    }

    function importBuckets(scope) {
      if (!window.navigator?.locks) throw new Error("請用支援分頁鎖定的瀏覽器，從 HTTPS 網站或本機啟動器開啟後再匯入。");
      if (pending.size) throw new Error("這個分頁仍有尚未儲存的紀錄。請先匯出備份，待瀏覽器可儲存後再匯入。");
      return [[storageKey, "recent", limit], [pinnedStorageKey, "pinned", pinnedLimit]].map(([key, name, limit]) => {
        try {
          const raw = window.localStorage.getItem(key);
          const stored = raw === null ? {} : JSON.parse(raw);
          if (!stored || Array.isArray(stored) || typeof stored !== "object") throw new Error();
          const current = Object.hasOwn(stored, scope) ? stored[scope] : [];
          if (!Array.isArray(current) || !current.every((item) => item && Array.isArray(item.cards))) throw new Error();
          return { key, name, limit, raw, stored, current };
        } catch { throw new Error("無法讀取原有紀錄，已停止匯入。請先檢查瀏覽器儲存空間。"); }
      });
    }

    function previewImport(scope, data) {
      const buckets = importBuckets(scope);
      const plan = window.DEBATE_HISTORY_IMPORT.plan(data, buckets, entryKey);
      const revision = JSON.stringify(buckets.map((bucket) => bucket.current));
      return { plan, revision };
    }

    function mergeImport(scope, data, revision) {
      return transact(() => {
        const buckets = importBuckets(scope);
        if (revision !== JSON.stringify(buckets.map((bucket) => bucket.current))) {
          throw new Error("預覽後，這個活動的紀錄已經變更。請再選一次檔案，確認最新的合併筆數。");
        }
        const plan = window.DEBATE_HISTORY_IMPORT.plan(data, buckets, entryKey);
        const written = [];
        try {
          for (const [i, bucket] of buckets.entries()) {
            if (!plan[i].add.length) continue;
            bucket.stored[scope] = [...bucket.current, ...plan[i].add];
            window.localStorage.setItem(bucket.key, JSON.stringify(bucket.stored));
            written.push(bucket);
          }
        } catch {
          try {
            // Both legacy keys are covered by the same cross-tab lock.
            for (const { key, raw } of written) {
              if (raw === null) window.localStorage.removeItem(key);
              else window.localStorage.setItem(key, raw);
            }
          } catch { throw new Error("只有部分清單寫入成功。請重新開啟紀錄區核對，再用同一備份補齊。"); }
          throw new Error("瀏覽器無法儲存，這次匯入已取消。請確認儲存權限與可用空間後再試。");
        }
        for (const bucket of written) cached.set(bucket.key, bucket.stored);
        return plan;
      });
    }

    function clearScope(scope) {
      return transact(() => {
        const remove = (data) => { delete data[scope]; };
        change(storageKey, remove);
        change(pinnedStorageKey, remove);
      });
    }

    function watch(listener) {
      listeners.add(listener);
      window.addEventListener("storage", (event) => {
        if (event.key === storageKey || event.key === pinnedStorageKey || event.key === null) listener();
      });
    }

    return Object.freeze({
      entryKey,
      entries,
      remember,
      entry,
      pinnedEntries,
      pinnedEntry,
      togglePin,
      unpin,
      updateRoundLocks: updateMeta,
      updateSalesProduct,
      updateSessionResult,
      exportScope,
      previewImport,
      mergeImport,
      clearScope,
      watch,
      pinnedLimit,
      get storageUnavailable() { return pending.size > 0; }
    });
  }

  window.DEBATE_HISTORY_SERVICE = Object.freeze({ create: createHistoryService });
})();
