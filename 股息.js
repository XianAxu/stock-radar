// 一年大概領多少股息（我的持股分頁 #hold-dividend）：過去一年每股配的現金 × 現在的股數
//   是「如果跟過去一年配一樣多」的估算，不是保證
// 資料：data-dividend-past.js（除權息紀錄資料）；持股.js 的 持股畫() 會呼叫 股息畫()；名字都用「股息」開頭
const 股息區 = document.getElementById("hold-dividend");

// 一檔過去一年的現金配息：[{月, 每股}]。「權」（配股票、現金增資）不是領現金，不算；「權息」的數字含配股的價值，標出來
function 股息一檔(代號) {
  const 末 = 量能資料.日期, 起 = `${末.slice(0, 4) - 1}${末.slice(4)}`;
  const 們 = (除權息紀錄資料.紀錄[代號] || []).filter(([日, , 類]) => 日 > 起 && 日 <= 末 && 類 !== "權");
  return { 次們: 們.map(([日, 每股]) => ({ 月: Number(日.slice(5, 7)), 每股 })), 含配股: 們.some(([, , 類]) => 類 === "權息") };
}

function 股息畫() {
  const 有價 = 持股清單.map(持股計算).filter((x) => x.現價 != null);
  股息區.hidden = typeof 除權息紀錄資料 === "undefined" || !有價.length;
  if (股息區.hidden) return;
  const 月們 = Array(12).fill(0);
  const 列們 = 有價.map((x) => {
    const { 次們, 含配股 } = 股息一檔(x.代號);
    次們.forEach(({ 月, 每股 }) => { 月們[月 - 1] += 每股 * x.股數; });
    const 每股 = 次們.reduce((s, y) => s + y.每股, 0);
    return { ...x, 每股, 次數: 次們.length, 含配股, 一年: 每股 * x.股數 };
  }).sort((a, b) => b.一年 - a.一年);
  const 一年 = 列們.reduce((s, x) => s + x.一年, 0);
  const 市值 = 有價.reduce((s, x) => s + x.市值, 0), 成本 = 有價.reduce((s, x) => s + x.總成本, 0);
  if (!一年) {
    股息區.innerHTML = `<div class="board-head"><h2>一年大概領多少股息</h2></div><p class="realized-empty">你的持股過去一年都沒有配現金股息的紀錄。</p>`;
    return;
  }
  const 最多 = Math.max(...月們);
  const 卡 = (標題, 主, 副) => `<div class="market-card"><div class="label">${標題}</div><div class="market-main">${主}</div><div class="market-sub">${副}</div></div>`;
  股息區.innerHTML = `
    <div class="board-head"><h2>一年大概領多少股息</h2></div>
    <div class="market-cards dividend-cards">
      ${卡("一年約", `<b>${持股元(一年)} 元</b>`, `平均一個月 ${持股元(一年 / 12)} 元`)}
      ${卡("佔現在市值", `<b>${(一年 / 市值 * 100).toFixed(2)}%</b>`, `佔你的成本 ${(一年 / 成本 * 100).toFixed(2)}%`)}
    </div>
    <div class="dividend-months" role="img" aria-label="${跳脫(月們.map((v, i) => `${i + 1} 月 ${持股元(v)} 元`).join("、"))}">
      ${月們.map((v, i) => `<div class="${v ? "" : "zero"}"><small>${v ? (v >= 1e4 ? `${(v / 1e4).toFixed(1)}萬` : 逗(Math.round(v))) : ""}</small><i style="height:${v ? Math.max(3, v / 最多 * 72) : 2}px"></i><span>${i + 1}月</span></div>`).join("")}
    </div>
    <details class="ov-levels dividend-detail"><summary>每一檔的明細</summary>
      <ul>${列們.map((x) => `<li class="clickable" data-code="${x.代號}"><span><b>${跳脫(證券名稱(x.代號))}</b> <span class="code">${x.代號}</span><small>${x.次數
        ? `過去一年配 ${x.次數} 次，每股共 ${+x.每股.toFixed(3)} 元${x.含配股 ? "（含配股的價值）" : ""}` : "過去一年沒有配息"}</small></span><b>${x.一年 ? `${持股元(x.一年)} 元` : "—"}</b></li>`).join("")}</ul>
    </details>
    <p class="ov-hint">用過去一年（到 ${月日(量能資料.日期)}）配的息 × 你現在的股數估算，<b>不保證之後照配</b>。月份是除息的月份，錢通常晚一個月左右才入帳。沒扣稅和二代健保補充保費（單筆 2 萬元以上才扣），期間有分割、減資的股票會不準。</p>`;
}
股息畫();
