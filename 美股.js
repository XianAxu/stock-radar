// 首頁大盤卡片下面的「昨晚美股」：4 張小卡（費半、那斯達克、S&P 500、道瓊），點了跳出大圖
// 資料：data-us.js（美股.py，Yahoo 財經）
// 用到 工具.js 的：號、色、逗、兩位小數、月日、短日期；chart.js 的：走勢路徑、走勢滑過
// 這個檔案最上層的名字都用「美股」開頭，避免跟其他檔案撞名

const 美股區間們 = { "1 個月": 22, "3 個月": 65, "6 個月": 130, "1 年": Infinity };   // 1 個月大約 22 個交易日
let 美股目前指數 = 0;          // 大圖現在看第幾個指數（美股資料.指數們 的位置）
let 美股目前區間 = "3 個月";

// 某個指數第 i 天的文字：收盤、比前一天漲跌幾點、幾 %
function 美股當天(值們, i) {
  const 收 = 值們[i];
  // 往前找最近一個有數字的日子（某個指數偶爾某天沒資料）
  let j = i - 1;
  while (j >= 0 && 值們[j] == null) j--;
  const 前 = j >= 0 ? 值們[j] : null;
  const 差 = 收 != null && 前 != null ? 收 - 前 : null;
  return {
    日期: 短日期(美股資料.日期們[i]),
    收: 收 != null ? 兩位小數(收) : "—",
    差,
    幅: 差 != null ? (差 / 前) * 100 : null,
  };
}

// 漲跌的文字：▲ 123.45 點（+1.23%）
function 美股漲跌文字(當天) {
  if (當天.差 == null) return "";
  const 箭頭 = 當天.差 > 0 ? "▲" : 當天.差 < 0 ? "▼" : "";
  return `<b class="${色(當天.差)}">${箭頭} ${兩位小數(Math.abs(當天.差))} 點（${號(當天.幅)}%）</b>`;
}

// 小卡上的迷你走勢線：最近 1 個月，寬 100、高 30 的座標，實際大小由 CSS 決定
function 美股小線(值們) {
  const 近 = 值們.slice(-美股區間們["1 個月"]).filter((v) => v != null);
  if (近.length < 2) return "";
  const 最高 = Math.max(...近), 最低 = Math.min(...近), 範圍 = 最高 - 最低 || 1;
  const 點們 = 近.map((v, i) => `${((i / (近.length - 1)) * 100).toFixed(1)},${(28 - ((v - 最低) / 範圍) * 26).toFixed(1)}`).join(" ");
  const 顏色 = 近.at(-1) > 近[0] ? "up" : 近.at(-1) < 近[0] ? "down" : "flat";
  return `<svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
    <polyline class="spark-${顏色}" points="${點們}" vector-effect="non-scaling-stroke"/>
  </svg>`;
}

// ===== 1. 首頁的 4 張小卡 =====
function 美股畫小卡() {
  const 區 = document.getElementById("us-market");
  if (typeof 美股資料 === "undefined" || !美股資料.日期們?.length) {
    區.hidden = true;   // 沒有資料（檔案沒載入）就整塊不顯示
    return;
  }
  const 最後 = 美股資料.日期們.length - 1;
  const 卡片們 = 美股資料.指數們.map((指數, k) => {
    const 當天 = 美股當天(指數.收盤們, 最後);
    // 左邊色帶：漲紅跌綠，漲跌越多顏色越明顯（3% 以上最明顯）
    const 強度 = Math.min(1, Math.abs(當天.幅 ?? 0) / 3);
    const rgb = 當天.差 > 0 ? "var(--buy-rgb)" : 當天.差 < 0 ? "var(--sell-rgb)" : "var(--muted-rgb)";
    const 樣式 = `border-left-color: rgba(${rgb}, ${(0.4 + 強度 * 0.6).toFixed(2)}); background-image: linear-gradient(90deg, rgba(${rgb}, ${(0.04 + 強度 * 0.1).toFixed(2)}), transparent 70%)`;
    return `
      <button class="us-card" data-us-index="${k}" style="${樣式}" aria-label="${指數.名稱}，點開看走勢圖">
        <span class="us-name">${指數.名稱}</span>
        <span class="us-value">${當天.收}</span>
        <span class="us-change ${色(當天.差)}">${當天.幅 == null ? "" : `${號(當天.幅)}%`}</span>
        ${美股小線(指數.收盤們)}
      </button>`;
  }).join("");

  區.innerHTML = `
    <div class="us-head">
      <h3>昨晚美股</h3>
      <span>${短日期(美股資料.美股日期)} 美國收盤・點卡片看走勢</span>
    </div>
    <div class="us-cards">${卡片們}</div>`;
}

// ===== 2. 點開後的大圖視窗 =====
function 美股畫大圖() {
  const 指數 = 美股資料.指數們[美股目前指數];
  const 全部值們 = 指數.收盤們;
  const 天數 = Math.min(美股資料.日期們.length, 美股區間們[美股目前區間]);
  const 位移 = 全部值們.length - 天數;
  const 日期們 = 美股資料.日期們.slice(-天數);
  const 值們 = 全部值們.slice(-天數);
  const 今天 = 美股當天(全部值們, 全部值們.length - 1);

  // 區間漲跌：最後一天比第一天
  const 有值 = 值們.filter((v) => v != null);
  const 第一 = 有值[0], 最後 = 有值.at(-1);
  const 區間幅 = (最後 / 第一 - 1) * 100;

  // 折線：最高在上、最低在下（尺寸跟首頁大盤卡片的手機版一樣，SVG 會縮放到視窗寬度）
  const 尺 = { 寬: 600, 右邊留白: 80, 上: 14, 下: 230, 高: 252 };
  const 圖寬 = 尺.寬 - 尺.右邊留白;
  const 間隔 = 圖寬 / 天數;
  const X = (i) => 間隔 * (i + 0.5);
  const 最高 = Math.max(...有值), 最低 = Math.min(...有值);
  const 範圍 = 最高 - 最低 || 1;
  const Y = (v) => 尺.下 - ((v - 最低) / 範圍) * (尺.下 - 尺.上);
  const 線 = 走勢路徑(值們, X, Y);
  const 首 = 值們.findIndex((v) => v != null);
  const 面積 = `${線} L${X(天數 - 1).toFixed(1)},${尺.下} L${X(首).toFixed(1)},${尺.下} Z`;
  // 底下標 3 個日期：第一天、中間、最後一天
  const 日期標 = [0, Math.floor((天數 - 1) / 2), 天數 - 1]
    .map((i, k) => `<text class="chart-date" x="${X(i).toFixed(1)}" y="${尺.高 - 2}" text-anchor="${["start", "middle", "end"][k]}">${天數 > 70 ? 日期們[i].slice(0, 7).replace("-", "/") : 月日(日期們[i])}</text>`)
    .join("");

  document.getElementById("us-detail").innerHTML = `
    <div class="dialog-head">
      <div>
        <div class="dialog-title">美股指數</div>
        <div class="tile-sub">資料來源：Yahoo 財經・日期是美國當地日期</div>
      </div>
      <button class="dialog-close" aria-label="關閉">✕</button>
    </div>
    <div class="etf-sub chart-tabs us-index-tabs">
      ${美股資料.指數們.map((g, k) => `<button data-us-pick="${k}" class="${k === 美股目前指數 ? "active" : ""}">${g.名稱}</button>`).join("")}
    </div>
    <div class="taiex-main us-main">
      <span class="taiex-value">${今天.收}</span>
      <span class="taiex-change">${美股漲跌文字(今天)}</span>
      <span class="taiex-date">${今天.日期} 收盤</span>
    </div>
    <div class="us-tools">
      <div class="etf-sub chart-tabs us-range-tabs">
        ${Object.keys(美股區間們).map((名) => `<button data-us-range="${名}" class="${名 === 美股目前區間 ? "active" : ""}">${名}</button>`).join("")}
      </div>
      <button class="chart-zoom-btn" data-us-zoom title="放大看 K 線、技術指標、畫線">⤢ 放大・K 線</button>
    </div>
    <div class="chart-info us-info"></div>
    <svg class="chart us-chart" viewBox="0 0 ${尺.寬} ${尺.高}" role="img" aria-label="${指數.名稱}近 ${天數} 個交易日走勢">
      <defs>
        <linearGradient id="us-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color: var(--accent)" stop-opacity="0.22"/>
          <stop offset="1" style="stop-color: var(--accent)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <line class="chart-grid" x1="0" x2="${圖寬}" y1="${Y(最高)}" y2="${Y(最高)}"/>
      <line class="chart-grid" x1="0" x2="${圖寬}" y1="${Y(最低)}" y2="${Y(最低)}"/>
      <text class="chart-label" x="${圖寬 + 6}" y="${Y(最高) + 4}">${逗(Math.round(最高))}</text>
      <text class="chart-label" x="${圖寬 + 6}" y="${Y(最低) + 4}">${逗(Math.round(最低))}</text>
      <path class="us-area" d="${面積}"/>
      <path class="chart-line" d="${線}"/>
      ${日期標}
      <line class="chart-cross" y1="${尺.上}" y2="${尺.下}" visibility="hidden"/>
      <circle class="chart-dot" r="4" visibility="hidden"/>
      <rect class="chart-touch" x="0" y="0" width="${圖寬}" height="${尺.高}"/>
    </svg>
    <p class="note us-note">美股在台灣時間清晨 4～5 點收盤，台股開盤前就知道結果，常常影響當天台股（尤其費城半導體跟半導體族群）。美國的假日跟台灣不一樣，所以日期不一定對得上台股。</p>`;

  // 滑過（手機用手指拖）時，上面那行顯示那一天的收盤；離開時顯示區間漲跌、最高、最低
  const 視窗 = document.getElementById("us-dialog");
  const 資訊 = 視窗.querySelector(".us-info");
  走勢滑過(視窗.querySelector(".us-chart"), {
    寬: 尺.寬, 天數, 間隔, X, Y, 值們,
    寫文字: (i) => {
      if (i == null) {
        資訊.innerHTML = `<span>近 ${天數} 個交易日 <b class="${色(區間幅)}">${號(區間幅)}%</b></span><span>最高 <b>${兩位小數(最高)}</b></span><span>最低 <b>${兩位小數(最低)}</b></span>`;
        return;
      }
      const 當天 = 美股當天(全部值們, i + 位移);
      資訊.innerHTML = `<span class="chart-day">${當天.日期}</span><span><b>${當天.收}</b></span><span>${美股漲跌文字(當天)}</span>`;
    },
  });
}

// 放大：把這個指數的開高低收、成交量交給 走勢放大.js（舊的 data-us.js 沒有開高低，就只畫折線）
function 美股放大(第幾個) {
  const 指數 = 美股資料.指數們[第幾個];
  const 空 = 美股資料.日期們.map(() => null);
  // 成交量很大（幾十億股），換成「百萬股」比較好讀
  const 量們 = (指數.量們 || 空).map((v) => (v == null ? null : Math.round(v / 1e6)));
  放大打開(指數.代號, {
    名稱: 指數.名稱, 副標: "美股 K 線・技術指標・畫線・美國當地日期",
    日期們: 美股資料.日期們, 收們: 指數.收盤們, 開們: 指數.開們 || 空, 高們: 指數.高們 || 空, 低們: 指數.低們 || 空,
    量們, 量名: "成交量", 量單位: "百萬股",
  });
}

function 美股打開(第幾個) {
  美股目前指數 = 第幾個;
  美股畫大圖();
  document.getElementById("us-dialog").showModal();
}

// 點小卡 → 打開大圖
document.getElementById("us-market").addEventListener("click", (事件) => {
  const 卡 = 事件.target.closest("[data-us-index]");
  if (卡) 美股打開(Number(卡.dataset.usIndex));
});

// 視窗裡：切換指數、切換區間、按 ✕ 或點外面暗色區域關閉
document.getElementById("us-dialog").addEventListener("click", (事件) => {
  const 視窗 = 事件.currentTarget;
  if (事件.target === 視窗 || 事件.target.closest(".dialog-close")) { 視窗.close(); return; }
  if (事件.target.closest("[data-us-zoom]")) { 美股放大(美股目前指數); return; }
  const 指數 = 事件.target.closest("[data-us-pick]");
  const 區間 = 事件.target.closest("[data-us-range]");
  if (指數) 美股目前指數 = Number(指數.dataset.usPick);
  if (區間) 美股目前區間 = 區間.dataset.usRange;
  if (指數 || 區間) 美股畫大圖();
});

美股畫小卡();
