(() => {
  // Background atlases share one request; keep the original symbol until decoded.
  const pending = new Map();
  const seen = new WeakSet();
  function prepare(node) {
    const match = getComputedStyle(node).backgroundImage.match(/^url\(["']?(.*?)["']?\)$/);
    if (!match) return;
    const url = match[1];
    if (!pending.has(url)) {
      const ready = new Promise(resolve => {
        const image = new Image();
        image.onload = async () => {
          try { await image.decode(); resolve(true); } catch { resolve(false); pending.delete(url); }
        };
        image.onerror = () => { resolve(false); pending.delete(url); };
        image.src = url;
      });
      pending.set(url, ready);
    }
    pending.get(url).then(ready => {
      if (node.isConnected) node.classList.add(ready ? "is-art-ready" : "is-art-missing");
    });
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      observer.unobserve(entry.target);
      prepare(entry.target);
    }
  }, {rootMargin:"240px"});
  function discover() {
    for (const node of document.querySelectorAll(".card-illustration[data-card-art]")) {
      if (seen.has(node)) continue;
      seen.add(node);
      observer.observe(node);
    }
  }
  new MutationObserver(discover).observe(document.body, {childList:true, subtree:true});
  discover();
})();
