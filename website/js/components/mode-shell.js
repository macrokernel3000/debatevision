(() => {
  function sessionMarkup(mode) {
    const session = mode.playSession;
    if (!session) return "";
    const items = [["♟", session.players], ["◷", session.duration], ...(session.host ? [["⚑", "需主持"]] : []), ...(session.solo ? [["✦", "可獨練"]] : [])];
    return `<span class="activity-session">${items.map(([icon, label]) => `<span class="activity-session-item"><span class="activity-session-icon" aria-hidden="true">${icon}</span>${label}</span>`).join("")}</span>`;
  }
  function create(options) {
    const {
      editTargetForMode,
      elements,
      getActiveMode,
      imageService,
      imageStyleForTarget,
      mobileModeImages,
      lifecycleFor,
      modes,
      modeStatusText
    } = options;
    const {
      activityMenu,
      activityMenuPanel,
      activityMenuToggle,
      cardDictionaryPanel,
      controlBand,
      controlNote,
      drawButton,
      historyPanel,
      libraryBand,
      mobileModeBanner,
      mobileModeEmblem,
      mobileModeRule,
      mobileModeTitle,
      mobileModeTrack,
      modeGrid,
      playArea,
      sceneBadge,
      sceneDescription,
      sceneEmblem,
      scenePreview,
      sceneTitle
    } = elements;
    let menuOpen = false;
    let guideModeId = "";
    const guideSteps = document.querySelector("#tabletopSteps");
    const startLink = document.querySelector("#tabletopStart");
    const coordinate = document.querySelector("#tabletopCoordinate");

    const gameHeader = document.querySelector(".tabletop-game-header");
    const gameTrack = document.querySelector("#activityRoomTrack");
    const gameTitle = document.querySelector("#tabletopGameTitle");
    const gameLinks = document.querySelector("#tabletopGameLinks");
    const brandMenu = gameLinks?.closest("details");
    document.addEventListener("pointerdown", event => {
      if (brandMenu?.open && !brandMenu.contains(event.target)) brandMenu.open = false;
    });
    document.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !brandMenu?.open) return;
      event.preventDefault();
      brandMenu.open = false;
      brandMenu.querySelector("summary").focus();
    });
    const url = new URL(location.href);
    const inGame = modes.some((mode) => mode.id === (document.body.dataset.playMode || url.searchParams.get("mode")));
    document.body.dataset.desktopView = inGame ? "game" : "choose";

    // Mobile startup skips the desktop picker. Restore only the picker on a
    // breakpoint change, without resetting the selected mode or game drafts.
    if (!inGame && !document.body.dataset.playMode) {
      window.matchMedia("(max-width: 560px)").addEventListener("change", ({ matches }) => {
        setMenu(false);
        document.body.classList.toggle("has-mobile-home", matches);
        if (!matches && !modeGrid.children.length) {
          renderButtons();
          renderActivity();
        }
      });
    }

    function activityUrl(mode, play) {
      const legacyEditor = url.searchParams.get("edit") === "1";
      const target = new URL(play && !legacyEditor ? `play/${mode.id}/` : "./", document.baseURI);
      target.search = url.search;
      target.searchParams.delete("mode");
      target.searchParams.delete("pick");
      if (!play || legacyEditor) target.searchParams.set(play ? "mode" : "pick", mode.id);
      return target.href;
    }

    function renderGuide(mode) {
      if (!guideSteps || guideModeId === mode.id) return;
      guideModeId = mode.id;
      const index = modes.indexOf(mode) + 1;
      if (startLink) startLink.href = activityUrl(mode, true);
      if (gameTitle) gameTitle.textContent = mode.title;
      if (gameTrack) gameTrack.textContent = mode.track;
      if (inGame && gameHeader) gameHeader.style.setProperty("--activity-room-art", imageService.cssUrl(imageService.imageForMode(mode)));
      if (coordinate) coordinate.textContent = `${String(index).padStart(2, "0")} / ${String(modes.length).padStart(2, "0")}`;
      const paths = [
        "M3 16h26M7 12l5-7 5 7m0 0 3-4 5 8M8 21h16",
        "M10 5h13v17H10zM7 8H5v17h13v-1m-5-10 3-3 3 3-3 3z",
        "M4 6h24v14H13l-6 5v-5H4zm5 5h14m-14 4h9"
      ];
      guideSteps.replaceChildren(...paths.map((path, index) => {
        const key = `desktop.guide.${mode.id}.${index + 1}`;
        const card = document.createElement("li");
        card.innerHTML = `<div class="tabletop-step-mark"><span>0${index + 1}</span><svg viewBox="0 0 32 30" aria-hidden="true"><path d="${path}"/></svg></div><strong></strong><p></p>`;
        card.querySelector("strong").textContent = window.DEBATE_UI_TEXT.text(`${key}.title`);
        card.querySelector("p").textContent = window.DEBATE_UI_TEXT.text(`${key}.body`);
        return card;
      }));
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        [sceneBadge, sceneTitle, sceneDescription].forEach((element, index) => {
          element.getAnimations().forEach((animation) => animation.cancel());
          element.animate([{ opacity: 0.25, transform: "translateY(7px)" }, { opacity: 1, transform: "translateY(0)" }],
            { duration: 250, delay: index * 32, easing: "ease-out", fill: "backwards" });
        });
      }
    }

    function cardMeta(mode) {
      return {
        palette: mode.palette || mode.tone || "cyan",
        menuLabel: mode.menuLabel || mode.track || ""
      };
    }

    function renderMenu() {
      if (!activityMenuPanel) return;
      const activeMode = getActiveMode();
      activityMenuPanel.innerHTML = modes.map((mode) => `
        <button class="activity-menu-item ${mode.id === activeMode.id ? "is-active" : ""}" data-menu-mode="${mode.id}" data-palette="${cardMeta(mode).palette}" type="button" role="menuitem">
          <span class="activity-menu-item-icon">${mode.icon}</span>
          <span class="activity-menu-copy">
            <strong>${mode.title}</strong>
            <small>${cardMeta(mode).menuLabel}</small>
            <em>${mode.statusRules?.default || mode.controlRule || mode.description || ""}</em>
          </span>
        </button>
      `).join("");
    }

    function renderButtons() {
      const activeMode = getActiveMode();
      if (!modeGrid.children.length) modeGrid.innerHTML = modes.map((mode, index) => `
        <button class="mode-card" data-mode="${mode.id}" data-tone="${mode.tone}" data-palette="${cardMeta(mode).palette}" type="button"${imageService.modeCardStyle(mode)}>
          <span class="mode-card-top">
            <span class="tabletop-mode-index" aria-hidden="true">0${index + 1}</span>
            <span class="mode-track">${cardMeta(mode).menuLabel}</span>
          </span>
          <span class="mode-card-body">
            <strong>${mode.title}</strong>
            ${sessionMarkup(mode)}
          </span>
        </button>
      `).join("");
      for (const button of modeGrid.children) {
        const selected = button.dataset.mode === activeMode.id;
        button.classList.toggle("is-active", selected);
        button.setAttribute("aria-pressed", String(selected));
      }
      renderMenu();
    }

    function setMenu(open) {
      menuOpen = Boolean(open);
      if (menuOpen) renderMenu();
      if (activityMenu) activityMenu.hidden = !menuOpen;
      activityMenuToggle?.setAttribute("aria-expanded", menuOpen ? "true" : "false");
      const mobileMenuButton = document.querySelector('.mobile-bottom-nav [data-mobile-nav="menu"]');
      mobileMenuButton?.setAttribute("aria-expanded", String(menuOpen));
      mobileMenuButton?.setAttribute("aria-controls", "activityMenu");
    }

    function toggleMenu() {
      setMenu(!menuOpen);
    }

    function isMenuOpen() {
      return menuOpen;
    }

    function renderActivity(options = {}) {
      const activeMode = getActiveMode();
      const activeMeta = cardMeta(activeMode);
      document.body.dataset.activePalette = activeMeta.palette;
      document.body.dataset.activeMode = activeMode.id;
      if (mobileModeBanner) {
        mobileModeImages?.renderBanner(activeMode);
        mobileModeBanner.dataset.palette = activeMeta.palette;
        mobileModeEmblem.textContent = activeMode.icon;
        mobileModeTrack.textContent = activeMeta.menuLabel || activeMode.track || "";
        mobileModeTitle.textContent = activeMode.title;
        mobileModeRule.textContent = modeStatusText();
      }

      if (scenePreview && !options.skipDesktopVisuals) {
        scenePreview.dataset.tone = activeMode.tone;
        const modeImage = imageService.imageForMode(activeMode);
        scenePreview.classList.toggle("has-mode-image", Boolean(modeImage));
        const currentImage = scenePreview.querySelector(".scene-preview-image");
        const modeTarget = editTargetForMode(activeMode);
        const modeStyle = imageStyleForTarget(modeTarget);
        scenePreview.setAttribute("style", modeStyle);
        scenePreview.dataset.editGroup = modeTarget.group;
        scenePreview.dataset.editId = modeTarget.id;
        scenePreview.dataset.editName = modeTarget.name;
        const modeImageAttributes = `style="${modeStyle}" data-edit-group="${modeTarget.group}" data-edit-id="${modeTarget.id}" data-edit-name="${modeTarget.name}"`;
        if (modeImage) {
          if (currentImage) {
            currentImage.hidden = false;
            currentImage.src = modeImage;
            currentImage.alt = `${activeMode.title} 玩法背景`;
            currentImage.setAttribute("style", modeStyle);
            currentImage.dataset.imageManaged = "true";
            currentImage.dataset.editGroup = modeTarget.group;
            currentImage.dataset.editId = modeTarget.id;
            currentImage.dataset.editName = modeTarget.name;
          } else {
            scenePreview.insertAdjacentHTML(
              "afterbegin",
              `<img class="scene-preview-image" src="${modeImage}" alt="${activeMode.title} 玩法背景" ${imageService.managedAttributes(modeImage)} ${modeImageAttributes} />`
            );
          }
        } else {
          currentImage?.remove();
        }
        sceneEmblem.textContent = activeMode.icon;
        sceneBadge.textContent = activeMode.track;
        sceneTitle.textContent = activeMode.title;
        sceneDescription.textContent = activeMode.description;
        let session = scenePreview.querySelector("[data-activity-session-preview]");
        if (!session) {
          session = document.createElement("div");
          session.dataset.activitySessionPreview = "";
          sceneDescription.after(session);
        }
        session.innerHTML = sessionMarkup(activeMode);
        renderGuide(activeMode);
      }

      if (gameLinks) gameLinks.replaceChildren(...modes.map((item) => {
        const link = document.createElement("a");
        link.href = activityUrl(item, true);
        link.textContent = item.title;
        if (item.id === activeMode.id) link.setAttribute("aria-current", "page");
        return link;
      }));

      drawButton.textContent = activeMode.drawLabel;
      const dictionaryMode = activeMode.cardMode === "cardDictionary";
      const debateBoardMode = activeMode.cardMode === "debateBoard";
      controlBand.hidden = activeMode.cardMode === "secretPlace" || dictionaryMode || debateBoardMode;
      playArea.hidden = dictionaryMode || debateBoardMode;
      libraryBand.hidden = dictionaryMode || debateBoardMode;
      if (historyPanel) historyPanel.hidden = debateBoardMode;
      cardDictionaryPanel.hidden = !dictionaryMode;
      window.DEBATE_BOARD?.setActive(debateBoardMode);
      controlNote.textContent = activeMode.cardMode === "secretPlace"
        ? lifecycleFor().setup
        : modeStatusText();
    }

    return Object.freeze({
      openActivity: (id) => location.assign(activityUrl(modes.find((mode) => mode.id === id), true)),
      isMenuOpen,
      renderActivity,
      renderButtons,
      renderMenu,
      setMenu,
      toggleMenu
    });
  }

  window.DebateVisionModeShell = Object.freeze({ create });
})();
