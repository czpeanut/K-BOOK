# 讀時光（K-BOOK）

國中、高中線上學習平台。首頁是 3D 入口：引導員揮手，用全息方塊聚合出立體選單，帶學生選功能。

| 區塊 | 功能 |
|---|---|
| 設定 | 讀書習慣與番茄鐘、月考成績與強弱科、月考時間與範圍 → 學習側寫 |
| 學情分析 | 關鍵卡點與推薦跟進、學習歷程（錯因、日週月報、PR）、讀書計畫（月考／會考／學測）與行事曆 |
| 開始學習 | 開始練習（靶向卷 → 淬鍊 → 再淬鍊）、開始讀書、考前掃雷 |
| 學習工具 | 中英互譯、工程計算機、作文批改、解惑學伴 |
| 練功房 | 公文式數學、單字遊戲 |

## 開發

```bash
npm install
npm run dev
```

`npm test` 跑邏輯與題庫檢查，`npm run typecheck` 檢查型別，`npm run build` 建置。

## 環境變數（都是選填，見 `.env.example`）

- `GEMINI_API_KEY`、`KBOOK_ACCESS_CODE`：兩個都設才會開啟整句翻譯、作文批改、解惑學伴。學生要輸入通行碼才能用。
- `NEXT_PUBLIC_GOOGLE_CLIENT_ID`：開啟 Google 行事曆直接同步。沒設時可下載 `.ics` 或逐筆加入。

## 資料

- **題庫**：`public/bank/`，由 OLE-QS 匯出，只收可線上批改的單選題，每題附出處。重建：`npm run bank`（來源路徑見 `scripts/build-bank.mjs`）。需要看圖的題目目前沒有收。
- **學員紀錄**：只存在瀏覽器 `localStorage`（`lib/store.ts`），可在「讀書習慣」頁備份與匯入。
- **估算值**：PR 由平均與標準差推估；未公布的會考日期是預估，可在讀書計畫頁修改。

## 背景音樂

曲子是自己寫的（`scripts/song.ts`），`npm run music` 算成 `public/music/theme.mp3`，沒有外部素材。第一次點擊後開始播，右上角音符可開關並記住選擇；功能頁音量較小，切走分頁會暫停。

## 引導員模型

`public/guide/kesho.glb` 以 pixiv VRoid 的 CC0 樣本模型為底改成，來源與授權見 `public/guide/LICENSE.txt`。
制服、書包、姿勢與表情在 `components/hub/guide.ts`；臉、頭髮、嘴巴大小在 `scripts/build-guide.py`。
介面標題字型為 Chiron GoRound TC（OFL）；標題新增用字後要重跑 `npm run font -- <字型檔>`。
