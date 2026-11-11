(() => {
  function createHistoryService({
    storageKey = "debatevision-draw-history",
    limit = 20,
    pinnedLimit = 15
  } = {}) {
    const pinnedStorageKey = `${storageKey}-pinned`;
    const cached = new Map();
    const pending = new Map();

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

    function updateRoundLocks(scope, key, field, locks) {
      return transact(() => {
        for (const storage of [storageKey, pinnedStorageKey]) {
          if (!(read(storage)[scope] || []).some((item) => entryKey(item) === key)) continue;
          change(storage, (data) => {
            if (data[scope]) data[scope] = data[scope].map((item) => (
              entryKey(item) === key ? { ...item, meta: { ...item.meta, [field]: locks } } : item
            ));
          });
        }
      });
    }

    function exportScope(scope) {
      return {
        exportedAt: new Date().toISOString(),
        scope,
        recent: entries(scope),
        pinned: pinnedEntries(scope)
      };
    }

    function clearScope(scope) {
      return transact(() => {
        const remove = (data) => { delete data[scope]; };
        change(storageKey, remove);
        change(pinnedStorageKey, remove);
      });
    }

    function watch(listener) {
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
      updateRoundLocks,
      exportScope,
      clearScope,
      watch,
      pinnedLimit,
      get storageUnavailable() { return pending.size > 0; }
    });
  }

  window.DEBATE_HISTORY_SERVICE = Object.freeze({ create: createHistoryService });
})();
