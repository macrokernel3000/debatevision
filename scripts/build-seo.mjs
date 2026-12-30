import fs from "node:fs";
import { activityScenes, sceneMarkup } from "./activity-room-art.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const configPath = path.join(root, "data/content/SEO設定.csv");
const modesPath = path.join(root, "data/generated/modes.js");
const websiteIndexPath = path.join(root, "website/index.html");
const rootIndexPath = path.join(root, "index.html");
const sitemapPath = path.join(root, "sitemap.xml");
const websiteSitemapPath = path.join(root, "website/sitemap.xml");
const activitiesDir = path.join(root, "website/activities");
const playDir = path.join(root, "website/play");
const roomIntros = JSON.parse(fs.readFileSync(path.join(root, "data/content/activity-room-intros.json"), "utf8"));
const checkOnly = process.argv.includes("--check");
const activityStyles = {
  "item-survival": "expedition-room",
  "sales-command": "sales-showroom",
  "metaphor-compass": "metaphor-workshop",
  "importance-duel": "duel-arena",
  "where-am-i": "inference-room",
  "debate-board": "debate-forum",
  "card-dictionary": "dictionary-studio"
};
const discussionTables = {
  "item-survival": "expedition-table",
  "metaphor-compass": "metaphor-table",
  "importance-duel": "duel-table"
};
const siteRoot = "https://debatevision.kerneldebate.com";
const homeUrl = `${siteRoot}/`;
const appUrl = `${siteRoot}/website/`;

const headers = {
  "頁面ID": "id", "網址代號": "slug", "允許索引": "index",
  "最後更新": "lastModified",
  "搜尋標題": "title", "搜尋摘要": "description", "頁面主標題": "h1",
  "主要關鍵詞": "primaryKeyword", "次要關鍵詞": "secondaryKeywords",
  "分享圖片": "image", "頁面介紹": "intro"
};

function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index], next = text[index + 1];
    if (char === '"' && quoted && next === '"') { cell += '"'; index += 1; continue; }
    if (char === '"') { quoted = !quoted; continue; }
    if (char === "," && !quoted) { row.push(cell); cell = ""; continue; }
    if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(cell); if (row.some(Boolean)) rows.push(row); row = []; cell = ""; continue;
    }
    cell += char;
  }
  if (cell || row.length) { row.push(cell); if (row.some(Boolean)) rows.push(row); }
  const keys = (rows.shift() || []).map((header) => headers[header.trim()] || header.trim());
  return rows.map((values) => Object.fromEntries(keys.map((key, index) => [key, (values[index] || "").trim()])));
}

function readModes() {
  const source = fs.readFileSync(modesPath, "utf8").trim();
  const json = source.replace(/^window\.DEBATE_MODES\s*=\s*/, "").replace(/;$/, "");
  return JSON.parse(json);
}

function escapeHtml(value) {
  return String(value || "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function plainImage(reference) {
  return String(reference || "").replace(/[?#].*$/, "");
}

function absoluteImage(reference) {
  const clean = plainImage(reference);
  if (/^https?:\/\//.test(clean)) return clean;
  if (clean.startsWith("../assets/")) return `${siteRoot}/${clean.slice(3)}`;
  if (clean.startsWith("assets/")) return `${siteRoot}/${clean}`;
  return `${siteRoot}/assets/ui/logo/debatevision-logo-source.png`;
}

function activityImage(reference) {
  const clean = plainImage(reference);
  if (clean.startsWith("../assets/")) return `../../../${clean.slice(3)}`;
  if (clean.startsWith("assets/")) return `../../../${clean}`;
  return clean;
}

function replaceRequired(source, pattern, replacement, label) {
  if (!pattern.test(source)) throw new Error(`找不到 ${label}，無法更新 SEO`);
  return source.replace(pattern, replacement);
}

function updateHomepage(source, seo) {
  let html = replaceRequired(source, /<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(seo.title)}</title>`, "title");
  html = replaceRequired(html, /<meta\s+name="description"[\s\S]*?\/>/, `<meta name="description" content="${escapeHtml(seo.description)}" />`, "description");
  html = replaceRequired(html, /<link\s+rel="canonical"[^>]*\/>/, `<link rel="canonical" href="${homeUrl}" />`, "canonical");
  html = replaceRequired(html, /<meta\s+property="og:url"[^>]*\/>/, `<meta property="og:url" content="${homeUrl}" />`, "og:url");
  html = replaceRequired(html, /<meta\s+property="og:title"[^>]*\/>/, `<meta property="og:title" content="${escapeHtml(seo.title)}" />`, "og:title");
  html = replaceRequired(html, /<meta\s+property="og:description"[\s\S]*?\/>/, `<meta property="og:description" content="${escapeHtml(seo.description)}" />`, "og:description");
  html = replaceRequired(html, /<meta\s+property="og:image"[^>]*\/>/, `<meta property="og:image" content="${escapeHtml(absoluteImage(seo.image))}" />`, "og:image");
  const structured = {
    "@context": "https://schema.org", "@type": "WebSite",
    "@id": homeUrl, name: "辯論世界", alternateName: ["DebateVision", "辯論世界 DebateVision"],
    url: homeUrl, description: seo.description, inLanguage: "zh-Hant",
    mainEntity: { "@type": "WebApplication", "@id": `${homeUrl}#app`, name: "辯論世界 DebateVision",
      url: homeUrl, applicationCategory: "EducationalApplication", operatingSystem: "Any" }
  };
  html = replaceRequired(html, /<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">\n${JSON.stringify(structured, null, 8)}\n    </script>`, "結構化資料");
  return html;
}

function modePage(mode, seo, allPages) {
  const canonical = `${appUrl}activities/${seo.slug}/`;
  const image = seo.image || mode.image;
  const tags = [seo.primaryKeyword, ...seo.secondaryKeywords.split("|")].filter(Boolean);
  const flow = (mode.flow || []).map((item) => `<li>${escapeHtml(item)}</li>`).join("\n");
  const prompts = (mode.prompts || []).map(([title, content]) => `<li><strong>${escapeHtml(title)}</strong>：${escapeHtml(content)}</li>`).join("\n");
  const more = allPages.filter((page) => page.id !== mode.id).map((page) => `<a href="../${escapeHtml(page.slug)}/">${escapeHtml(page.h1)}</a>`).join("\n");
  const structured = {
    "@context": "https://schema.org", "@type": "LearningResource",
    name: seo.h1, description: seo.description, url: canonical, image: absoluteImage(image),
    inLanguage: "zh-Hant", educationalUse: "課堂活動", isAccessibleForFree: true,
    isPartOf: { "@type": "WebSite", name: "辯論世界 DebateVision", url: homeUrl }
  };
  return `<!doctype html>
<html lang="zh-Hant">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(seo.title)}</title>
    <meta name="description" content="${escapeHtml(seo.description)}" />
    <meta name="robots" content="${seo.index === "是" ? "index, follow" : "noindex, nofollow"}" />
    <link rel="canonical" href="${canonical}" />
    <meta property="og:locale" content="zh_TW" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${escapeHtml(seo.title)}" />
    <meta property="og:description" content="${escapeHtml(seo.description)}" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:image" content="${escapeHtml(absoluteImage(image))}" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="icon" type="image/png" href="../../../assets/ui/logo/debatevision-icon.png" />
    <script type="application/ld+json">${JSON.stringify(structured)}</script>
    <link rel="stylesheet" href="../../styles/seo-landing.css" />
  </head>
  <body>
    <nav class="seo-shell seo-nav" aria-label="主要導覽">
      <a class="seo-brand" href="../../">辯論世界 DebateVision</a>
      <div class="seo-nav-links"><a href="../../">所有活動</a><a href="../../play/${mode.id}/">開啟工具</a></div>
    </nav>
    <main class="seo-shell">
      <header class="seo-hero" style="--hero-image:url('${escapeHtml(activityImage(image))}')">
        <div><p class="seo-kicker">${escapeHtml(seo.primaryKeyword)} · ${escapeHtml(mode.track)}</p><h1>${escapeHtml(seo.h1)}</h1><p class="seo-lead">${escapeHtml(seo.intro)}</p>
          <div class="seo-actions"><a class="seo-button" href="../../play/${mode.id}/">開始「${escapeHtml(mode.title)}」</a><a class="seo-button secondary" href="#玩法">查看玩法</a></div>
        </div>
      </header>
      <div class="seo-content" id="玩法">
        <article class="seo-card"><h2>這個活動怎麼進行？</h2><p>${escapeHtml(mode.description)}</p><ol class="seo-list">${flow}</ol></article>
        <aside class="seo-card"><h2>適合練習</h2>${prompts ? `<ul class="seo-list">${prompts}</ul>` : `<p>輸入課堂內容後即可投影使用，並可搭配內建計時器進行活動。</p>`}<div class="seo-tags">${tags.map((tag) => `<span class="seo-tag">${escapeHtml(tag)}</span>`).join("")}</div></aside>
      </div>
      <section class="seo-more"><h2>更多思辨活動</h2><div class="seo-more-grid">${more}</div></section>
    </main>
    <footer class="seo-footer"><div class="seo-shell">辯論世界 DebateVision｜給所有人使用的思辨活動工具</div></footer>
  </body>
</html>\n`;
}

function summonRoom() {
  return `<div class="summon-room" id="summon-room" hidden>
    <section class="summon-missions" data-summon-view="mission" aria-label="現實任務書" tabindex="-1">
      <div class="summon-altar">
        <div class="summon-altar-art" aria-hidden="true"><span></span></div>
        <fieldset class="summon-settings">
          <legend class="sr-only">召喚設定</legend>
          <div class="summon-types" role="group" aria-label="召喚類型，可複選">
            <button type="button" data-summon-type="異族" aria-pressed="true"><span aria-hidden="true">◈</span> 異族</button>
            <button type="button" data-summon-type="超能" aria-pressed="true"><span aria-hidden="true">✦</span> 超能</button>
            <button type="button" data-summon-type="特職" aria-pressed="true"><span aria-hidden="true">♜</span> 特職</button>
          </div>
          <label class="summon-count">張數 <select aria-label="召喚數量">${[1, 2, 3, 4, 5, 6].map((count) => `<option value="${count}">${count} 張</option>`).join("")}</select></label>
        </fieldset>
      </div>
      <div class="summon-deck-controls">
        <div class="summon-pagination">
          <button type="button" data-summon-step="-1" aria-label="向左翻到前一頁">←</button>
          <span class="summon-position" aria-live="polite"></span>
          <button type="button" data-summon-step="1" aria-label="向右翻到下一頁">→</button>
        </div>
        <button class="summon-primary" type="button" data-summon-random aria-label="隨機任務並召喚">⤨ 隨機任務</button>
      </div>
      <div class="summon-deck-frame">
        <div class="summon-mission-book" tabindex="0" role="region" aria-label="現實任務書，可左右滑動或使用方向鍵"></div>
      </div>
      <div class="summon-pool">
        <p class="summon-status" role="status"></p>
        <button type="button" data-summon-reset>補回召喚牌</button>
      </div>
      <details class="summon-challenges" hidden><summary>查看進階條件</summary><ol></ol></details>
    </section>
  </div>`;
}

function summonTable(steps) {
  return `<div class="summon-brief" hidden>
          <p class="summon-brief-text"></p>
          <details class="summon-challenges" hidden><summary>查看進階條件</summary><ol></ol></details>
        </div>
        <section class="summon-turn" aria-label="發言流程" hidden>
          <ol class="summon-turn-steps" aria-label="發言進度">${steps.map(({ label }) => `<li>${escapeHtml(label)}</li>`).join("")}</ol>
          ${steps.map(({ title, prompt, action }) => `<div class="summon-turn-step" data-next="${escapeHtml(action)}" hidden>
            <h3 tabindex="-1">${escapeHtml(title)}</h3>
            <p>${escapeHtml(prompt)}</p>
          </div>`).join("")}
          <div class="summon-turn-actions">
            <button type="button" class="summon-back" data-summon-turn-back>回上一步</button>
            <button type="button" class="summon-back summon-primary" data-summon-turn-next></button>
          </div>
        </section>`;
}

function salesDesk(variants) {
  return `<section class="sales-desk" aria-label="本輪推銷" hidden>
            <div class="sales-brief">
              <p class="sales-variant-name"></p>
              <p class="sales-brief-label"></p>
              <h3 class="sales-challenge-name"></h3>
              <p class="sales-challenge-copy"></p>
              <label class="sales-product-picker">主推商品 <select></select></label>
              <p class="sales-product-copy"></p>
            </div>
            <div class="sales-dialogue">
              <ol class="sales-phase-list" aria-label="推銷進度">
                <li>介紹商品</li><li>顧客追問</li><li>回應顧慮</li>
              </ol>
              <p class="sales-speaker"></p>
              <h3 class="sales-phase-title" tabindex="-1"></h3>
              <div class="sales-product-shortcut">
                <p><strong class="sales-current-product"></strong></p>
                <button type="button" class="sales-view-products" aria-controls="cardGrid">查看商品卡</button>
              </div>
              <p class="sales-phase-copy"></p>
              <div class="sales-dialogue-actions">
                <button type="button" data-sales-back>回上一步</button>
                <button type="button" data-sales-next></button>
              </div>
            </div>
            ${Object.entries(variants).map(([id, guide]) => `<template data-sales-guide="${id}" ${Object.entries(guide).map(([key, value]) => `data-${key}="${escapeHtml(value)}"`).join(" ")}></template>`).join("")}
          </section>`;
}

function playPage(template, mode, seo) {
  const id = escapeHtml(mode.id);
  const title = escapeHtml(mode.title);
  const scene = { "metaphor-compass": "compass", "sales-command": "sales" }[id];
  const sceneAsset = `../assets/backgrounds/banners/${id}-table`;
  const { question, start, stretch, listen, participants, duration, finish } = roomIntros[mode.id];
  const canonical = `${appUrl}activities/${seo.slug}/`;
  const target = { secretPlace: "tabletopPlay", debateBoard: "debateBoardPanel", cardDictionary: "tabletopDictionary" }[mode.cardMode] || "tabletopSetup";
  const steps = mode.flow.map((step) => `<li>${escapeHtml(step)}</li>`).join("");
  const room = `<section class="play-room${scene ? " play-room-cinematic" : ""}" id="play-room" aria-labelledby="play-room-title">
        <div class="play-room-copy">
          <h1 id="play-room-title">${title}</h1>
          ${id === "debate-board" ? `<div class="play-room-actions"><a class="play-room-start" href="./play/${id}/#${target}">開始操作 <span aria-hidden="true">↓</span></a></div>` : ""}
        </div>
        <div class="play-room-art">
          <picture>
            <source media="(max-width: 560px)" srcset="${scene ? `${sceneAsset}-mobile.webp` : `../assets/backgrounds/modes/mobile/${id}-banner.webp`}" />
            <img src="${scene ? `${sceneAsset}.webp` : escapeHtml(mode.image)}" alt="" width="${scene ? 1440 : 1600}" height="${scene ? 960 : 900}" fetchpriority="high" />
          </picture>
        </div>
      </section>
      <div class="play-room-guide"><details>
        <summary>玩法</summary>
        <dl class="play-room-practice play-room-session">
          <div><dt>人數與分工</dt><dd>${escapeHtml(participants)}</dd></div>
          <div><dt>建議時間</dt><dd>${escapeHtml(duration)}</dd></div>
          <div><dt>這輪怎樣完成</dt><dd>${escapeHtml(finish)}</dd></div>
        </dl>
        <p class="play-room-question"><strong>開場提問</strong><span>${escapeHtml(question)}</span></p>
        <dl class="play-room-practice">
          <div><dt>先玩一輪</dt><dd>${escapeHtml(start)}</dd></div>
          <div><dt>再加一個挑戰</dt><dd>${escapeHtml(stretch)}</dd></div>
          <div><dt>聽聽理由</dt><dd>${escapeHtml(listen)}</dd></div>
        </dl>
        <details class="play-room-steps"><summary>完整操作順序</summary><ol>${steps}</ol></details>
      </details></div>`;
  let html = updateHomepage(template, { ...seo, image: mode.image });
  html = html.replace(/(<meta charset="utf-8" \/>)/, '$1\n    <base href="../../" />');
  html = html.replace('content="index, follow"', 'content="noindex, follow"');
  html = html.replace(`rel="canonical" href="${homeUrl}"`, `rel="canonical" href="${canonical}"`);
  html = html.replace(`property="og:url" content="${homeUrl}"`, `property="og:url" content="${appUrl}play/${id}/"`);
  html = html.replace(/\s*<meta property="og:image:alt"[^>]*\/>/, "");
  html = html.replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/, "");
  html = html.replace("</head>", '  <link rel="stylesheet" href="./styles/components/play-room.css?v=entry-polish-20261208" />\n  </head>');
  html = html.replace('<h1 id="app-title">辯論世界</h1>', `<p id="app-title" class="play-room-brand-name"><span data-ui-surface="desktop">辯論世界</span><span data-ui-surface="mobile" role="heading" aria-level="1">${title}</span></p>`);
  html = replaceRequired(html, /<body>/, `<body data-play-mode="${id}" data-room-template="${id}">`, "活動頁 body");
  html = replaceRequired(html, /<\/header>/, `</header>\n\n      ${room}`, "活動頁品牌標頭");
  if (mode.id === "reality-summon") {
    html = html.replace("</head>", '  <link rel="stylesheet" href="./styles/modes/summon-room.css?v=mission-warm-20261208" />\n  </head>');
    html = html.replace("</head>", '  <link rel="stylesheet" href="./styles/components/summon-resume.css?v=20261202" />\n  </head>');
    html = html.replace('<div class="play-room-guide">', `<nav class="summon-journey" aria-label="現實召喚進度" hidden>
        <button type="button" data-summon-page-link="mission">任務書</button>
        <button type="button" data-summon-page-link="result">召喚結果</button>
      </nav>\n      <div class="play-room-guide">`);
    html = replaceRequired(html, /(<section class="control-band" id="tabletopSetup"[^>]*>)/, `$1\n        ${summonRoom()}`, "召喚室控制區");
    html = replaceRequired(html, /(<section class="play-area" id="tabletopPlay"[^>]*>)/, `$1\n        ${summonTable(roomIntros[id].table)}`, "召喚桌面");
    html = replaceRequired(html, /(<section class="history-panel"[^>]*>)/, '$1\n        <p class="summon-empty-result" hidden>完成召喚後，結果會出現在紀錄上方。</p>', "召喚紀錄");
    html = html.replace("</body>", '  <script src="./js/services/mission-images.js?v=20261208"></script>\n    <script src="./js/standalone/summon-table.js?v=20261202"></script>\n    <script src="./js/standalone/summon-resume.js?v=summon-resume-guard-20261202"></script>\n    <script src="./js/standalone/summon-room.js?v=mission-warm-20261208"></script>\n  </body>');
  }
  if (mode.id === "sales-command") {
    html = html.replace("</head>", '  <link rel="stylesheet" href="./styles/modes/sales-room.css?v=shop-20261209" />\n  </head>');
    html = html.replace('<div class="play-room-guide">', `<nav class="sales-navigation" aria-label="銷售密令操作" hidden>
        <button type="button" data-sales-screen-link="setup">開局設定</button>
        <button type="button" data-sales-screen-link="round">結果與紀錄</button>
      </nav>\n      <div class="play-room-guide">`);
    html = replaceRequired(html, /(<div class="mobile-result-actions" id="mobileResultActions")/, `${salesDesk(roomIntros[id].desk)}\n          $1`, "銷售推銷桌");
    html = html.replace("</body>", '  <link rel="stylesheet" href="./styles/modes/sales-shop.css?v=history-tabs-20261209" />\n  <link rel="stylesheet" href="./styles/modes/sales-variants.css?v=variants-20261209" />\n  <script src="./js/standalone/sales-shop.js?v=variants-20261209"></script>\n  <script src="./js/standalone/sales-room.js?v=shop-20261209"></script>\n  </body>');
  }
  const roundLabels = { "item-survival": "探險桌", "metaphor-compass": "推敲命題", "importance-duel": "紅藍對決" };
  if (roundLabels[id]) {
    html = replaceRequired(html, /(<div class="mobile-result-actions" id="mobileResultActions") data-ui-surface="mobile"/, '$1 data-ui-surface="shared"', "跨裝置結果操作");
    html = html.replace("</head>", `  <link rel="stylesheet" href="./styles/modes/discussion-room.css?v=${scene ? "round-history" : "activity-tables"}" />\n  </head>`);
    html = replaceRequired(html, /(<div class="play-room-guide">)/, `<nav class="discussion-navigation" aria-label="${title}操作" hidden>
        <button type="button" data-discussion-link="setup">開局設定</button>
        <button type="button" data-discussion-link="round"${scene ? "" : " disabled"}>${scene ? "結果與紀錄" : roundLabels[id]}</button>${scene ? "" : '\n        <button type="button" data-discussion-link="history">活動紀錄</button>'}
      </nav>\n      $1`, "討論桌導覽");
    html = replaceRequired(html, /(<div class="mobile-result-actions" id="mobileResultActions")/, `<section class="discussion-desk" aria-label="${roundLabels[id]}" hidden></section>\n          $1`, "討論桌");
    const tableVersion = { "item-survival": "direct-start-20261218", "metaphor-compass": "compass-world-20261208", "importance-duel": "visual-finish-20261209" }[id] || "pool-actions-20261209";
    html = html.replace("</body>", `  <script src="./js/standalone/${discussionTables[id]}.js?v=${tableVersion}"></script>\n    <script src="./js/standalone/discussion-room.js?v=discussion-resume-20261202"></script>\n  </body>`);
  }
  if (scene) {
    html = html.replace("</head>", '  <link rel="stylesheet" href="./styles/modes/activity-scenes.css?v=round-usability" />\n  </head>');
    html = replaceRequired(html, /<section class="history-panel" aria-label="抽卡記憶">/, `<section class="history-panel room-inline-history" id="activity-history" aria-label="活動紀錄">
        <p class="room-empty-round" hidden>完成抽牌後，結果會出現在紀錄上方。</p>`, "結果下方紀錄");
    html = replaceRequired(html, /data-mobile-nav="history" aria-label="抽卡紀錄" aria-pressed="false"/, 'data-mobile-nav="history" aria-label="跳到活動紀錄" aria-controls="activity-history"', "手機紀錄捷徑");
    const drawEffect = `<div class="room-draw-effect" aria-hidden="true"><div class="room-draw-emblem room-draw-${scene}"><span></span></div></div>`;
    html = replaceRequired(html, /(<div class="mobile-survival-dashboard" id="mobileSurvivalDashboard")/, `${drawEffect}\n        $1`, "抽牌動畫");
  }
  if (activityStyles[id]) {
    const styleVersion = { "item-survival": "direct-start-20261218", "sales-command": "shop-orders-v2-20261208", "debate-board": "classroom-save-20261202", "metaphor-compass": "compass-world-20261208", "card-dictionary": "dictionary-draw-20261202" }[id] || "pool-actions-20261209";
    html = html.replace("</head>", `  <link rel="stylesheet" data-activity-template="${id}" href="./styles/modes/${activityStyles[id]}.css?v=${styleVersion}" />\n  </head>`);
  }
  if (activityScenes[id]) {
    const panel = { "where-am-i": "tabletopPlay", "debate-board": "debateBoardPanel", "card-dictionary": "tabletopDictionary" }[id] || "tabletopSetup";
    const scenePosition = id === "debate-board" ? `${sceneMarkup(id)}\n        $1` : `$1\n        ${sceneMarkup(id)}`;
    html = replaceRequired(html, new RegExp(`(<section[^>]*id="${panel}"[^>]*>)`), scenePosition, "插畫操作場景");
    html = html.replace("</head>", '  <link rel="stylesheet" href="./styles/components/illustrated-play.css?v=quality-20261202" />\n  </head>');
    const journey = { "where-am-i": "inference-journey", "debate-board": "forum-journey", "card-dictionary": "dictionary-journey" }[id] || "illustrated-entry";
    const journeyVersion = { "item-survival": "direct-start-20261218", "sales-command": "pool-actions-20261209", "debate-board": "board-clock-resume-20261202", "card-dictionary": "dictionary-selection-20261202", "where-am-i": "inference-resume-20261202" }[id] || "pool-actions-20261209";
    html = html.replace("</body>", `  <script src="./js/standalone/${journey}.js?v=${journeyVersion}"></script>\n  </body>`);
  }
  if (id === "debate-board") {
    html = html.replace("</head>", '  <link rel="stylesheet" href="./styles/components/board-backup.css?v=20261202" />\n  </head>');
    html = html.replace("</body>", '  <script src="./js/services/board-archive.js?v=20261202"></script>\n  <script src="./js/components/board-backup.js?v=20261202"></script>\n  </body>');
  }
  html = html.replace("</head>", '  <link rel="stylesheet" href="./styles/components/activity-flow.css?v=quality-20261202" />\n  </head>');
  if (activityScenes[id]) {
    html = html.replace(`data-room-template="${id}"`, `data-room-template="${id}" data-game-world="${id}"`);
    html = html.replace("</head>", '  <link rel="stylesheet" href="./styles/components/game-shell.css?v=quality-20261202" />\n  </head>');
  }
  if (id === "metaphor-compass") html = html.replace("</head>", '  <link rel="stylesheet" href="./styles/modes/compass-entry.css?v=compass-world-20261208" />\n  </head>');
  // Game screens use their headings and controls; retain full guides inside details.
  html = html.replace(/\s*<p class="eyebrow"[^>]*>[\s\S]*?<\/p>/g, "");
  html = html.replace(/\s*<p class="dictionary-intro"[^>]*>[\s\S]*?<\/p>/, "");
  html = html.replace(/\s*<span class="eyebrow"[^>]*>[\s\S]*?<\/span>/g, "");
  html = html.replace(/(js\/components\/(?:card-dictionary|mobile-variant-controls)\.js)\?v=[^"\s]+/g, "$1?v=astra-final-20261228");
  html = html.replace(/(js\/standalone\/(?:summon-table|metaphor-table|inference-journey|duel-table|debate-board|forum-journey|discussion-room|sales-shop)\.js)\?v=[^"\s]+/g, "$1?v=astra-final-20261228");
  html = html.replace(/(styles\/modes\/(?:inference-room|duel-arena|expedition-room|summon-room|debate-forum|dictionary-studio|discussion-room|sales-shop|sales-variants)\.css)\?v=[^"\s]+/g, "$1?v=astra-final-20261228");
  html = html.replace(/(styles\/modes\/(?:metaphor-workshop|compass-entry)\.css)\?v=[^"\s]+/g, "$1?v=compass-calm-v1");
  html = html.replace(/(js\/mobile-render\.js)\?v=[^"\s]+/g, "$1?v=concise-20261228");
  if (id === "item-survival") html = html.replace(/((?:js\/standalone\/(?:illustrated-entry|expedition-table)\.js|styles\/modes\/expedition-room\.css))\?v=[^"\s]+/g, "$1?v=fantasy-controls-v1");
  if (id === "where-am-i") html = html.replace(/(js\/standalone\/inference-journey\.js|styles\/modes\/inference-room\.css)\?v=[^"\s]+/g, "$1?v=inference-direct-v1");
  if (id === "importance-duel") html = html.replace(/(styles\/modes\/(?:duel-arena|summon-room)\.css)\?v=[^"\s]+/g, "$1?v=duel-corners-v1");
  if (id === "reality-summon") html = html.replace(/(js\/standalone\/summon-(?:table|resume)\.js|styles\/modes\/summon-room\.css)\?v=[^"\s]+/g, "$1?v=summon-roster-v1");
  if (id === "metaphor-compass") html = html.replace(/(js\/standalone\/metaphor-table\.js)\?v=[^"\s]+/g, "$1?v=compass-oral-v1");
  html = html.replace(/(js\/standalone\/discussion-room\.js|styles\/modes\/(?:duel-arena|summon-room)\.css)\?v=[^"\s]+/g, "$1?v=whole-review-v1");
  html = html.replace(/(js\/standalone\/expedition-table\.js|js\/components\/card-dictionary\.js)\?v=[^"\s]+/g, "$1?v=whole-review-v1");
  html = html.replace(/(styles\/modes\/(?:expedition-room|sales-shop|dictionary-studio|debate-forum)\.css|js\/standalone\/forum-journey\.js)\?v=[^"\s]+/g, "$1?v=whole-review-v45");
  if (id === "sales-command") html = html.replace(/(js\/standalone\/sales-(?:shop|room)\.js|styles\/modes\/(?:sales-(?:variants|shop|room|showroom)|activity-scenes)\.css)\?v=[^"\s]+/g, "$1?v=sales-equal-products-v1");
  // Refresh only the resources changed by the card consistency and teaching review.
  html = html.replace(/(js\/components\/(?:cards|history|deck-controls|mobile-variant-controls|card-dictionary)\.js|js\/services\/card-art-loader\.js|data\/generated\/item-art\.js|styles\/components\/card-illustrations\.css|js\/standalone\/(?:expedition-table|summon-table|sales-shop|inference-journey|metaphor-table|duel-table|debate-board|dictionary-journey)\.js|styles\/modes\/(?:expedition-room|sales-variants|dictionary-studio|debate-forum)\.css)\?v=[^"\s]+/g, "$1?v=card-consistency-v1");
  html = html.replace(/(js\/components\/cards\.js|data\/generated\/item-art\.js|styles\/components\/card-illustrations\.css|styles\/modes\/(?:expedition-room|duel-arena)\.css)\?v=[^"\s]+/g, "$1?v=remaining-art-v1");
  html = html.replace(/(js\/(?:app|services\/history-import|services\/history-replay|components\/(?:board-backup|card-dictionary)|standalone\/(?:discussion-room|forum-journey))\.js|styles\/modes\/debate-forum\.css)\?v=[^"\s]+/g, "$1?v=history-replay-v1");
  html = html.replace(/(js\/services\/board-archive\.js)\?v=[^"\s]+/g, "$1?v=board-pins-v2");
  if (id !== "debate-board") html = html.replace(/(js\/(?:components\/(?:history|mobile-dashboard)|standalone\/(?:illustrated-entry|dictionary-journey|sales-shop|sales-room|summon-room|summon-table|duel-table|metaphor-table))\.js|styles\/(?:components\/history|modes\/(?:dictionary-studio|expedition-room|sales-variants|sales-shop|sales-room|summon-room|duel-arena|metaphor-workshop))\.css)\?v=[^"\s]+/g, "$1?v=simple-play-v1");
  return html.replace('href="#adventure-survival"', `href="./play/${id}/#adventure-survival"`).replace(/^[\t ]+$/gm, "");
}

function sitemap(homepage, pages) {
  const urls = [
    { loc: homeUrl, priority: "1.0", lastModified: homepage.lastModified },
    ...pages.filter((page) => page.index === "是").map((page) => ({
      loc: `${appUrl}activities/${page.slug}/`,
      priority: "0.8",
      lastModified: page.lastModified
    }))
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(({ loc, priority, lastModified }) => `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${lastModified}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>${priority}</priority>\n  </url>`).join("\n")}\n</urlset>\n`;
}

function validate(rows, modes) {
  const issues = [];
  const homepage = rows.find((row) => row.id === "home");
  if (!homepage) issues.push("缺少 home 首頁設定");
  for (const row of rows) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.lastModified || "")) issues.push(`${row.id || "未命名頁面"} 的最後更新必須是 YYYY-MM-DD`);
  }
  const pages = rows.filter((row) => row.id !== "home");
  const modeIds = new Set(modes.map((mode) => mode.id));
  for (const mode of modes) if (!pages.some((page) => page.id === mode.id)) issues.push(`缺少 ${mode.title} 的 SEO 設定`);
  for (const page of pages) {
    if (!modeIds.has(page.id)) issues.push(`SEO設定.csv 有不存在的活動：${page.id}`);
    for (const field of ["slug", "title", "description", "h1", "primaryKeyword", "intro"]) if (!page[field]) issues.push(`${page.id} 缺少 ${field}`);
    if (page.primaryKeyword && !`${page.title}${page.h1}${page.intro}`.includes(page.primaryKeyword)) issues.push(`${page.id} 的主要關鍵詞未出現在標題或介紹`);
  }
  for (const field of ["slug", "title"]) {
    const values = pages.map((page) => page[field]);
    if (new Set(values).size !== values.length) issues.push(`${field} 有重複值`);
  }
  return { homepage, pages, issues };
}

function compareOrWrite(filePath, content, stale) {
  const current = fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : "";
  if (current === content) return;
  if (checkOnly) stale.push(path.relative(root, filePath));
  else { fs.mkdirSync(path.dirname(filePath), { recursive: true }); fs.writeFileSync(filePath, content, "utf8"); }
}

const rows = parseCsv(fs.readFileSync(configPath, "utf8"));
const modes = readModes();
const { homepage, pages, issues } = validate(rows, modes);
for (const mode of modes) {
  if (["intro", "question", "start", "stretch", "listen", "participants", "duration", "finish"].some((field) => !roomIntros[mode.id]?.[field]?.trim()) || !mode.image || !mode.flow?.length) {
    issues.push(`${mode.id} 缺少遊戲頁介紹、難度指引、開場提問、主圖或操作步驟`);
  }
}
if (issues.length) { console.error(`SEO 設定檢查失敗：\n- ${issues.join("\n- ")}`); process.exit(1); }
const stale = [];
const pageMap = new Map(pages.map((page) => [page.id, page]));
const template = updateHomepage(fs.readFileSync(websiteIndexPath, "utf8"), homepage);
for (const mode of modes) {
  const page = pageMap.get(mode.id);
  compareOrWrite(path.join(activitiesDir, page.slug, "index.html"), modePage(mode, page, pages), stale);
  compareOrWrite(path.join(playDir, mode.id, "index.html"), playPage(template, mode, page), stale);
}
compareOrWrite(websiteIndexPath, template, stale);
const rootHomepage = replaceRequired(template, /(<meta charset="utf-8" \/>)/, '$1\n    <base href="./website/" />', "根首頁資源路徑");
compareOrWrite(rootIndexPath, rootHomepage, stale);
const sitemapContent = sitemap(homepage, pages);
compareOrWrite(sitemapPath, sitemapContent, stale);
compareOrWrite(websiteSitemapPath, sitemapContent, stale);
if (stale.length) { console.error(`SEO 產物尚未更新：${stale.join("、")}。請執行 node scripts/build-seo.mjs`); process.exit(1); }
console.log(checkOnly ? `SEO、${pages.length} 個活動介紹與專屬遊戲頁一致。` : `已更新 SEO、sitemap、${pages.length} 個活動介紹與專屬遊戲頁。`);
