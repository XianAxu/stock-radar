// 首頁的大盤卡片：今天加權（櫃買）指數多少點、漲跌多少，加上近 1 個月～1 年的走勢線
//   「⤢ 放大」打開 走勢放大.js 的大圖（K 線、技術指標、畫線），資料直接用 大盤資料 的開高低收、成交金額
// 資料：data-index.js（大盤.py）
// 用到 工具.js 的：號、色、逗、兩位小數、短日期；chart.js 的：走勢路徑（把數字變成 SVG 折線）、走勢滑過（滑過看數字）
// 這個檔案最上層的名字都用「大盤」開頭，避免跟其他檔案撞名

const 大盤指數們 = { 加權: "加權指數", 櫃買: "櫃買指數" };
const 大盤區間們 = { "1 個月": 22, "3 個月": 65, "1 年": Infinity };   // 1 個月大約 22 個交易日
let 大盤目前指數 = "加權";
let 大盤目前區間 = "1 個月";

// 圖的尺寸（SVG 座標）：SVG 會等比例縮放到跟卡片一樣寬
//   電腦：座標寬度 = 卡片實際寬度（1:1），圖不會被放大到太高、字也不會變大
//   手機：固定 600（跟個股走勢圖一樣），手機版 CSS 會把圖裡的字放大
const 大盤尺寸 = { 寬: 600, 右邊留白: 80, 上: 14, 下: 150, 高: 172 };

// 某一天的文字：指數、比前一天漲跌幾點、幾 %
function 大盤當天(日期們, 值們, i) {
  const 收 = 值們[i], 前 = 值們[i - 1];
  const 漲跌 = 收 != null && 前 != null
    ? `<b class="${色(收 - 前)}">${收 - 前 > 0 ? "▲" : 收 - 前 < 0 ? "▼" : ""} ${兩位小數(Math.abs(收 - 前))} 點（${號((收 / 前 - 1) * 100)}%）</b>`
    : "";
  return { 日期: 短日期(日期們[i]), 收: 收 != null ? 兩位小數(收) : "—", 漲跌 };
}

function 大盤畫() {
  const 區 = document.getElementById("taiex");
  if (typeof 大盤資料 === "undefined" || !大盤資料.日期們?.length) {
    區.hidden = true;   // 沒有大盤資料就整塊不顯示
    return;
  }

  大盤尺寸.寬 = Math.max(600, 區.clientWidth - 32);   // 32 = 卡片左右的內距
  大盤尺寸.右邊留白 = 大盤尺寸.寬 > 600 ? 60 : 80;

  // 只取選的區間（最後 N 天）
  const 天數 = Math.min(大盤資料.日期們.length, 大盤區間們[大盤目前區間]);
  const 日期們 = 大盤資料.日期們.slice(-天數);
  const 值們 = 大盤資料[大盤目前指數].slice(-天數);
  // 漲跌要跟「區間前一天」比，所以第一天的漲跌從完整資料拿
  const 全部值們 = 大盤資料[大盤目前指數];
  const 位移 = 全部值們.length - 天數;
  const 今天 = 大盤當天(大盤資料.日期們, 全部值們, 全部值們.length - 1);

  // 區間漲跌：最後一天比第一天
  const 第一 = 值們.find((v) => v != null), 最後 = 值們.at(-1);
  const 區間幅 = 第一 && 最後 ? (最後 / 第一 - 1) * 100 : null;

  // 折線：最高在上、最低在下
  const 尺 = 大盤尺寸;
  const 圖寬 = 尺.寬 - 尺.右邊留白;
  const 間隔 = 圖寬 / 天數;
  const X = (i) => 間隔 * (i + 0.5);
  const 有值 = 值們.filter((v) => v != null);
  const 最高 = Math.max(...有值), 最低 = Math.min(...有值);
  const 範圍 = 最高 - 最低 || 1;
  const Y = (v) => 尺.下 - ((v - 最低) / 範圍) * (尺.下 - 尺.上);
  const 線 = 走勢路徑(值們, X, Y);
  const 首 = 值們.findIndex((v) => v != null);
  const 面積 = `${線} L${X(天數 - 1).toFixed(1)},${尺.下} L${X(首).toFixed(1)},${尺.下} Z`;
  // 日期刻度：平均挑 5 個（頭、尾，中間 3 個），第一個靠左、最後一個靠右、中間置中
  const 刻度數 = Math.min(5, 天數);
  const 日期位置們 = [...new Set(Array.from({ length: 刻度數 }, (_, k) => Math.round((k * (天數 - 1)) / Math.max(1, 刻度數 - 1))))];
  const 日期標 = 日期位置們
    .map((i, k) => {
      const 靠 = k === 0 ? "start" : k === 日期位置們.length - 1 ? "end" : "middle";
      return `<text class="chart-date" x="${X(i).toFixed(1)}" y="${尺.高 - 2}" text-anchor="${靠}">${天數 > 70 ? 日期們[i].slice(0, 7).replace("-", "/") : 月日(日期們[i])}</text>`;
    })
    .join("");
  // 價位刻度：最高、最低之間再加 2 條淡淡的格線（1/3、2/3 的位置）
  const 價位們 = [最低 + 範圍 / 3, 最低 + (範圍 * 2) / 3];
  const 價位線 = 價位們
    .map((v) => `<line class="chart-grid taiex-grid-mid" x1="0" x2="${圖寬}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/>
      <text class="chart-label" x="${圖寬 + 6}" y="${(Y(v) + 4).toFixed(1)}">${逗(Math.round(v))}</text>`)
    .join("");

  區.innerHTML = `
    <div class="board-head">
      <div class="mini-tabs chart-tabs">
        ${Object.entries(大盤指數們).map(([鍵, 名]) => `<button data-taiex-index="${鍵}" class="${鍵 === 大盤目前指數 ? "active" : ""}">${名}</button>`).join("")}
      </div>
      <div class="taiex-tools">
        <div class="mini-tabs chart-tabs">
          ${Object.keys(大盤區間們).map((名) => `<button data-taiex-range="${名}" class="${名 === 大盤目前區間 ? "active" : ""}">${名}</button>`).join("")}
        </div>
        <button class="chart-zoom-btn" data-taiex-zoom title="放大看 K 線、技術指標、畫線">⤢ 放大</button>
      </div>
    </div>
    <div class="taiex-main">
      <span class="taiex-value">${今天.收}</span>
      <span class="taiex-change">${今天.漲跌}</span>
      <span class="taiex-date">${今天.日期} 收盤</span>
    </div>
    <div class="chart-info taiex-info"></div>
    <svg class="chart taiex-chart" viewBox="0 0 ${尺.寬} ${尺.高}" role="img" aria-label="${大盤指數們[大盤目前指數]}近 ${天數} 個交易日走勢">
      <defs>
        <linearGradient id="taiex-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color: var(--accent)" stop-opacity="0.22"/>
          <stop offset="1" style="stop-color: var(--accent)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <line class="chart-grid" x1="0" x2="${圖寬}" y1="${Y(最高)}" y2="${Y(最高)}"/>
      <line class="chart-grid" x1="0" x2="${圖寬}" y1="${Y(最低)}" y2="${Y(最低)}"/>
      <text class="chart-label" x="${圖寬 + 6}" y="${Y(最高) + 4}">${逗(Math.round(最高))}</text>
      <text class="chart-label" x="${圖寬 + 6}" y="${Y(最低) + 4}">${逗(Math.round(最低))}</text>
      ${價位線}
      <path class="taiex-area" d="${面積}"/>
      <path class="chart-line" d="${線}"/>
      ${日期標}
      <line class="chart-cross" y1="${尺.上}" y2="${尺.下}" visibility="hidden"/>
      <circle class="chart-dot" r="4" visibility="hidden"/>
      <rect class="chart-touch" x="0" y="0" width="${圖寬}" height="${尺.高}"/>
    </svg>`;

  // 滑過（手機用手指拖）時，上面那行顯示那一天的指數；離開時顯示區間漲跌
  const 資訊 = 區.querySelector(".taiex-info");
  走勢滑過(區.querySelector("svg"), {
    寬: 尺.寬, 天數, 間隔, X, Y, 值們,
    寫文字: (i) => {
      if (i == null) {
        資訊.innerHTML = 區間幅 == null ? "" :
          `<span>近 ${天數} 個交易日 <b class="${色(區間幅)}">${號(區間幅)}%</b></span><span>最高 <b>${兩位小數(最高)}</b></span><span>最低 <b>${兩位小數(最低)}</b></span>`;
        return;
      }
      const 當天 = 大盤當天(大盤資料.日期們, 全部值們, i + 位移);
      資訊.innerHTML = `<span class="chart-day">${當天.日期}</span><span><b>${當天.收}</b></span><span>${當天.漲跌}</span>`;
    },
  });
}

// 放大：把加權（櫃買）的開高低收、成交金額交給 走勢放大.js
function 大盤放大(鍵) {
  const 長 = 大盤資料.日期們.length;
  const 空 = Array(長).fill(null);
  const [開們, 高們, 低們] = 大盤資料.K?.[鍵] || [空, 空, 空];
  放大打開(鍵, {
    名稱: 大盤指數們[鍵], 副標: "大盤 K 線・技術指標・畫線",
    日期們: 大盤資料.日期們, 收們: 大盤資料[鍵], 開們, 高們, 低們,
    量們: 大盤資料.金額?.[鍵] || 空, 量名: "成交金額", 量單位: "億元",
  });
}

// 切換 加權／櫃買、1 個月／3 個月／1 年
document.getElementById("taiex").addEventListener("click", (事件) => {
  if (事件.target.closest("[data-taiex-zoom]")) { 大盤放大(大盤目前指數); return; }
  const 指數 = 事件.target.closest("[data-taiex-index]");
  const 區間 = 事件.target.closest("[data-taiex-range]");
  if (指數) 大盤目前指數 = 指數.dataset.taiexIndex;
  if (區間) 大盤目前區間 = 區間.dataset.taiexRange;
  if (指數 || 區間) 大盤畫();
});

// 視窗大小改變（例如手機轉橫）時重畫，讓圖的比例跟著卡片寬度
let 大盤重畫計時 = null;
window.addEventListener("resize", () => {
  clearTimeout(大盤重畫計時);
  大盤重畫計時 = setTimeout(大盤畫, 200);
});

大盤畫();
