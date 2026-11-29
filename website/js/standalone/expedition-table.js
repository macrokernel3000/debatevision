(() => {
  const tables = window.DebateVisionDiscussionTables ||= {};
  function render({ board, desk, cardName, cardLore, addCardNotes, setChoices }) {
    const environment = board.querySelector(".mobile-stage-lane .battle-card");
    const teams = [...board.querySelectorAll(".survival-group-title strong")];
    desk.innerHTML = `<div class="discussion-brief"><h3></h3><p></p></div>
      <div class="discussion-play"><h3>${teams.length ? "選出發隊伍" : "提出一個生存方案"}</h3>
        <ol>${teams.length
          ? "<li>各隊指出同一個異境最難通過的一關，再用自己的隊伍卡提出做法。</li><li>選出最有把握過關的隊伍。投票前，請另一隊指出方案還缺哪一項資源。</li>"
          : "<li>選一張資源卡，說出你會先處理哪個困難，以及會怎麼用這張卡。</li><li>請另一人指出什麼變化會讓這個做法失效，再說說你會改哪一步。</li>"}</ol>
        <div class="discussion-choices" role="group" aria-label="出發隊伍" hidden></div>
        <div class="discussion-notes" aria-label="卡牌說明"></div>
      </div>`;
    desk.querySelector(".discussion-brief h3").textContent = cardName(environment) || "自訂場景";
    desk.querySelector(".discussion-brief p").textContent = cardLore(environment) || "先約定你們在哪裡、現在最缺什麼，再用抽到的資源提出行動。";
    if (teams.length) {
      const choices = desk.querySelector(".discussion-choices");
      choices.hidden = false;
      setChoices(choices, teams.map((name) => name.textContent.trim()));
    }
    addCardNotes(desk.querySelector(".discussion-notes"), board.querySelectorAll(".combo-results .battle-card, .survival-mini-list .battle-card"));
  }
  tables["item-survival"] = render;
})();
