(() => {
  const tables = window.DebateVisionDiscussionTables ||= {};
  function render({ board, desk, addCardNotes, setChoices }) {
    const cards = [...board.querySelectorAll(".battle-card")];
    const standards = new Map([
      ["影響範圍", "各說明這張牌能影響誰、影響會有多大。"],
      ["迫切程度", "各說明少了這張牌，什麼問題會先出現。"],
      ["替代難度", "各提出一個替代方案，再說明它能做到多少。"]
    ]);
    desk.innerHTML = `<div class="discussion-brief"><h3>先訂一把尺</h3>
        <label class="discussion-standard">比較標準 <select></select></label>
        <p class="discussion-prompt" aria-live="polite"></p>
        <div class="discussion-notes" aria-label="卡牌說明"></div>
      </div>
      <div class="discussion-play"><h3>哪邊更符合這個標準？</h3>
        <p>先約定比較的情境。紅角、藍角各說一個理由，再一起判定。想比較結果會不會翻轉，可以保留兩張牌，換一把尺再來一次。</p>
        <div class="discussion-choices" role="group" aria-label="本輪判定"></div>
      </div>`;
    const picker = desk.querySelector("select");
    picker.replaceChildren(...[...standards.keys()].map((name) => new Option(name)));
    const choices = desk.querySelector(".discussion-choices");
    setChoices(choices, ["紅角", "藍角", "還需更多理由"]);
    function changeStandard() {
      desk.querySelector(".discussion-prompt").textContent = standards.get(picker.value);
      for (const choice of choices.children) choice.setAttribute("aria-pressed", "false");
    }
    picker.addEventListener("change", changeStandard);
    changeStandard();
    addCardNotes(desk.querySelector(".discussion-notes"), cards);
  }
  tables["importance-duel"] = render;
})();
