(() => {
  async function remember(history, scope, record, { completion, onSaved }) {
    // Keep the cards and their outcome in the same write, even if the browser lock is busy.
    const entry = completion ? { ...record, meta: { ...record.meta, sessionResult: completion.result } } : record;
    let saved;
    try { saved = await history.remember(scope, entry); }
    catch (error) {
      if (!completion) throw error;
      completion.confirm(null, false);
      return;
    }
    const key = history.entryKey(saved);
    completion?.confirm(key, !history.storageUnavailable);
    onSaved(key);
    return saved;
  }
  window.DEBATE_ROUND_WRITER = Object.freeze({ remember });
})();
