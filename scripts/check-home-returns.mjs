import {mkdir,writeFile} from "node:fs/promises";

export async function checkHomeReturns({ cdp, evaluate, waitFor, origin }) {
  const problems = [];
  const modes = ["item-survival", "reality-summon", "sales-command", "metaphor-compass", "importance-duel", "where-am-i", "debate-board", "card-dictionary"];
  for (const width of [390, 1280]) {
    await cdp.call("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: width <= 560 });
    await cdp.call("Page.navigate", { url: `${origin}/website/` });
    await waitFor(() => evaluate('document.readyState === "complete" && Boolean(window.DebateVisionMobileApi)'));
    if (width > 560) {
      await evaluate('document.querySelector(".brand-activity-menu summary").click()');
      await cdp.call("Input.dispatchKeyEvent", {type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
      await cdp.call("Input.dispatchKeyEvent", {type:"keyUp",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
      if (!await evaluate('!document.querySelector(".brand-activity-menu").open && document.activeElement.matches(".brand-activity-menu summary")')) problems.push("desktop menu Escape did not close and restore focus");
      await evaluate('document.querySelector(".brand-activity-menu summary").click()');
      for (const type of ["mousePressed", "mouseReleased"]) await cdp.call("Input.dispatchMouseEvent", {type,x:1,y:1,button:"left",clickCount:1});
      if (await evaluate('document.querySelector(".brand-activity-menu").open')) problems.push("desktop menu outside click did not close");
    }
    if (width <= 560) {
      const point = await evaluate(`(() => {
        const button = document.querySelector('[data-mobile-nav="menu"]');
        const rect = button.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2,
          hit: document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)?.closest('[data-mobile-nav="menu"]') === button };
      })()`);
      if (!point.hit) problems.push("fresh mobile home menu is obscured");
      await cdp.call("Input.dispatchMouseEvent", { type: "mousePressed", x: point.x, y: point.y, button: "left", clickCount: 1 });
      await cdp.call("Input.dispatchMouseEvent", { type: "mouseReleased", x: point.x, y: point.y, button: "left", clickCount: 1 });
      if (!await evaluate(`document.querySelector('[data-mobile-nav="menu"]').getAttribute('aria-expanded') === 'true'
        && [...document.querySelectorAll('#activityMenu [data-menu-mode]')].filter(node => node.checkVisibility()).length === 8`)) problems.push("fresh mobile home menu did not expose eight activities");
    }
    for (const mode of modes) {
      await cdp.call("Page.navigate", { url: `${origin}/website/play/${mode}/` });
      await waitFor(() => evaluate('document.readyState === "complete" && Boolean(window.DebateVisionMobileApi)'));
      const back = await evaluate(`(() => {
        const link=document.querySelector(".brand-lockup");
        link.scrollIntoView({block:"center",behavior:"instant"});
        const box=link.getBoundingClientRect(),style=getComputedStyle(link);
        const x=box.left+box.width/2,y=box.top+box.height/2;
        return {x,y,hit:link.contains(document.elementFromPoint(x,y)),
          removed:!document.querySelector(".play-room-back,#tabletopBack"),
          old:!!document.querySelector(".play-room-legacy,.play-room-intro,.play-room-kicker"),
          concise:window.DEBATE_MODES.every(mode=>mode.description.length<=28)};
      })()`);
      if(!back.hit || !back.removed || back.old || !back.concise) problems.push(`${width} ${mode}: header navigation check failed ${JSON.stringify(back)}`);
      if(mode === "metaphor-compass") {
        await mkdir("local/qa/entry-navigation",{recursive:true});
        const shot=await cdp.call("Page.captureScreenshot",{format:"png"});
        await writeFile(`local/qa/entry-navigation/${width}.png`,Buffer.from(shot.data,"base64"));
      }
      await cdp.call("Input.dispatchMouseEvent",{type:"mousePressed",x:back.x,y:back.y,button:"left",clickCount:1});
      await cdp.call("Input.dispatchMouseEvent",{type:"mouseReleased",x:back.x,y:back.y,button:"left",clickCount:1});
      await waitFor(() => evaluate(`location.pathname === '/website/' && location.search === '' && document.readyState === 'complete' && Boolean(window.DebateVisionMobileApi)`));
      const healthy = await evaluate(`(() => {
        const cards = [...document.querySelectorAll(${JSON.stringify(width <= 560 ? "[data-mobile-home-mode]" : "#modeGrid [data-mode]")})];
        const board = document.querySelector('#debateBoardPanel');
        return cards.length === 8 && cards.every(card => card.checkVisibility())
          && !board.checkVisibility() && !document.querySelector('.startup-recovery')
          && ${width <= 560 ? "document.body.classList.contains('has-mobile-home')" : "document.body.dataset.desktopView === 'choose'"};
      })()`);
      if (!healthy) problems.push(`${width} ${mode}: activity menu did not return to eight visible activities without the old board`);
    }
  }
  for (const query of ["", "?pick=debate-board"]) {
    await cdp.call("Emulation.setDeviceMetricsOverride", {width:1280,height:844,deviceScaleFactor:1,mobile:false});
    await cdp.call("Page.navigate", {url:origin + "/website/" + query});
    await waitFor(() => evaluate('document.readyState === "complete" && Boolean(window.DebateVisionMobileApi)'));
    const timeOrigin = await evaluate("performance.timeOrigin");
    for (const width of [390, 768, 390, 1280, 560, 561]) {
      await cdp.call("Emulation.setDeviceMetricsOverride", {width,height:844,deviceScaleFactor:1,mobile:width <= 560});
      const selector = width <= 560 ? "[data-mobile-home-mode]" : "#modeGrid [data-mode]";
      await waitFor(() => evaluate(`([...document.querySelectorAll(${JSON.stringify(selector)})].filter(node => node.checkVisibility()).length === 8)`));
      if (await evaluate("performance.timeOrigin") !== timeOrigin) problems.push(`${query} ${width}: viewport change reloaded the page`);
      if (await evaluate('document.documentElement.scrollWidth > innerWidth')) problems.push(`${query} ${width}: home viewport overflow`);
    }
  }
  return problems;
}
