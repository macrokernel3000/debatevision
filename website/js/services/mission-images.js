(() => {
  function create(imageForCard) {
    const cache = new Map();
    function entry(card) {
      const original = imageForCard(card);
      if (!original) return null;
      if (cache.has(original)) return cache.get(original);
      const preview = original.replace(/(\/icons\/missions\/)([^/?#]+\.webp)([?#].*)?$/, "$1book/$2$3");
      const image = new Image();
      image.alt = "";
      image.draggable = false;
      image.decoding = "async";
      image.fetchPriority = "low";
      const record = { image, loaded: false };
      record.ready = new Promise(resolve => {
        const timer = setTimeout(() => resolve(false), 8000);
        const finish = loaded => { record.loaded = loaded; clearTimeout(timer); resolve(loaded); };
        image.onload = async () => {
          try { if (image.decode) await image.decode(); finish(true); } catch { finish(false); }
        };
        image.onerror = () => {
          if (image.src !== new URL(original, document.baseURI).href) image.src = original;
          else finish(false);
        };
        image.src = preview;
      });
      cache.set(original, record);
      return record;
    }
    function image(card) {
      const cached = entry(card);
      if (!cached) return null;
      const copy = cached.image.cloneNode();
      copy.decoding = "sync";
      copy.fetchPriority = "auto";
      const original = imageForCard(card);
      copy.addEventListener("error", () => {
        if (copy.src !== new URL(original, document.baseURI).href) copy.src = original;
        else copy.remove();
      });
      return copy;
    }
    const prepare = cards => Promise.all(cards.filter(Boolean).map(card => {
      const cached = entry(card);
      if (cached) cached.image.fetchPriority = "auto";
      return cached ? cached.loaded || cached.ready : true;
    })).then(results => results.every(Boolean));
    const warm = cards => cards.filter(Boolean).forEach(entry);
    return Object.freeze({ image, prepare, warm });
  }
  window.DebateVisionMissionImages = Object.freeze({ create });
})();
