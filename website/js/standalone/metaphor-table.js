(() => {
  const tables = window.DebateVisionDiscussionTables ||= {};
  function render({ board, desk, api, cardName, cardLore, setChoices }) {
    const cards = [...board.querySelectorAll(".metaphor-cards .battle-card")];
    const concrete = api.metaphorVariant === "concrete";
    const steps = concrete
      ? ["說出一件真實發生過的事，讓大家聽懂這兩端哪一點相像。", "另一人舉出一種這個比喻不適用的情況。兩端在哪裡開始不一樣？", "補上一個條件，把比喻改成一句在那個條件下說得通的話。"]
      : ["先說明兩端的詞在這句話中各指什麼，再用具體情境說明這段關係。", "另一人提出一個兩端都出現、這段關係卻不成立的例子。", "把反例用來改寫這句話，說出關係在什麼條件下成立。"];
    desk.innerHTML = `<div class="discussion-brief metaphor-reading"><h3>本輪命題</h3>
        <p class="metaphor-reading-hint">點詞語看牌義。</p>
        <div class="metaphor-words" role="group" aria-label="命題與卡牌說明"></div>
        <p class="metaphor-card-note" aria-live="polite"></p>
      </div>
      <div class="discussion-play"><h3>從例子到修正</h3>
        <div class="discussion-choices" role="group" aria-label="推敲步驟"></div>
        <p class="discussion-prompt" aria-live="polite"></p>
      </div>`;
    const reading = desk.querySelector(".metaphor-words");
    const note = desk.querySelector(".metaphor-card-note");
    setChoices(reading, cards.map(cardName), (index) => {
      const lore = cardLore(cards[index]);
      note.textContent = index === 1 ? lore.replace(/\b[AC]\b/g, (slot) => `「${cardName(cards[slot === "A" ? 0 : 2])}」`) : lore;
      cards.forEach((card, slot) => card.classList.toggle("is-word-in-focus", slot === index));
    });
    reading.children[1].click();
    const prompt = desk.querySelector(".discussion-prompt");
    const choices = desk.querySelector(".discussion-choices");
    setChoices(choices, ["舉例", "找反例", "補上條件"], (index) => { prompt.textContent = steps[index]; });
    choices.firstElementChild.click();
  }
  tables["metaphor-compass"] = render;
})();
