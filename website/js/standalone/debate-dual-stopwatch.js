(() => {
  function create(panel) {
    const root = document.createElement("aside");
    root.id = "debate-stopwatch";
    root.className = "debate-dual-stopwatch";
    root.setAttribute("aria-label", "正反方雙碼錶");
    root.innerHTML = `
      <div class="debate-stopwatch-head">
        <button type="button" class="debate-stopwatch-handle" aria-label="移動雙方碼錶，可拖曳或用方向鍵">⠿ 拖移</button>
        <div class="debate-stopwatch-summary" aria-hidden="true">
          <span>正 <b data-stopwatch-summary="pro">00:00.0</b></span>
          <span>反 <b data-stopwatch-summary="con">00:00.0</b></span>
        </div>
        <div class="debate-stopwatch-head-actions">
          <div class="debate-stopwatch-modes" role="group" aria-label="計時模式">
            <button type="button" class="is-active" data-stopwatch-mode="independent">獨立</button>
            <button type="button" data-stopwatch-mode="debate">對辯</button>
          </div>
          <button type="button" class="debate-stopwatch-collapse" data-stopwatch-collapse aria-expanded="true">收合</button>
          <button type="button" class="debate-stopwatch-collapse" data-stopwatch-hide aria-label="隱藏計時器">隱藏</button>
        </div>
      </div>
      <div class="debate-stopwatch-body">
        <section class="debate-stopwatch-side is-pro" data-stopwatch-side="pro">
          <span>正方</span>
          <output data-stopwatch-display="pro">00:00.0</output>
          <div>
            <button type="button" data-stopwatch-toggle="pro">開始</button>
            <button type="button" data-stopwatch-reset="pro">歸零</button>
          </div>
        </section>
        <div class="debate-stopwatch-center-actions">
          <button type="button" class="debate-stopwatch-swap" data-stopwatch-swap disabled aria-label="交換正反方計時">⇄<span>交換</span></button>
          <button type="button" class="debate-stopwatch-bell" data-stopwatch-bell aria-label="播放提示鈴聲">🔔<span>鈴聲</span></button>
        </div>
        <section class="debate-stopwatch-side is-con" data-stopwatch-side="con">
          <span>反方</span>
          <output data-stopwatch-display="con">00:00.0</output>
          <div>
            <button type="button" data-stopwatch-toggle="con">開始</button>
            <button type="button" data-stopwatch-reset="con">歸零</button>
          </div>
        </section>
      </div>
    `;
    panel.querySelector(".debate-board-editor-head").insertAdjacentHTML("afterend", `
      <button type="button" class="debate-stopwatch-launch" data-stopwatch-open aria-controls="${root.id}" aria-expanded="false">顯示雙方計時器</button>
    `);
    panel.append(root);
    const launchers = document.querySelectorAll("[data-stopwatch-open]");
    const handle = root.querySelector(".debate-stopwatch-handle");
    let opener;
    let position;
    let drag;

    const state = {
      mode: "independent",
      active: false,
      collapsed: false,
      lastSide: "con",
      pro: { elapsed: 0, running: false, startedAt: 0 },
      con: { elapsed: 0, running: false, startedAt: 0 }
    };
    let frame = 0;
    let bellPlayback = null;
    let bellHoldTimer = 0;

    function place(x, y) {
      const { width, height } = root.getBoundingClientRect();
      const viewport = window.visualViewport;
      const left = (viewport?.offsetLeft || 0) + 8;
      const top = (viewport?.offsetTop || 0) + 8;
      position = {
        x: Math.max(left, Math.min(x, left + (viewport?.width || innerWidth) - width - 16)),
        y: Math.max(top, Math.min(y, top + (viewport?.height || innerHeight) - height - 16))
      };
      root.style.left = `${position.x}px`;
      root.style.top = `${position.y}px`;
      root.classList.add("is-positioned");
    }

    function keepOnScreen() {
      if (position && !root.hidden) place(position.x, position.y);
    }

    function setVisible(visible) {
      root.hidden = !visible;
      launchers.forEach((button) => button.setAttribute("aria-expanded", String(visible)));
      if (visible) {
        render();
        if (state.pro.running || state.con.running) schedule();
        keepOnScreen();
        handle.focus({ preventScroll: true });
      }
    }

    launchers.forEach((button) => button.addEventListener("click", () => {
      if (!state.active) return;
      opener = button;
      setVisible(root.hidden);
    }));
    handle.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || drag) return;
      const rect = root.getBoundingClientRect();
      drag = { id: event.pointerId, x: event.clientX - rect.left, y: event.clientY - rect.top };
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointermove", (event) => {
      if (drag?.id === event.pointerId) place(event.clientX - drag.x, event.clientY - drag.y);
    });
    handle.addEventListener("lostpointercapture", () => { drag = null; });
    handle.addEventListener("keydown", (event) => {
      const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!direction) return;
      event.preventDefault();
      const rect = root.getBoundingClientRect();
      place(rect.left + direction[0] * 24, rect.top + direction[1] * 24);
    });
    window.addEventListener("resize", keepOnScreen);
    window.visualViewport?.addEventListener("resize", keepOnScreen);

    function elapsed(side, now = performance.now()) {
      const timer = state[side];
      return timer.elapsed + (timer.running ? now - timer.startedAt : 0);
    }

    function format(milliseconds) {
      const totalTenths = Math.floor(milliseconds / 100);
      const tenths = totalTenths % 10;
      const totalSeconds = Math.floor(totalTenths / 10);
      const seconds = totalSeconds % 60;
      const totalMinutes = Math.floor(totalSeconds / 60);
      const minutes = totalMinutes % 60;
      const hours = Math.floor(totalMinutes / 60);
      const clock = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${tenths}`;
      return hours ? `${String(hours).padStart(2, "0")}:${clock}` : clock;
    }

    function pause(side, now = performance.now()) {
      const timer = state[side];
      if (!timer.running) return;
      timer.elapsed += now - timer.startedAt;
      timer.running = false;
    }

    function start(side, now = performance.now()) {
      if (state.mode === "debate") pause(side === "pro" ? "con" : "pro", now);
      const timer = state[side];
      if (timer.running) return;
      timer.startedAt = now;
      timer.running = true;
      state.lastSide = side;
      schedule();
    }

    function toggle(side) {
      if (state[side].running) pause(side);
      else start(side);
      render();
    }

    function reset(side) {
      pause(side);
      state[side].elapsed = 0;
      render();
    }

    function swap() {
      if (state.mode !== "debate") return;
      const runningSide = state.pro.running ? "pro" : state.con.running ? "con" : "";
      const nextSide = runningSide
        ? (runningSide === "pro" ? "con" : "pro")
        : (state.lastSide === "pro" ? "con" : "pro");
      const now = performance.now();
      pause("pro", now);
      pause("con", now);
      start(nextSide, now);
      render();
    }

    function setMode(mode) {
      state.mode = mode;
      if (mode === "debate" && state.pro.running && state.con.running) {
        pause(state.lastSide === "pro" ? "con" : "pro");
      }
      render();
    }

    function setBellLabel(label, ringing = true) {
      const bell = root.querySelector("[data-stopwatch-bell]");
      bell.classList.toggle("is-ringing", ringing);
      bell.innerHTML = `🔔<span>${label}</span>`;
    }

    function startBell() {
      if (bellPlayback) return;
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      const context = new AudioContext();
      const master = context.createGain();
      const now = context.currentTime;
      const oscillators = [];
      master.gain.setValueAtTime(0.0001, now);
      master.gain.exponentialRampToValueAtTime(0.18, now + 0.012);
      master.connect(context.destination);

      // 按一下是清楚的短鈴，持續按住則維持金屬泛音直到放開。
      [
        [1046.5, 1],
        [2093, 0.26],
        [3139.5, 0.1]
      ].forEach(([frequency, volume]) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(frequency, now);
        gain.gain.setValueAtTime(volume, now);
        oscillator.connect(gain).connect(master);
        oscillator.start(now);
        oscillators.push(oscillator);
      });

      bellPlayback = { context, master, oscillators, startedAt: now, held: false };
      setBellLabel("鈴！");
      bellHoldTimer = window.setTimeout(() => {
        if (!bellPlayback) return;
        bellPlayback.held = true;
        setBellLabel("鈴～");
      }, 320);
    }

    function stopBell() {
      if (!bellPlayback) return;
      window.clearTimeout(bellHoldTimer);
      const playback = bellPlayback;
      bellPlayback = null;
      const now = playback.context.currentTime;
      const stopAt = playback.held ? now : Math.max(now, playback.startedAt + 0.3);
      playback.master.gain.cancelScheduledValues(now);
      playback.master.gain.setValueAtTime(0.18, now);
      playback.master.gain.exponentialRampToValueAtTime(0.0001, stopAt + 0.32);
      playback.oscillators.forEach((oscillator) => oscillator.stop(stopAt + 0.34));
      setBellLabel(playback.held ? "鈴～" : "鈴！");
      window.setTimeout(() => {
        if (!bellPlayback) setBellLabel("鈴聲", false);
        playback.context.close();
      }, Math.max(420, (stopAt - now) * 1000 + 380));
    }

    function render() {
      const now = performance.now();
      ["pro", "con"].forEach((side) => {
        const text = format(elapsed(side, now));
        root.querySelector(`[data-stopwatch-display="${side}"]`).textContent = text;
        root.querySelector(`[data-stopwatch-summary="${side}"]`).textContent = text;
        root.querySelector(`[data-stopwatch-toggle="${side}"]`).textContent = state[side].running ? "暫停" : "開始";
        root.querySelector(`[data-stopwatch-side="${side}"]`).classList.toggle("is-running", state[side].running);
      });
      root.querySelectorAll("[data-stopwatch-mode]").forEach((button) => {
        button.classList.toggle("is-active", button.dataset.stopwatchMode === state.mode);
        button.setAttribute("aria-pressed", String(button.dataset.stopwatchMode === state.mode));
      });
      root.querySelector("[data-stopwatch-swap]").disabled = state.mode !== "debate";
      root.classList.toggle("is-collapsed", state.collapsed);
      const collapseButton = root.querySelector("[data-stopwatch-collapse]");
      collapseButton.textContent = state.collapsed ? "展開" : "收合";
      collapseButton.setAttribute("aria-expanded", String(!state.collapsed));
    }

    function tick() {
      frame = 0;
      if (!state.active || root.hidden || (!state.pro.running && !state.con.running)) return;
      render();
      schedule();
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(tick);
    }

    root.addEventListener("click", (event) => {
      const mode = event.target.closest("[data-stopwatch-mode]");
      const toggleButton = event.target.closest("[data-stopwatch-toggle]");
      const resetButton = event.target.closest("[data-stopwatch-reset]");
      if (mode) setMode(mode.dataset.stopwatchMode);
      else if (toggleButton) toggle(toggleButton.dataset.stopwatchToggle);
      else if (resetButton) reset(resetButton.dataset.stopwatchReset);
      else if (event.target.closest("[data-stopwatch-swap]")) swap();
      else if (event.target.closest("[data-stopwatch-collapse]")) {
        state.collapsed = !state.collapsed;
        render();
        keepOnScreen();
      } else if (event.target.closest("[data-stopwatch-hide]")) {
        setVisible(false);
        opener?.focus({ preventScroll: true });
      }
    });
    root.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      setVisible(false);
      opener?.focus({ preventScroll: true });
    });

    const bellButton = root.querySelector("[data-stopwatch-bell]");
    bellButton.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      bellButton.setPointerCapture?.(event.pointerId);
      startBell();
    });
    bellButton.addEventListener("pointerup", stopBell);
    bellButton.addEventListener("pointercancel", stopBell);
    bellButton.addEventListener("keydown", (event) => {
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      startBell();
    });
    bellButton.addEventListener("keyup", (event) => {
      if (event.key === " " || event.key === "Enter") stopBell();
    });

    function setActive(active) {
      state.active = Boolean(active);
      if (!state.active) {
        setVisible(false);
        stopBell();
        pause("pro");
        pause("con");
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
      }
      render();
    }

    setActive(false);
    return Object.freeze({ setActive });
  }

  window.DEBATE_DUAL_STOPWATCH = Object.freeze({ create });
})();
