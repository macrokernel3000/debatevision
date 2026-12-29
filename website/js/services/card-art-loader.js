(() => {
  // Background atlases share one request; keep the original symbol until decoded.
  const pending = new Map();
  const seen = new WeakSet();
  const stylesheet = document.querySelector('link[rel="stylesheet"][href*="/card-illustrations.css"]');
  if (!stylesheet) return;
  function decoded(url) {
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
    return pending.get(url);
  }
  async function prepare(node) {
    const value = getComputedStyle(node).getPropertyValue("--card-illustration-url").trim();
    const match = value.match(/^url\(["']?(.*?)["']?\)$/);
    if (match && await decoded(new URL(match[1], stylesheet.href).href)) {
      node.classList.add("is-art-ready");
      return;
    }
    // Item icons use the document base, not the atlas stylesheet's directory.
    const fallback = node.dataset.artFallback;
    if (fallback?.startsWith("../assets/icons/items/") && node.isConnected) {
      const url = new URL(fallback, document.baseURI).href;
      const directory = new URL("../assets/icons/items/", document.baseURI).href;
      if (url.startsWith(directory) && await decoded(url)) {
        node.style.setProperty("--card-illustration-url", `url("${url}")`);
        node.style.setProperty("--card-illustration-position", "center");
        node.style.setProperty("--card-atlas-size", "contain");
        node.classList.add("is-art-ready", "is-art-fallback");
        return;
      }
    }
    if (match) node.classList.add("is-art-missing");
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
