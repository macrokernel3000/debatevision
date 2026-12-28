window.DEBATE_MODES = [
  {
    "id": "item-survival",
    "order": 1,
    "title": "奇幻冒險",
    "playSession": {
      "players": "2–6 人",
      "duration": "3–5 分",
      "host": false,
      "solo": false
    },
    "icon": "◆",
    "tone": "danger",
    "track": "異境 × 卡牌",
    "primaryDeck": "items",
    "variantDecks": [
      "items",
      "roles"
    ],
    "variantLabels": {
      "items": "道具",
      "roles": "職業"
    },
    "secondaryDeck": "worlds",
    "primaryLabel": "求生卡",
    "secondaryLabel": "異境卡",
    "defaultRarities": {
      "worlds": [
        "A",
        "B"
      ],
      "items": [
        "A",
        "B",
        "C"
      ]
    },
    "drawLabel": "抽出求生組合",
    "cardMode": "itemEnvironment",
    "description": "抽取異境與資源，想辦法求生或組隊冒險。",
    "prompts": [
      [
        "環境限制",
        "這個異境最令人擔憂的生存條件是什麼？"
      ],
      [
        "資源分工",
        "請各組說明道具如何搭配職業夥伴。"
      ],
      [
        "局部有效",
        "如果有道具能發揮一個很小卻明確的用途，那也令人讚賞。"
      ]
    ],
    "flow": [
      "選求生或組隊探險，設定卡池與數量",
      "開始抽卡，討論如何運用本局資源",
      "鎖住要保留的卡，重抽其餘資源"
    ],
    "controlRule": "求生版抽道具或職業來求生；冒險版組成探險隊，比較誰最適合前往異境。",
    "image": "../assets/backgrounds/modes/item-survival.webp?v=c236550627",
    "cardHooks": [
      "請說明「{name}」在異境「{異境}」中，可以如何創造優勢。",
      "比較「{name}」和其他選項，為什麼它在「{異境}」中值得保留？"
    ],
    "statusRules": {
      "default": "抽出一個異境，再抽道具或職業，說明如何生存、合作或對抗。",
      "survival": "求生版：抽出一個異境，再抽道具或職業，說明如何生存、合作或對抗。",
      "survival_no_environment": "無異境：只抽道具或職業，直接提出可行用途、限制與優勢。",
      "battle": "冒險版：將有多組探險隊，選擇不同的卡片，比較哪一組最適合前往。"
    },
    "menuLabel": "生存 × 冒險",
    "palette": "red"
  },
  {
    "id": "reality-summon",
    "order": 2,
    "title": "現實召喚",
    "playSession": {
      "players": "2–6 人",
      "duration": "每人 2 分",
      "host": false,
      "solo": false
    },
    "icon": "✦",
    "tone": "violet",
    "track": "召喚 × 現實任務",
    "primaryDeck": "summons",
    "secondaryDeck": "missions",
    "primaryLabel": "召喚卡",
    "secondaryLabel": "任務卡",
    "drawLabel": "抽出召喚任務",
    "cardMode": "summonMission",
    "description": "抽取現實任務，召喚角色提出行動方案。",
    "prompts": [
      [
        "現實化",
        "思考角色在現實制度中怎麼開始行動。"
      ],
      [
        "辯護方案",
        "請用一個可被追問的計畫回答：第一步做什麼、找誰合作、如何證明有效。"
      ]
    ],
    "flow": [
      "選任務、召喚類型與張數，一次召喚",
      "抽到的所有角色都能挑戰，可分組運用能力",
      "輪流提案、追問、修正，再召喚或換挑戰"
    ],
    "image": "../assets/backgrounds/modes/reality-summon.webp?v=9399c16355",
    "controlRule": "抽出角色與任務，說明角色在現實世界中如何完成挑戰。",
    "cardHooks": [
      "請說明「{角色}」在任務「{任務}」時該怎麼做。",
      "別忘了「{角色}」是在現實世界中完成「{任務}」。"
    ],
    "statusRules": {
      "default": "召喚一個角色或能力，說明角色在現實制度中如何完成挑戰。",
      "summon": "先抽任務，再召喚角色，把超現實能力轉成可辯護的現實方案。"
    },
    "menuLabel": "召喚 × 任務",
    "palette": "purple"
  },
  {
    "id": "sales-command",
    "order": 3,
    "title": "銷售密令",
    "playSession": {
      "players": "2 人",
      "duration": "3 分",
      "host": false,
      "solo": false
    },
    "icon": "$",
    "tone": "gold",
    "track": "供需 × 故事 × 目標",
    "primaryDeck": "items",
    "secondaryDeck": "needs",
    "primaryLabel": "物品卡",
    "secondaryLabel": "需求卡",
    "defaultRarities": {
      "items": [
        "N"
      ]
    },
    "drawLabel": "抽出銷售題目",
    "cardMode": "salesPitch",
    "salesAudienceDecks": [
      "creatures",
      "roles",
      "celebrities",
      "summons"
    ],
    "description": "抽取商品，從需求、故事或顧客角度推銷。",
    "prompts": [
      [
        "需求洞察",
        "這個商品解決的是方便、安全、面子、紀念、效率、陪伴，還是其他需求？"
      ],
      [
        "目標客群",
        "誰最可能需要它？請說明年齡、情境、痛點與購買理由。"
      ],
      [
        "故事包裝",
        "如果不能只介紹功能，你要怎麼用故事讓它變得值得買？"
      ]
    ],
    "flow": [
      "選找需求、說故事或遇見顧客",
      "抽出委託與道具，開始洽談",
      "提出方案、回應追問，再做交易決定"
    ],
    "controlRule": "抽出商品與需求，找出目標對象，包裝成一個有說服力的銷售故事。",
    "image": "../assets/backgrounds/modes/sales-command.webp?v=e7f162ccb0",
    "cardHooks": [
      "說明 {name} 滿足哪一種需求。",
      "找出最可能購買 {name} 的對象。",
      "包裝一個讓人願意掏錢買 {name} 的故事。"
    ],
    "statusRules": {
      "default": "切換供需、故事或目標，練習把平凡商品說成值得購買的選擇。",
      "supply": "供需版：將商品對應到抽出的需求，說明產品如何滿足客戶的專屬需求。",
      "story": "故事版：將商品對應到抽出的需求，替商品鋪陳一個有記憶點的故事。",
      "story_no_concept": "無概念：只抽商品，把平凡物品包裝成有畫面感的故事。",
      "target": "目標版：先抽目標，再抽商品，判斷產品該怎麼賣給不同客戶。",
      "target_creatures": "目標版：把商品賣給動物，找出牠們可能在意的需求。",
      "target_roles": "目標版：把商品賣給不同職業，對準工作情境與痛點。",
      "target_celebrities": "目標版：把商品賣給名人，結合他的身分、經歷與公眾形象設計賣點。",
      "target_summons": "目標版：把商品賣給召喚異族，從陌生文化或能力限制找賣點。"
    },
    "menuLabel": "供需 × 故事 × 目標",
    "palette": "brown"
  },
  {
    "id": "metaphor-compass",
    "order": 4,
    "title": "隱喻羅盤",
    "playSession": {
      "players": "1–6 人",
      "duration": "3 分",
      "host": false,
      "solo": true
    },
    "icon": "◇",
    "tone": "cosmos",
    "track": "比喻 × 關係 × 命題",
    "primaryDeck": "concepts",
    "secondaryDeck": "relations",
    "metaphorConcreteDecks": [
      "items",
      "creatures"
    ],
    "metaphorDecks": [
      "concepts",
      "needs"
    ],
    "primaryLabel": "概念卡",
    "secondaryLabel": "關係卡",
    "drawLabel": "抽出隱喻命題",
    "cardMode": "metaphorCompass",
    "fixedCount": 2,
    "description": "抽卡組成比喻或命題，找出連結並舉例。",
    "prompts": [
      [
        "入門比喻",
        "具體版：人生和這個後綴詞哪裡像？"
      ],
      [
        "進階命題",
        "抽象版：這兩個詞中間的關係為什麼成立？"
      ]
    ],
    "flow": [
      "選具體版或抽象版，抽出本輪命題",
      "口頭舉例、找反例、補上條件",
      "完成後可同句再練，或保留部分卡再抽"
    ],
    "controlRule": "抽出詞語與關係，組成一句命題，解釋為什麼這個關係可以成立。",
    "image": "../assets/backgrounds/modes/metaphor-compass.webp?v=f0cba2a531",
    "cardHooks": [
      "定義 {name} 在這句命題中的意思。",
      "替 {name} 找一個具體例子。"
    ],
    "statusRules": {
      "default": "抽出詞語與關係，組成一句命題，解釋為什麼這個關係可以成立。",
      "concrete": "具體版：「人生就像⋯⋯」。",
      "abstract": "抽象版：抽出前綴、關係與後綴，解釋抽象命題為什麼成立。"
    },
    "menuLabel": "比喻 × 命題",
    "palette": "earth"
  },
  {
    "id": "importance-duel",
    "order": 5,
    "title": "誰更重要",
    "playSession": {
      "players": "2–3 人",
      "duration": "3 分",
      "host": false,
      "solo": false
    },
    "icon": "VS",
    "tone": "gold",
    "track": "卡牌 × 卡牌",
    "primaryDeck": "celebrities",
    "secondaryDeck": "",
    "primaryLabel": "比較卡",
    "secondaryLabel": "",
    "defaultRarities": {
      "celebrities": [
        "A",
        "B",
        "C"
      ]
    },
    "drawLabel": "抽出對決卡牌",
    "cardMode": "importanceDuel",
    "fixedCount": 2,
    "description": "雙方各抽一張卡，訂出標準比較誰更重要。",
    "prompts": [
      [
        "建立標準",
        "要用什麼標準比較重要性？影響力、實用性、稀缺性、急迫性、創造力、貢獻度？"
      ],
      [
        "正反互攻",
        "支持 A 的人要指出 B 的限制；支持 B 的人也要反擊 A 的弱點。"
      ],
      [
        "重新定義",
        "如果標準改變，結果會不會翻盤？"
      ]
    ],
    "flow": [
      "選紅藍牌池，預設名人對名人",
      "抽出對手，選情境與考慮面向",
      "紅藍輪流發言，再一起判定",
      "可同卡再辯，或重抽未鎖卡"
    ],
    "controlRule": "抽出兩張或多張卡牌，建立比較標準，說服大家誰更重要。",
    "image": "../assets/backgrounds/modes/importance-duel.webp?v=6901981db6",
    "cardHooks": [
      "建立比較標準，說明 {name} 為什麼更重要。",
      "指出另一張卡牌相較於 {name} 的限制。",
      "如果比較標準改變，說明 {name} 是否仍有優勢。"
    ],
    "statusRules": {
      "default": "抽出兩張卡牌，建立比較標準，說服大家誰更重要。",
      "duel": "紅角與藍角各選一個牌池，再抽出卡牌進行跨卡池比較。"
    },
    "menuLabel": "卡牌 × 比較",
    "palette": "gold"
  },
  {
    "id": "where-am-i",
    "order": 6,
    "title": "推理解密",
    "playSession": {
      "players": "2 人以上",
      "duration": "不限次猜測",
      "host": true,
      "solo": false
    },
    "icon": "?",
    "tone": "cosmos",
    "track": "秘密詞條",
    "image": "../assets/backgrounds/modes/where-am-i.webp?v=3c2ec315d0",
    "primaryDeck": "locations",
    "secondaryDeck": "",
    "primaryLabel": "任意詞庫",
    "secondaryLabel": "",
    "drawLabel": "開啟秘密選號",
    "cardMode": "secretPlace",
    "fixedCount": 1,
    "description": "一人設定秘密答案，其他人提問推理並猜測。",
    "prompts": [
      [
        "是非提問",
        "先不急著猜答案，先問五道可判斷特徵的問題。"
      ],
      [
        "揭秘回覆",
        "揭秘者可以回答：是、不是、不一定、多數時候是⋯⋯"
      ],
      [
        "最後公布",
        "先輸入秘密編號，再逐一點選候選詞條，公布不是這個或就是這個。"
      ]
    ],
    "flow": [
      "輸入秘密編號，封存並開始猜",
      "點候選牌猜答案，也可排除或記錄問答",
      "猜對出現恭喜視窗，可回看線索或再來一案"
    ],
    "controlRule": "先秘密選定答案，再用問題逐步縮小範圍並推理答案。",
    "cardHooks": [
      "觀察 {name} 可能透露的環境線索。",
      "設計一個能排除或確認 {name} 的問題。",
      "思考哪些提問能最快縮小到 {name}。"
    ],
    "statusRules": {
      "default": "選定任一詞庫作為秘密答案池，輸入編號後由參與者用問題推理。"
    },
    "menuLabel": "秘密 × 線索",
    "palette": "purple"
  },
  {
    "id": "debate-board",
    "order": 7,
    "title": "辯論黑板",
    "playSession": {
      "players": "2 人以上",
      "duration": "2 分起",
      "host": false,
      "solo": false
    },
    "icon": "辯",
    "tone": "ink",
    "track": "辯題 × 座位",
    "primaryDeck": "concepts",
    "secondaryDeck": "",
    "primaryLabel": "辯題",
    "secondaryLabel": "",
    "drawLabel": "顯示辯論黑板",
    "cardMode": "debateBoard",
    "description": "輸入辯題與辯士，安排座位並計時辯論。",
    "prompts": [],
    "flow": [
      "輸入辯題，設定雙方人數與座位",
      "開始交鋒，點正反方按鈕計時或暫停",
      "結束本場後回看發言時間"
    ],
    "controlRule": "正方位於辯題左側、反方位於右側；雙方可各選一至五位辯士、各標記一位結辯，也可隱藏隊名與辯士姓名。",
    "image": "../assets/backgrounds/modes/debate-board.webp?v=616509a671",
    "statusRules": {
      "default": "選擇雙方人數並填寫辯題，黑板會即時更新。"
    },
    "menuLabel": "辯題 × 座位",
    "palette": "cyan"
  },
  {
    "id": "card-dictionary",
    "order": 999,
    "title": "卡片字典",
    "playSession": {
      "players": "1 人以上",
      "duration": "自由組牌",
      "host": false,
      "solo": true
    },
    "icon": "□",
    "tone": "sky",
    "track": "自由組合",
    "primaryDeck": "items",
    "secondaryDeck": "",
    "primaryLabel": "所有卡池",
    "secondaryLabel": "",
    "drawLabel": "儲存成這場",
    "cardMode": "cardDictionary",
    "description": "瀏覽不同卡池，自由挑選卡牌組成這場。",
    "prompts": [
      [
        "自由組合",
        "先選幾個卡池，再挑出本場要使用的卡，並用這些卡建立一個共同題目。"
      ],
      [
        "製造規則",
        "自行決定這些卡要用來比較、說故事、推理，還是辯護？"
      ],
      [
        "保留彈性",
        "卡片字典不限制玩法，適合臨時暖身、活動測試或創作新規則。"
      ]
    ],
    "flow": [
      "選卡池，再挑選或隨機加入卡片",
      "按帶到本場牌桌保存組合",
      "翻看牌義，或從活動紀錄召回牌組"
    ],
    "image": "../assets/backgrounds/modes/card-dictionary.webp?v=0f0051168c",
    "statusRules": {
      "default": "先選卡池，再直接挑選本場要用的卡，組成自己的臨時活動。",
      "dictionary": "直接瀏覽所有卡池與卡牌，跨區挑選、刪除或儲存成這一場。"
    },
    "menuLabel": "卡片 × 組合",
    "palette": "cyan"
  }
];
