// 資料健康檢查：比對每份資料的日期跟「現在應該要有的日期」，看自動更新有沒有失敗
// 標題列的日期旁邊會有一個燈號，點了可以看每份資料的狀況；落後太多會在最上面跳出提醒
// 這個檔案最上層的名字都用「健康」開頭，避免跟其他檔案撞名
//
// 測試用：網址後面加 ?now=2026-12-10T20:00 可以假裝現在是那個時間（台灣時間）

// ===== 1. 每份資料什麼時候該更新 =====
// 頻率：每日（交易日）或每週；更新時間：過了這個時間（台灣時間）才算「今天的資料應該出來了」
// 每日的時間比排程晚約 2 小時，因為 GitHub 的排程常常會延遲
const 健康來源們 = [
  { 名稱: "三大法人", 日期: 雷達資料.日期, 頻率: "每日", 更新時間: "19:30", 排程: "update.yml（每個交易日 17:30）" },
  { 名稱: "法人連續買賣超", 日期: 連續資料.日期, 頻率: "每日", 更新時間: "19:30", 排程: "update.yml（每個交易日 17:30）" },
  { 名稱: "強弱勢量能", 日期: 量能資料.日期, 頻率: "每日", 更新時間: "19:30", 排程: "update.yml（每個交易日 17:30）" },
  { 名稱: "族群輪動", 日期: 族群資料.日期, 頻率: "每日", 更新時間: "19:30", 排程: "update.yml（每個交易日 17:30）" },
  { 名稱: "大盤", 日期: 大盤資料.日期, 頻率: "每日", 更新時間: "19:30", 排程: "update.yml（每個交易日 17:30）" },
  { 名稱: "本週回顧", 日期: 週資料.日期, 頻率: "每日", 更新時間: "19:30", 排程: "update.yml（每個交易日 17:30）" },
  { 名稱: "均線", 日期: 均線資料.日期, 頻率: "每日", 更新時間: "19:30", 排程: "update.yml（每個交易日 17:30）" },
  { 名稱: "本益比、殖利率", 日期: 估值資料.日期, 頻率: "每日", 更新時間: "19:30", 排程: "update.yml（每個交易日 17:30）" },
  // 月營收：日期是「哪一天抓的」，每個交易日都會重抓最新一個月，所以跟每日資料一樣檢查
  { 名稱: "月營收", 日期: 營收資料.日期, 頻率: "每日", 更新時間: "19:30", 排程: "update.yml（每個交易日 17:30）" },
  // 融資融券 22:30 才跑，當天晚上不一定來得及，所以「隔天」才要求要有前一個交易日的資料
  { 名稱: "融資融券", 日期: 融資資料.日期, 頻率: "每日", 更新時間: "24:00", 排程: "margin.yml（每個交易日 22:30）" },
  // 大戶持股：資料日期是每週五，週六早上 10:00 才抓，給到中午
  { 名稱: "大戶持股", 日期: 大戶資料.日期, 頻率: "每週", 更新時間: "12:00", 排程: "weekly.yml（每週六 10:00）" },
];

// ===== 2. 日期小工具 =====
// 都用「台灣時間的日曆日期」來算：把時間加 8 小時，再用 UTC 的方法讀年月日，就不會受電腦時區影響
function 健康現在() {
  const 測試 = new URLSearchParams(location.search).get("now");
  if (測試) return new Date(測試 + "+08:00");   // 測試用的時間當作台灣時間
  return new Date();
}
function 健康台灣日(時間) {
  const t = new Date(時間.getTime() + 8 * 3600 * 1000);
  return { 日期: t.toISOString().slice(0, 10), 分鐘: t.getUTCHours() * 60 + t.getUTCMinutes(), 星期: t.getUTCDay() };
}
function 健康加天(日期字串, 天數) {
  const d = new Date(日期字串 + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + 天數);
  return d.toISOString().slice(0, 10);
}
const 健康星期 = (日期字串) => new Date(日期字串 + "T00:00:00Z").getUTCDay();   // 0 = 週日、6 = 週六
const 健康是平日 = (日期字串) => 健康星期(日期字串) >= 1 && 健康星期(日期字串) <= 5;
// 證交所公布的休市日（data-holidays.js，休市日.py 每週更新）；檔案載入失敗就當作沒有休市日
const 健康休市日 = new Set(typeof 休市資料 !== "undefined" ? 休市資料.日期們 : []);
// 交易日 = 平日，而且不是休市日（國定假日、春節…）
const 健康是交易日 = (日期字串) => 健康是平日(日期字串) && !健康休市日.has(日期字串);
const 健康分鐘 = (時間字串) => { const [時, 分] = 時間字串.split(":").map(Number); return 時 * 60 + 分; };
function 健康時間文字() {
  const { 日期, 分鐘 } = 健康台灣日(健康現在());
  const 兩位 = (n) => String(n).padStart(2, "0");
  return `${日期} ${兩位(Math.floor(分鐘 / 60))}:${兩位(分鐘 % 60)}`;
}
const 健康短日期 =(日期字串) => 日期字串.slice(5).replace("-", "/");

// ===== 3. 算出「現在應該要有哪一天的資料」 =====
function 健康應有日期(來源) {
  const 現在 = 健康台灣日(健康現在());
  if (來源.頻率 === "每週") {
    // 找最近的週五（今天是週五就是今天）。週五的資料要到隔天週六中午才會抓好，
    // 所以「今天就是週五」或「週六中午以前」都還輪不到它，要再往前一週
    let 天 = 現在.日期;
    while (健康星期(天) !== 5) 天 = 健康加天(天, -1);
    const 還沒抓 = 現在.星期 === 5 || (現在.星期 === 6 && 現在.分鐘 < 健康分鐘(來源.更新時間));
    return 還沒抓 ? 健康加天(天, -7) : 天;
  }
  // 每日：今天是交易日而且過了更新時間，就應該有今天的；否則往前找上一個交易日
  let 天 = 現在.日期;
  if (!(健康是交易日(天) && 現在.分鐘 >= 健康分鐘(來源.更新時間))) {
    天 = 健康加天(天, -1);
    while (!健康是交易日(天)) 天 = 健康加天(天, -1);
  }
  return 天;
}

// 資料日期到應有日期之間，差了幾個交易日（每週的資料就算差幾週）
// 休市日會跳過；但颱風假這種臨時休市，證交所不會事先公布，還是會被算成交易日
function 健康落後(來源) {
  const 應有 = 健康應有日期(來源);
  if (來源.日期 >= 應有) return { 應有, 落後: 0 };
  if (來源.頻率 === "每週") {
    const 天數 = (new Date(應有) - new Date(來源.日期)) / 86400000;
    return { 應有, 落後: Math.round(天數 / 7) };
  }
  let 落後 = 0;
  for (let 天 = 健康加天(來源.日期, 1); 天 <= 應有; 天 = 健康加天(天, 1)) {
    if (健康是交易日(天)) 落後++;
  }
  return { 應有, 落後 };
}

// 狀態：正常、略晚（每日的落後 1 天，可能是颱風假或排程延遲）、落後（很可能自動更新失敗了）
function 健康狀態(來源, 落後) {
  if (落後 === 0) return { 等級: "ok", 文字: "正常" };
  if (來源.頻率 === "每日" && 落後 === 1) return { 等級: "late", 文字: "晚 1 個交易日" };
  return { 等級: "stale", 文字: 來源.頻率 === "每週" ? `落後 ${落後} 週` : `落後 ${落後} 個交易日` };
}

const 健康結果 = 健康來源們.map((來源) => {
  const { 應有, 落後 } = 健康落後(來源);
  return { ...來源, 應有, 落後, ...健康狀態(來源, 落後) };
});

// ===== 4. 畫面：燈號、提醒橫幅、詳情視窗 =====
const 健康最差 = 健康結果.some((r) => r.等級 === "stale") ? "stale" : 健康結果.some((r) => r.等級 === "late") ? "late" : "ok";
const 健康燈號 = document.getElementById("health-btn");
健康燈號.className = `health-btn ${健康最差}`;
健康燈號.title = { ok: "資料都是最新的", late: "有資料晚了一點，點我看詳情", stale: "有資料沒有更新，點我看詳情" }[健康最差];

// 只有「落後」才跳橫幅；「晚 1 天」常常只是排程延遲，用燈號提示就好，避免一直吵
const 健康落後們 = 健康結果.filter((r) => r.等級 === "stale");
if (健康落後們.length) {
  const 橫幅 = document.getElementById("health-banner");
  // 同一天停住的合併成一句，例如「4 項資料停在 12/04」，避免橫幅太長；名稱在詳情裡看
  const 依日期 = {};
  健康落後們.forEach((r) => (依日期[r.日期] ??= []).push(r.名稱));
  const 句子 = Object.entries(依日期)
    .map(([日期, 名稱們]) => `${名稱們.length === 1 ? 名稱們[0] : `${名稱們.length} 項資料`}停在 ${健康短日期(日期)}`)
    .join("、");
  橫幅.innerHTML = `⚠ ${句子}，自動更新可能失敗了。<button class="health-link">看詳情</button>`;
  橫幅.hidden = false;
  橫幅.querySelector(".health-link").onclick = 健康打開;
}

function 健康打開() {
  const 列 = 健康結果.map((r) => `
    <li class="health-row ${r.等級}">
      <div>
        <div class="name">${r.名稱}</div>
        <div class="detail">${r.頻率}更新・${r.排程}</div>
      </div>
      <div class="health-dates">
        <b>${r.日期}</b>
        <small>${r.落後 ? `應該要有 ${r.應有}` : "最新"}</small>
      </div>
      <span class="health-state">${r.文字}</span>
    </li>`).join("");

  document.getElementById("health-detail").innerHTML = `
    <div class="dialog-head">
      <div class="dialog-title">資料健康檢查</div>
      <button class="dialog-close" aria-label="關閉">✕</button>
    </div>
    <ol class="health-list">${列}</ol>
    <div class="health-help">
      <p><b>晚 1 個交易日</b>：通常是 GitHub 排程延遲，或是颱風假這種臨時休市，可以先不用管。</p>
      <p><b>落後</b>：很可能是自動更新失敗了。到 GitHub 儲存庫的 <b>Actions</b> 分頁，找到對應的排程，看有沒有紅色 ✕，點進去看錯誤訊息；修好後可以按 <b>Run workflow</b> 手動重跑。</p>
      <p class="detail">檢查時間（台灣）：${健康時間文字()}・${健康休市說明()}</p>
    </div>`;

  const 視窗 = document.getElementById("health-dialog");
  視窗.showModal();
  視窗.querySelector(".dialog-close").onclick = () => 視窗.close();
}

// 休市日的資料涵蓋哪幾年，還有下一個休市日（讓使用者知道網頁有把假日算進去）
function 健康休市說明() {
  if (!健康休市日.size) return "沒有休市日資料，只跳過週六日";
  const 今天 = 健康台灣日(健康現在()).日期;
  const 下一個 = 休市資料.日期們.find((d) => d >= 今天 && 健康是平日(d));
  return `已排除 ${休市資料.年份們.join("、")} 年的休市日${下一個 ? `（下一個平日休市：${健康短日期(下一個)}）` : ""}`;
}

健康燈號.onclick = 健康打開;
// 點視窗外面的暗色區域也可以關掉
document.getElementById("health-dialog").addEventListener("click", (事件) => {
  if (事件.target.id === "health-dialog") 事件.target.close();
});
