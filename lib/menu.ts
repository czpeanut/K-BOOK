export type SubMenu = { title: string; desc: string; href: string; say: string }
export type Menu = { id: string; title: string; desc: string; say: string; color: string; subs: SubMenu[] }

/** 主選單（3D 入口、簡易選單、頁首導覽共用） */
export const MENU: Menu[] = [
  {
    id: 'setup', title: '設定', desc: '整理你的學習側寫', color: '#5b7fb5', say: '填好這三項，就能整理出你的學習側寫：讀書節奏、強弱科和考試倒數。',
    subs: [
      { title: '讀書習慣', desc: '番茄鐘、每日時間、讀書時段', href: '/setup/habits', say: '你習慣讀多久休息一次？番茄鐘照你的節奏來。' },
      { title: '月考成績／強弱科', desc: '登錄成績，標記強科與弱科', href: '/setup/scores', say: '登錄之後，會直接接到學情分析。' },
      { title: '月考時間／範圍', desc: '考試日期與各科單元範圍', href: '/setup/exam', say: '選學校就能帶出歷屆範圍，再改成你這次的。' },
    ],
  },
  {
    id: 'insight', title: '學情分析', desc: '看懂自己卡在哪裡', color: '#6aa58c', say: '卡在哪、怎麼補，這裡都整理好了。',
    subs: [
      { title: '關鍵卡點與推薦跟進', desc: '學科建模、學習建議', href: '/insight/stuck', say: '最該先處理的卡點排在最上面。' },
      { title: '學習歷程', desc: '成績、錯因、日週月報、PR 值', href: '/insight/history', say: '回頭看看，你走了多遠。' },
      { title: '讀書計畫', desc: '月考、會考、學測計畫，接 Google 行事曆', href: '/insight/plan', say: '排好計畫，一鍵放進行事曆。' },
    ],
  },
  {
    id: 'study', title: '開始學習', desc: '練習、讀書、考前掃雷', color: '#c93340', say: '準備好了嗎？今天也一起往前一步！',
    subs: [
      { title: '開始練習', desc: '靶向卷 → 淬鍊 → 再淬鍊', href: '/study/practice', say: '一次一題，通過了題目就會變難喔。' },
      { title: '開始讀書', desc: '選科目與範圍，番茄鐘陪讀', href: '/study/focus', say: '選好範圍，番茄鐘會一路陪讀。' },
      { title: '考前掃雷', desc: '把範圍裡的地雷一顆顆拆掉', href: '/study/sweep', say: '考前最後檢查，別讓地雷留到考場。' },
    ],
  },
  {
    id: 'tools', title: '學習工具', desc: '翻譯、計算、批改、解惑', color: '#d39a4a', say: '需要幫手嗎？工具都在這裡。',
    subs: [
      { title: '中英互譯', desc: '查單字、翻句子、聽發音', href: '/tools/translate', say: '不認識的字，馬上查。' },
      { title: '工程計算機', desc: '函數、分數、方程式', href: '/tools/calculator', say: '三角函數、對數、解方程式都可以。' },
      { title: '作文批改', desc: '會考六級分標準', href: '/tools/essay', say: '寫好了就貼進來看看。' },
      { title: '解惑學伴', desc: '卡住了就來問', href: '/tools/buddy', say: '哪裡不懂？一步一步來。' },
    ],
  },
  {
    id: 'dojo', title: '練功房', desc: '每天十分鐘，把基本功練熟', color: '#a986c4', say: '基本功練熟，考試就不慌。',
    subs: [
      { title: '公文式數學', desc: '逐級計時，熟了才升級', href: '/dojo/kumon', say: '又快又準，才算真的會。' },
      { title: '單字遊戲', desc: '櫻花落下前，抓住對的單字', href: '/dojo/words', say: '花瓣落地前，找到對的字！' },
    ],
  },
]
export const findSub = (href: string) => { for (const m of MENU) { const s = m.subs.find(x => x.href === href); if (s) return { menu: m, sub: s } } return null }
