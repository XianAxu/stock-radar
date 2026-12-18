// 首頁的大盤卡片：今天加權（櫃買）指數多少點、漲跌多少，加上近 1 個月～1 年的走勢線
//   「⤢ 放大」打開 走勢放大.js 的大圖（K 線、技術指標、畫線），資料直接用 大盤資料 的開高低收、成交金額
// 資料：data-index.js（大盤.py）
// 用到 chart.js 的：走勢指數圖（折線圖＋滑過看數字，美股.js 也用）、走勢指數當天（某天漲跌幾點）
// 這個檔案最上層的名字都用「大盤」開頭，避免跟其他檔案撞名

const 大盤指數們 = { 加權: "加權指數", 櫃買: "櫃買指數" };
const 大盤區間們 = { "1 個月": 22, "3 個月": 65, "1 年": Infinity };   // 1 個月大約 22 個交易日
let 大盤目前指數 = "加權";
let 大盤目前區間 = "1 個月";

// 圖的尺寸（SVG 座標）：SVG 會等比例縮放到跟卡片一樣寬
//   電腦：座標寬度 = 卡片實際寬度（1:1），圖不會被放大到太高、字也不會變大
//   手機：固定 600（跟個股走勢圖一樣），手機版 CSS 會把圖裡的字放大
const 大盤尺寸 = { 寬: 600, 右邊留白: 80, 上: 14, 下: 150, 高: 172 };

function 大盤畫() {
  const 區 = document.getElementById("taiex");
  if (typeof 大盤資料 === "undefined" || !大盤資料.日期們?.length) {
    區.hidden = true;   // 沒有大盤資料就整塊不顯示
    return;
  }

  大盤尺寸.寬 = Math.max(600, 區.clientWidth - 32);   // 32 = 卡片左右的內距
  大盤尺寸.右邊留白 = 大盤尺寸.寬 > 600 ? 60 : 80;

  // 只畫選的區間（最後 N 天）；漲跌要跟「區間前一天」比，所以給完整資料（chart.js 的 走勢指數圖）
  const 天數 = Math.min(大盤資料.日期們.length, 大盤區間們[大盤目前區間]);
  const 全部值們 = 大盤資料[大盤目前指數];
  const 今天 = 走勢指數當天(大盤資料.日期們, 全部值們, 全部值們.length - 1);
  // 日期刻度 5 個；最高、最低之間再加 2 條淡淡的格線
  const 圖 = 走勢指數圖({
    名稱: 大盤指數們[大盤目前指數], 全部日期們: 大盤資料.日期們, 全部值們, 天數,
    尺: 大盤尺寸, 類: "taiex", 刻度數: 5, 中間格線: true,
  });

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
    ${圖.html}`;

  // 滑過（手機用手指拖）時，上面那行顯示那一天的指數；離開時顯示區間漲跌
  圖.綁(區.querySelector(".taiex-chart"), 區.querySelector(".taiex-info"));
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
