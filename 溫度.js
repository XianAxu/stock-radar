// 市場溫度計（總覽首頁 #home-breadth）：有多少股票站在月線上、幾檔創新高／新低，看「多數股票」在漲還是跌
//   大盤指數受台積電影響很大；這裡每檔股票都算一票，兩個一起看才知道漲跌是不是只靠少數大公司
// 資料：data-breadth.js（市場溫度.py）；用到 多線.js、大盤資料；名字都用「溫度」開頭
const 溫度區 = document.getElementById("home-breadth");
const 溫度範圍們 = { "3 個月": 60, "1 年": 250 };
let 溫度範圍 = "1 年";
let 溫度看 = "月線";   // "月線"＝站在月線上的比例；"新高低"＝創 60 日新高、新低的檔數

// 一句話：現在的位置跟過去這段時間比，再看近 20 天跟大盤有沒有走不一樣
function 溫度一句話() {
  const 們 = 溫度資料.月線上.filter((v) => v != null), 今 = 們.at(-1);
  const 低過 = Math.round((們.filter((v) => v < 今).length / 們.length) * 100);
  const 位置 = 低過 <= 20 ? "偏冷" : 低過 >= 80 ? "偏熱" : "在中間";
  let 話 = `每 100 檔股票有 <b>${Math.round(今)}</b> 檔站在月線上，跟過去 ${們.length} 個交易日比${位置}（有 ${低過}% 的日子比今天低）。`;
  const 前日 = 溫度資料.日期們.at(-21), 前 = 溫度資料.月線上.at(-21);
  const 甲 = 大盤資料.加權[大盤資料.日期們.indexOf(前日)], 乙 = 大盤資料.加權[大盤資料.日期們.indexOf(溫度資料.日期)];
  if (前 != null && 甲 && 乙) {
    const 幅 = (乙 / 甲 - 1) * 100, 差 = 今 - 前;
    話 += `近 20 個交易日加權指數 <b class="${色(幅)}">${號(幅, 1)}%</b>，站上月線的比例從 ${Math.round(前)}% 變成 ${Math.round(今)}%`
      + (幅 > 1 && 差 < -5 ? "：指數漲、站穩的股票卻變少，漲的集中在少數大公司。"
        : 幅 < -1 && 差 > 5 ? "：指數跌、站穩的股票卻變多，跌的集中在少數大公司。" : "。");
  }
  return 話;
}

function 溫度畫() {
  if (typeof 溫度資料 === "undefined" || typeof 多線圖 !== "function") return;
  溫度區.hidden = false;
  if (document.getElementById("home-section").hidden) return;   // 沒顯示時量不到寬度，切回總覽再畫
  const 鈕 = (種類, 值, 選到, 字 = 值) => `<button data-breadth-${種類}="${值}" class="${選到 ? "active" : ""}" aria-pressed="${選到}">${字}</button>`;
  溫度區.innerHTML = `
    <div class="board-head"><h2>市場溫度計</h2><span class="market-date">${溫度資料.日期}</span></div>
    <p class="market-text">${溫度一句話()}</p>
    <div class="asset-tools">
      <div class="etf-sub">${鈕("view", "月線", 溫度看 === "月線", "站在月線上")}${鈕("view", "新高低", 溫度看 === "新高低", "創新高／新低")}</div>
      <div class="etf-sub">${Object.keys(溫度範圍們).map((名) => 鈕("range", 名, 名 === 溫度範圍)).join("")}</div>
    </div>
    <div class="chart-box" id="breadth-chart"></div>
    <details class="market-explain"><summary>怎麼看？</summary>
      <p><b>站在月線上</b>：收盤價比最近 20 天平均高的股票佔幾 %，每檔都算一票，不分公司大小。比例高＝多數股票近期都在漲；很低＝多數都在跌。</p>
      <p><b>創新高／新低</b>：今天收盤是近 60 個交易日最高（最低）的有幾檔。</p>
      <p>「偏冷」「偏熱」只是跟這段時間自己比，冷了可以更冷、熱了可以更熱，不是買賣時機的訊號。</p>
    </details>`;
  const n = 溫度範圍們[溫度範圍], 取 = (值們) => 值們.slice(-n);
  多線圖(document.getElementById("breadth-chart"), {
    日期們: 取(溫度資料.日期們), 高: 200,
    ...(溫度看 === "月線"
      ? { 寫: (v) => `${Math.round(v)}%`, 說明: "站在月線上的股票比例", 線們: [{ 名: "站在月線上", 值們: 取(溫度資料.月線上), 色: "var(--accent)" }] }
      : { 寫: (v) => `${Math.round(v)} 檔`, 說明: "創 60 日新高、新低的檔數",
        線們: [{ 名: "創新高", 值們: 取(溫度資料.新高), 色: "var(--yellow)" }, { 名: "創新低", 值們: 取(溫度資料.新低), 色: "var(--violet)" }] }),
  });
}

溫度區.addEventListener("click", (事件) => {
  const 鈕 = 事件.target.closest("[data-breadth-view], [data-breadth-range]");
  if (!鈕) return;
  if (鈕.dataset.breadthView) 溫度看 = 鈕.dataset.breadthView;
  if (鈕.dataset.breadthRange) 溫度範圍 = 鈕.dataset.breadthRange;
  溫度畫();
});
new MutationObserver(溫度畫).observe(document.getElementById("home-section"), { attributeFilter: ["hidden"] });
溫度畫();
