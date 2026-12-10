# 稽核模擬遊戲：單元內容撰寫規格

## 遊戲設定
- 標準：ISO/IEC 27701:2025（可獨立驗證的 PIMS 標準）。情境是驗證機構的**第二階段現場稽核**。
- **稽核員**（資料中 `who: "allan"` 代表稽核員；玩家可選好先生／公正阿直／大魔王，所以台詞**不要自稱或提到 Allan**，一律說「稽核員」）：專業、會追問、會要證據。口頭禪：「來，請出示…」「我想抽樣看一下」「這個我記下來」。
- **Allan**：陪同的輔導顧問，每題答完用該題的 `fix`（矯正方向）講評。
- **玩家**：受稽方。每個單元扮演該部門的窗口（`role`），玩家的選擇＝公司「實際的作法與拿得出來的證據」。
- **阿拉蕾**：幫腔的 AI 小助理（活潑、吐槽、給提示：「欸欸，稽核員要看的是紀錄不是口頭說明啦！」）。
- 受稽公司：**艾倫普拉斯股份有限公司**（詳見 `js/data/core.js` 的 `AUDIT.company`）：
  - 自營電商會員平台「艾倫購」，會員約 120 萬 → 艾倫普拉斯是 **PII 控制者**
  - 提供企業客戶雲端會員經營服務「艾倫雲 CRM」→ 艾倫普拉斯是 **PII 處理者**
  - 系統在公有雲東京機房；行銷分析委託新加坡廠商「DataLion」；部分客服委外給「安心客服公司」；物流廠商收件人資料
  - 人物（可用）：總經理 林總、隱私長(DPO) 陳怡君、資訊部經理 阿哲、行銷部經理 Vivian、客服主任 小芳、研發主管 Kevin、法務 張律師、人資 Amy
- 每個單元（流程面）稽核結束，**當場判定**該流程面結果並產生報告。

## 稽核發現等級（grade）
| grade | 名稱 | 何時使用 |
|---|---|---|
| `ok` | 無稽核發現 | 作法符合要求，且拿得出客觀證據 |
| `ofi` | 建議項目 | 符合要求，但有更好的作法（改善機會） |
| `obs` | 觀察項目 | 目前尚未構成不符合，但證據薄弱、或有演變成不符合的風險 |
| `minor` | 次要缺失 | 單一／偶發的未符合；有制度但執行有缺漏；不影響整體有效性 |
| `major` | 重大缺失 | 要求事項完全未建立或未實施、系統性失效、或已造成／極可能造成當事人權益重大影響或違法 |

判定要像真正的驗證稽核員一樣合理：不要動不動就 major；口頭說有做但拿不出紀錄通常是 minor；「有做但紀錄不完整」可以是 obs。
單元結果＝該單元所有發現中最嚴重的等級；同一單元累計 3 個以上次要缺失會升級為重大缺失（系統性失效）——這由遊戲引擎處理，內容不用管。

## 檔案
每個單元一個檔：`audit-game/js/data/pNN.js`（小寫 p，例如 `p05.js`）。內容是一個 `AUDIT.processes.push({...});`，純 JS 物件（不要用 require/export）。
單元的 `id`、必須涵蓋的要求事項（`covers`）已定義在 `js/data/core.js` 的 `AUDIT.plan`，**不可增減**。

```js
AUDIT.processes.push({
  id: "P05",
  role: "行銷部經理 Vivian 的代理人",        // 玩家在本單元的身分
  scene: "行銷部辦公區，牆上貼著雙 11 活動時程，桌上有會員註冊頁的設計稿。", // 一句場景描述
  intro: [                                     // 開場對話 3–5 句
    { who: "allan", e: "smile", text: "…" },   // 表情 e：allan 可用 smile/laugh/think/confused/surprised/point/wink/talk
    { who: "arale", e: "excited", text: "…" }  //          arale 可用 laugh/think/surprised/confused/talk/sad/thumb/excited
  ],
  steps: [ /* 6–9 題互動，見下方題型 */ ],
  outro: [ { who: "allan", e: "smile", text: "這個流程我看到這裡，來整理一下稽核發現。" } ]
});
```

## 題型（每個單元至少用 3 種；6–9 題；所有 covers 的要求事項都要被某題的 `refs` 真正測到）
所有題目共同欄位：
- `refs`: 這題測的要求事項編號陣列（必須在本單元 covers 內）
- `ask`: Allan 說的話（提問或要求出示證據）。口語、具體、像現場稽核。
- `context`（選填）：旁白／情境補充（玩家看到的現況描述）
- `exhibit`（選填）：畫面上出示的文件／畫面 `{ title: "會員註冊頁（現行版）", lines: ["□ 我同意…", "…"] }`
- `hint`: 阿拉蕾的提示（不直接講答案，但點出稽核員在意什麼、標準要求的關鍵字）

### 1. `choice` 單選（玩家選擇怎麼回答／出示什麼）
```js
{ type: "choice", refs: ["A.1.2.5"], ask: "…", hint: "…",
  options: [
    { text: "玩家的回答或動作", grade: "ok", reply: "Allan 的反應" },
    { text: "…", grade: "minor", ref: "A.1.2.5",       // ref 選填：這個發現歸屬的條款（預設 refs[0]）
      reply: "Allan 的反應（指出問題）",
      finding: "稽核發現陳述：寫事實＋證據，像正式報告。例：抽查 2026/10 新註冊會員 10 筆，其中 4 筆查無同意紀錄（時間、版本），未能證明已取得同意。",
      fix: "矯正方向（一兩句）" },
    // 引導式追問：選了這個選項後 Allan 繼續追問（只能一層）。有 followup 的選項不寫 grade/reply。
    { text: "…", followup: { ask: "Allan 追問…", options: [ {text, grade, reply, finding?, fix?}, … ] } }
  ] }
```
3–4 個選項，至少一個 ok，選項等級要有層次（例：ok / obs 或 ofi / minor / major）。選項不要一眼看出哪個對：錯的選項要像真實公司常見的作法與說詞。

### 2. `multi` 複選／文件找碴（勾出所有該勾的）
```js
{ type: "multi", refs: ["A.1.3.3", "A.1.3.4"], ask: "稽核前自我檢查：這份隱私權聲明缺了哪些必要內容？全部勾出來。", hint: "…",
  mode: "check",                    // "check"＝勾選清單；"doc"＝文件逐行找碴（搭配 exhibit 風格顯示）
  items: [ { text: "…", correct: true, why: "為什麼該勾／不該勾（一句）" }, … ],   // 4–8 項，correct:true 是應該勾的
  levels: { obs: 1, minor: 2, major: 4 },   // 錯幾項（漏勾＋誤勾）就判哪一級；鍵可用 ofi/obs/minor/major，至少一個
  findings: { obs: "…", minor: "…", major: "…" },  // 各等級的稽核發現陳述（引擎會自動附上錯的項目）
  fix: "矯正方向" }
```

### 3. `match` 拖拉配對（把項目拖到正確的分類）
```js
{ type: "match", refs: ["4.1"], ask: "請把這些處理活動放到正確的角色。", hint: "…",
  buckets: [ { id: "c", label: "PII 控制者" }, { id: "p", label: "PII 處理者" } ],   // 2–4 個
  items: [ { text: "艾倫購會員註冊", bucket: "c", why: "艾倫普拉斯自己決定目的與方式" }, … ],    // 4–8 項
  levels: { obs: 1, minor: 2, major: 4 }, findings: {…}, fix: "…" }
```

### 4. `order` 排序（拖拉排出正確順序）
```js
{ type: "order", refs: ["A.3.12"], ask: "個資外洩了！請排出正確的應變順序。", hint: "…",
  items: ["第一步…", "第二步…", "…"],   // 依正確順序寫，4–7 項；引擎會打亂
  why: "正確順序的理由說明",
  levels: { obs: 1, minor: 2, major: 4 },   // 錯位的項目數
  findings: {…}, fix: "…" }
```

### 5. `scene` 現場巡檢（情境圖片：畫面上出現辦公室物件，玩家逐一檢視並判斷「有問題／沒問題」）
```js
{ type: "scene", refs: ["A.3.19", "A.3.22"], ask: "我們到辦公區走一圈吧。", context: "稽核員還有 3 分鐘到，先把現場巡一遍！", hint: "…",
  spots: [    // 5–8 個物件；prop 只能用：monitor laptop sticky papers cabinet printer whiteboard usb bin shredder door rack phone badge poster safe camera tape box tablet
    { prop: "monitor", label: "小陳的螢幕", look: "人離開座位，螢幕停在會員資料查詢畫面，沒有鎖定。", issue: true, ref: "A.3.19", why: "螢幕淨空：離開座位應鎖定螢幕。" },
    { prop: "cabinet", label: "檔案櫃", look: "上鎖，鑰匙由主管保管，有借閱登記。", issue: false, why: "符合。" }
  ],
  levels: { obs: 1, minor: 2, major: 4 },   // 判斷錯誤的物件數（有問題沒抓到＋沒問題卻誤判）
  findings: {…}, fix: "…" }
```

## 品質要求
- 內容必須依 ISO/IEC 27701:2025 **原文**（`/tmp/claude-0/s/389649269156/scratchpad/std.txt`，左英右中；第 4–10 章約 450–1070 行、附錄 A 約 1087–1765 行、附錄 B 指引約 1767–4575 行）。條號與要求不可寫錯、不可編造。附錄 B 是指引（宜 should），附錄 A 與第 4–10 章是要求（應 shall）；finding 要引用「要求」而不是把指引當要求。
- 已知：附錄 A 共 78 項（A.1 控制者 31、A.2 處理者 18、A.3 共通安全 29）；6.1.3 c) 資訊安全方案宜涵蓋 15 項；SoA 四要素；9.3.2 管審輸入 a)–e)。
- 台灣法規（個資法）可提，但不確定的條號、時限、罰則不要寫死。
- 每個 covers 內的要求事項都要有題目「實質」測到（題目內容真的在考那一條），不能只是掛編號。一題可測 1–4 條。
- finding 寫法像正式稽核報告：客觀事實＋抽樣證據（日期、筆數、文件名稱、版本），不寫情緒字眼。fix 是矯正方向。
- 台詞口語、生動、台灣用語；ask 一題 30–120 字；選項 15–70 字。
- 不要使用 HTML 標籤或 Markdown。字串用雙引號，內文引號用「」。
- 寫完執行 `node audit-game/tools/validate.js PNN`（可一次給多個單元編號）直到沒有 ERROR。
