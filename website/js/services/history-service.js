(() => {
  function createHistoryService({
    storageKey = "debatevision-draw-history",
    limit = 20,
    pinnedLimit = 15
  } = {}) {
    const writeFailures = new Set();
    const data = read();
    const pinnedStorageKey = `${storageKey}-pinned`;
    const pinned = readPinned();

    function read() {
      try {
        const stored = JSON.parse(window.localStorage.getItem(storageKey) || "{}");
        return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
      } catch {
        return {};
      }
    }

    function persist(key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
        writeFailures.delete(key);
      } catch {
        writeFailures.add(key);
      }
    }

    function save() {
      persist(storageKey, data);
    }

    function readPinned() {
      try {
        const stored = JSON.parse(window.localStorage.getItem(pinnedStorageKey) || "{}");
        return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
      } catch {
        return {};
      }
    }

    function savePinned() {
      persist(pinnedStorageKey, pinned);
    }

    function entryKey(entry) {
      if (entry.id) return entry.id;
      return JSON.stringify({
        roundNumber: entry.roundNumber,
        variant: entry.variant || "",
        cards: entry.cards || []
      });
    }

    function entries(scope) {
      return [...(data[scope] || [])].slice(0, limit);
    }

    function remember(scope, entry) {
      const storedEntry = {
        ...entry,
        id: entry.id || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
      };
      data[scope] = [storedEntry, ...(data[scope] || [])].slice(0, limit);
      save();
      return storedEntry;
    }

    function entry(scope, index) {
      return data[scope]?.[Number(index)] || null;
    }

    function nextRound(scope) {
      return Math.max(0, ...entries(scope).map((item) => Number(item.roundNumber) || 0)) + 1;
    }

    function pinnedEntries(scope) {
      return [...(pinned[scope] || [])].slice(0, pinnedLimit);
    }

    function pinnedEntry(scope, index) {
      return pinned[scope]?.[Number(index)] || null;
    }

    function isPinned(scope, entry) {
      const key = entryKey(entry);
      return pinnedEntries(scope).some((item) => entryKey(item) === key);
    }

    function togglePin(scope, index) {
      const selected = entry(scope, index);
      if (!selected) return { changed: false, pinned: false };
      const key = entryKey(selected);
      const current = pinnedEntries(scope);
      const existingIndex = current.findIndex((item) => entryKey(item) === key);
      if (existingIndex >= 0) {
        current.splice(existingIndex, 1);
        pinned[scope] = current;
        savePinned();
        return { changed: true, pinned: false };
      }
      if (current.length >= pinnedLimit) {
        return { changed: false, pinned: false, full: true, limit: pinnedLimit };
      }
      pinned[scope] = [{ ...selected }, ...current];
      savePinned();
      return { changed: true, pinned: true };
    }

    function unpin(scope, index) {
      const current = pinnedEntries(scope);
      if (!current[Number(index)]) return { changed: false };
      current.splice(Number(index), 1);
      pinned[scope] = current;
      savePinned();
      return { changed: true };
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
      delete data[scope];
      delete pinned[scope];
      save();
      savePinned();
    }

    return Object.freeze({
      data,
      entries,
      remember,
      entry,
      nextRound,
      pinnedEntries,
      pinnedEntry,
      isPinned,
      togglePin,
      unpin,
      exportScope,
      clearScope,
      pinnedLimit,
      get storageUnavailable() { return writeFailures.size > 0; }
    });
  }

  window.DEBATE_HISTORY_SERVICE = Object.freeze({ create: createHistoryService });
})();
