// 首頁的大盤卡片：今天加權（櫃買）指數多少點、漲跌多少，加上近 1～3 個月的走勢線
// 資料：data-index.js（大盤.py）
// 用到 stock.js 的：號、色、逗；chart.js 的：走勢路徑（把數字變成 SVG 折線）
// 這個檔案最上層的名字都用「大盤」開頭，避免跟其他檔案撞名

const 大盤指數們 = { 加權: "加權指數", 櫃買: "櫃買指數" };
const 大盤區間們 = { "1 個月": 22, "3 個月": Infinity };   // 1 個月大約 22 個交易日
let 大盤目前指數 = "加權";
let 大盤目前區間 = "1 個月";

// 圖的尺寸（SVG 座標）：SVG 會等比例縮放到跟卡片一樣寬
//   電腦：座標寬度 = 卡片實際寬度（1:1），圖不會被放大到太高、字也不會變大
//   手機：固定 600（跟個股走勢圖一樣），手機版 CSS 會把圖裡的字放大
const 大盤尺寸 = { 寬: 600, 右邊留白: 80, 上: 14, 下: 150, 高: 172 };

const 大盤點數 = (n) => n.toLocaleString("zh-TW", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const 大盤短日期 = (日期) => {
  const 星期 = "日一二三四五六"[new Date(日期 + "T00:00:00Z").getUTCDay()];
  return `${日期.slice(5).replace("-", "/")}（${星期}）`;
};

// 某一天的文字：指數、比前一天漲跌幾點、幾 %
function 大盤當天(日期們, 值們, i) {
  const 收 = 值們[i], 前 = 值們[i - 1];
  const 漲跌 = 收 != null && 前 != null
    ? `<b class="${色(收 - 前)}">${收 - 前 > 0 ? "▲" : 收 - 前 < 0 ? "▼" : ""} ${大盤點數(Math.abs(收 - 前))} 點（${號((收 / 前 - 1) * 100)}%）</b>`
    : "";
  return { 日期: 大盤短日期(日期們[i]), 收: 收 != null ? 大盤點數(收) : "—", 漲跌 };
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
  const 日期標 = [0, 天數 - 1]
    .map((i, k) => `<text class="chart-date" x="${X(i).toFixed(1)}" y="${尺.高 - 2}" text-anchor="${k ? "end" : "start"}">${日期們[i].slice(5).replace("-", "/")}</text>`)
    .join("");

  區.innerHTML = `
    <div class="board-head">
      <div class="mini-tabs chart-tabs">
        ${Object.entries(大盤指數們).map(([鍵, 名]) => `<button data-taiex-index="${鍵}" class="${鍵 === 大盤目前指數 ? "active" : ""}">${名}</button>`).join("")}
      </div>
      <div class="mini-tabs chart-tabs">
        ${Object.keys(大盤區間們).map((名) => `<button data-taiex-range="${名}" class="${名 === 大盤目前區間 ? "active" : ""}">${名}</button>`).join("")}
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
          <stop offset="0" stop-color="#22d3ee" stop-opacity="0.22"/>
          <stop offset="1" stop-color="#22d3ee" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <line class="chart-grid" x1="0" x2="${圖寬}" y1="${Y(最高)}" y2="${Y(最高)}"/>
      <line class="chart-grid" x1="0" x2="${圖寬}" y1="${Y(最低)}" y2="${Y(最低)}"/>
      <text class="chart-label" x="${圖寬 + 6}" y="${Y(最高) + 4}">${逗(Math.round(最高))}</text>
      <text class="chart-label" x="${圖寬 + 6}" y="${Y(最低) + 4}">${逗(Math.round(最低))}</text>
      <path class="taiex-area" d="${面積}"/>
      <path class="chart-line" d="${線}"/>
      ${日期標}
      <line class="chart-cross" y1="${尺.上}" y2="${尺.下}" visibility="hidden"/>
      <circle class="chart-dot" r="4" visibility="hidden"/>
      <rect class="chart-touch" x="0" y="0" width="${圖寬}" height="${尺.高}"/>
    </svg>`;

  // 滑過（手機用手指拖）時，上面那行顯示那一天的指數；離開時顯示區間漲跌
  const svg = 區.querySelector("svg");
  const 十字線 = svg.querySelector(".chart-cross");
  const 圓點 = svg.querySelector(".chart-dot");
  const 資訊 = 區.querySelector(".taiex-info");
  function 顯示(i) {
    if (i == null) {
      資訊.innerHTML = 區間幅 == null ? "" :
        `<span>近 ${天數} 個交易日 <b class="${色(區間幅)}">${號(區間幅)}%</b></span><span>最高 <b>${大盤點數(最高)}</b></span><span>最低 <b>${大盤點數(最低)}</b></span>`;
      十字線.setAttribute("visibility", "hidden");
      圓點.setAttribute("visibility", "hidden");
      return;
    }
    const 當天 = 大盤當天(大盤資料.日期們, 全部值們, i + 位移);
    資訊.innerHTML = `<span class="chart-day">${當天.日期}</span><span><b>${當天.收}</b></span><span>${當天.漲跌}</span>`;
    十字線.setAttribute("visibility", "visible");
    十字線.setAttribute("x1", X(i)); 十字線.setAttribute("x2", X(i));
    if (值們[i] != null) {
      圓點.setAttribute("visibility", "visible");
      圓點.setAttribute("cx", X(i)); 圓點.setAttribute("cy", Y(值們[i]));
    }
  }
  function 第幾天(事件) {
    const 框 = svg.getBoundingClientRect();
    const x = ((事件.clientX - 框.left) / 框.width) * 尺.寬;
    return Math.min(天數 - 1, Math.max(0, Math.floor(x / 間隔)));
  }
  const 觸控區 = svg.querySelector(".chart-touch");
  觸控區.addEventListener("pointermove", (事件) => 顯示(第幾天(事件)));
  觸控區.addEventListener("pointerdown", (事件) => 顯示(第幾天(事件)));
  觸控區.addEventListener("pointerleave", () => 顯示(null));
  觸控區.addEventListener("pointercancel", () => 顯示(null));
  顯示(null);
}

// 切換 加權／櫃買、1 個月／3 個月
document.getElementById("taiex").addEventListener("click", (事件) => {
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
