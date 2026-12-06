// 把 data-sector.js 裡的「族群資料」畫成色塊，並處理所有大分頁的切換

// 三種排序方式：用哪個欄位排、顯示成什麼樣子
const 排序方式 = {
  今日漲跌: { 欄位: "今日漲幅", 單位: "%", 說明: "今日漲跌幅", 前: "今日最強", 後: "今日最弱" },
  "5日漲跌": { 欄位: "五日漲幅", 單位: "%", 說明: "5 日漲跌幅", 前: "5 日最強", 後: "5 日最弱" },
  "20日漲跌": { 欄位: "二十日漲幅", 單位: "%", 說明: "20 日漲跌幅", 前: "20 日最強", 後: "20 日最弱" },
  資金流向: { 欄位: "比重變化", 單位: "", 說明: "資金比重變化（百分點）", 前: "資金流入最多", 後: "資金流出最多" },
};
const 重點數量 = 4;   // 最強、最弱各做幾張詳細卡片
let 目前排序 = "今日漲跌";

function 帶正負號(數字, 位數 = 2) {
  return (數字 > 0 ? "+" : "") + 數字.toFixed(位數);
}

// 色塊底色維持深色，只在左邊加一條色帶、背景淡淡染色
// 數字越大顏色越明顯：正的偏紅、負的偏綠，跟台股紅漲綠跌一樣
function 色帶樣式(值, 最大值) {
  const 強度 = Math.min(1, Math.abs(值) / 最大值);
  const rgb = 值 > 0 ? "255, 77, 109" : 值 < 0 ? "25, 212, 138" : "125, 138, 165";
  const 色帶 = `rgba(${rgb}, ${(0.35 + 強度 * 0.65).toFixed(2)})`;
  const 染色 = `rgba(${rgb}, ${(0.04 + 強度 * 0.16).toFixed(2)})`;
  return `border-left-color:${色帶}; background-image:linear-gradient(90deg, ${染色}, transparent 75%)`;
}

const 漲跌色 = (值) => (值 > 0 ? "up" : 值 < 0 ? "down" : "");

// 族群近 20 日走勢的迷你折線圖：族群指數第一天 = 100，虛線是起點（100）的位置
// 線在虛線上面 = 比 20 天前漲，下面 = 跌；寬 100、高 32 的座標，實際大小由 CSS 決定
function 族群走勢圖(族群) {
  const 值們 = 族群.走勢;
  if (!值們 || 值們.length < 2) return "";
  const 最高 = Math.max(100, ...值們), 最低 = Math.min(100, ...值們);
  const 範圍 = 最高 - 最低 || 1;
  const Y = (v) => (30 - ((v - 最低) / 範圍) * 28).toFixed(1);
  const 點們 = 值們.map((v, i) => `${((i / (值們.length - 1)) * 100).toFixed(1)},${Y(v)}`).join(" ");
  const 漲跌 = 族群.二十日漲幅;
  const 顏色 = 漲跌 > 0 ? "up" : 漲跌 < 0 ? "down" : "flat";
  const 說明 = `近 ${值們.length - 1} 日 ${帶正負號(漲跌)}%`;
  // preserveAspectRatio="none"：圖可以被拉成任何寬高；non-scaling-stroke：拉伸時線條粗細不變
  return `
    <div class="tile-trend">
      <svg viewBox="0 0 100 32" preserveAspectRatio="none" role="img" aria-label="${族群.名稱}${說明}">
        <line class="trend-base" x1="0" x2="100" y1="${Y(100)}" y2="${Y(100)}" vector-effect="non-scaling-stroke"/>
        <polyline class="spark-${顏色}" points="${點們}" vector-effect="non-scaling-stroke"/>
      </svg>
      <span>近 ${值們.length - 1} 日<b class="${漲跌色(漲跌)}">${帶正負號(漲跌)}%</b></span>
    </div>`;
}

function 一個色塊(族群, 欄位, 最大值) {
  const 設定 = 排序方式[目前排序];
  // 每檔領漲股包成一個不會被拆開的小區塊
  const 領漲 = 族群.領漲股
    .map((s) => `<span class="leader">${s.名稱} <span class="${漲跌色(s.漲幅)}">${帶正負號(s.漲幅)}%</span></span>`)
    .join("");

  // 上漲、下跌家數畫成一條比例條，沒漲沒跌的就是平盤
  const 平盤家數 = 族群.家數 - 族群.上漲家數 - 族群.下跌家數;
  const 漲比例 = (族群.上漲家數 / 族群.家數) * 100;
  const 跌比例 = (族群.下跌家數 / 族群.家數) * 100;

  // 下方三格數字：今日、5日、資金；跟目前排序一樣的那格會加上底色
  const 小格 = (標題, 欄名, 單位) => {
    const 值 = 族群[欄名];
    const 標示 = 欄名 === 欄位 ? "active" : "";
    return `<div class="${標示}"><span>${標題}</span><b class="${漲跌色(值)}">${帶正負號(值)}${單位}</b></div>`;
  };

  return `
    <div class="tile clickable" data-sector="${族群.名稱}" style="${色帶樣式(族群[欄位], 最大值)}">
      <div class="tile-head">
        <div>
          <div class="tile-name">${族群.名稱}</div>
          <div class="tile-sub">成交 ${Math.round(族群.成交億).toLocaleString("zh-TW")} 億・佔 ${族群.成交比重.toFixed(1)}%</div>
        </div>
        <div class="tile-main ${漲跌色(族群[欄位])}">
          ${帶正負號(族群[欄位])}${設定.單位}
          <small>${設定.說明}</small>
        </div>
      </div>

      ${族群走勢圖(族群)}

      <div class="tile-stats">
        ${小格("今日", "今日漲幅", "%")}
        ${小格("5日", "五日漲幅", "%")}
        ${小格("資金比重", "比重變化", "")}
      </div>

      <div class="breadth" title="上漲 ${族群.上漲家數} 家、平盤 ${平盤家數} 家、下跌 ${族群.下跌家數} 家">
        <span class="breadth-up" style="width:${漲比例}%"></span>
        <span class="breadth-down" style="width:${跌比例}%"></span>
      </div>
      <div class="tile-foot">
        漲 <b class="up">${族群.上漲家數}</b>・平 ${平盤家數}・跌 <b class="down">${族群.下跌家數}</b>・共 ${族群.家數} 家
      </div>
      <div class="tile-leaders"><span class="leaders-label">領漲</span>${領漲}</div>
      <div class="tile-more">查看 ${族群.家數} 檔成分股 ›</div>
    </div>`;
}

// 精簡清單的一行：名稱、以 0 為中心往左右長的長條、數字
function 清單一行(名次, 族群, 欄位, 最大值) {
  const 值 = 族群[欄位];
  const 長度 = (Math.abs(值) / 最大值) * 50;   // 最長佔一半，因為另一半留給反方向
  const 位置 = 值 >= 0 ? `left:50%; width:${長度}%` : `right:50%; width:${長度}%`;
  return `
    <li class="sector-row clickable" data-sector="${族群.名稱}">
      <span class="rank">${名次}</span>
      <span class="sector-name">${族群.名稱}<small>佔 ${族群.成交比重.toFixed(1)}%</small></span>
      <span class="track"><span class="fill ${漲跌色(值)}" style="${位置}"></span></span>
      <b class="sector-value ${漲跌色(值)}">${帶正負號(值)}${排序方式[目前排序].單位}</b>
      <span class="chevron">›</span>
    </li>`;
}

// ===== 點開族群後的詳細視窗 =====
function 打開族群(名稱) {
  const 族群 = 族群資料.族群.find((g) => g.名稱 === 名稱);
  if (!族群) return;

  const 平盤家數 = 族群.家數 - 族群.上漲家數 - 族群.下跌家數;
  const 漲比例 = (族群.上漲家數 / 族群.家數) * 100;
  const 跌比例 = (族群.下跌家數 / 族群.家數) * 100;
  const 小格 = (標題, 值, 單位) =>
    `<div><span>${標題}</span><b class="${漲跌色(值)}">${帶正負號(值)}${單位}</b></div>`;

  const 表格列 = 族群.成分股
    .map((s) => `
      <tr class="clickable" data-code="${s.代號}">
        <td><span class="name">${s.名稱}</span><span class="code">${s.代號}</span></td>
        <td>${s.收盤.toLocaleString("zh-TW")}</td>
        <td class="${漲跌色(s.漲幅)}">${帶正負號(s.漲幅)}%</td>
        <td>${s.成交億.toFixed(2)}</td>
      </tr>`)
    .join("");

  document.getElementById("sector-detail").innerHTML = `
    <div class="dialog-head">
      <div>
        <div class="dialog-title">${族群.名稱}</div>
        <div class="tile-sub">成交 ${Math.round(族群.成交億).toLocaleString("zh-TW")} 億・佔全市場 ${族群.成交比重.toFixed(1)}%</div>
      </div>
      <button class="dialog-close" aria-label="關閉">✕</button>
    </div>

    <div class="sector-trend-big">${族群走勢圖(族群)}</div>

    <div class="tile-stats">
      ${小格("今日", 族群.今日漲幅, "%")}
      ${小格("5日", 族群.五日漲幅, "%")}
      ${小格("資金比重", 族群.比重變化, "")}
    </div>

    <div class="breadth">
      <span class="breadth-up" style="width:${漲比例}%"></span>
      <span class="breadth-down" style="width:${跌比例}%"></span>
    </div>
    <div class="tile-foot">
      漲 <b class="up">${族群.上漲家數}</b>・平 ${平盤家數}・跌 <b class="down">${族群.下跌家數}</b>・共 ${族群.家數} 家
    </div>

    <h3 class="dialog-subtitle">成分股（依今日漲跌幅排序）</h3>
    <div class="table-wrap">
      <table class="stock-table">
        <thead><tr><th>股票</th><th>收盤</th><th>漲跌幅</th><th>成交（億）</th></tr></thead>
        <tbody>${表格列}</tbody>
      </table>
    </div>`;

  const 視窗 = document.getElementById("sector-dialog");
  視窗.showModal();
  視窗.querySelector(".dialog-close").onclick = () => 視窗.close();
}

// 點卡片或清單任何一行，都打開該族群的詳細視窗
document.getElementById("sector-section").addEventListener("click", (事件) => {
  const 目標 = 事件.target.closest("[data-sector]");
  if (目標) 打開族群(目標.dataset.sector);
});

// 點視窗外面的暗色區域也能關閉
document.getElementById("sector-dialog").addEventListener("click", (事件) => {
  if (事件.target.id === "sector-dialog") 事件.target.close();
});

function 畫族群() {
  const 設定 = 排序方式[目前排序];
  const 欄位 = 設定.欄位;
  const 排好 = [...族群資料.族群].sort((a, b) => b[欄位] - a[欄位]);
  const 最大值 = Math.max(0.01, ...排好.map((g) => Math.abs(g[欄位])));

  const 最強 = 排好.slice(0, 重點數量);
  const 最弱 = 排好.slice(-重點數量).reverse();   // 從最後面拿，再倒過來讓最弱的排第一

  document.getElementById("sector-top-title").textContent = `${設定.前} ${重點數量} 個族群`;
  document.getElementById("sector-bottom-title").textContent = `${設定.後} ${重點數量} 個族群`;
  document.getElementById("sector-top").innerHTML = 最強.map((g) => 一個色塊(g, 欄位, 最大值)).join("");
  document.getElementById("sector-bottom").innerHTML = 最弱.map((g) => 一個色塊(g, 欄位, 最大值)).join("");
  document.getElementById("sector-list").innerHTML = 排好
    .map((g, i) => 清單一行(i + 1, g, 欄位, 最大值))
    .join("");

  document.querySelectorAll("#sector-tabs button").forEach((按鈕) => {
    按鈕.classList.toggle("active", 按鈕.textContent === 目前排序);
  });
}

// 排序按鈕
document.getElementById("sector-note").textContent =
  `漲跌幅用市值加權計算（跟大盤指數一樣，大公司影響較大）。卡片上的折線是族群近 ${族群資料.趨勢天數 ?? 20} 個交易日的走勢，虛線是起點，線在虛線上面代表比 ${族群資料.趨勢起點 ?? ""} 漲。資金比重 = 族群成交金額佔全部上市、上櫃個股的比例，跟前 ${族群資料.比較天數} 個交易日平均相比，正的代表資金流入。`;
Object.keys(排序方式).forEach((名稱) => {
  const 按鈕 = document.createElement("button");
  按鈕.textContent = 名稱;
  按鈕.onclick = () => {
    目前排序 = 名稱;
    畫族群();
  };
  document.getElementById("sector-tabs").appendChild(按鈕);
});
畫族群();

// ===== 大分頁切換：法人籌碼／強弱勢量能／族群輪動 =====
const 分頁們 = {
  chips: { 區塊: "chips-section", 日期: 雷達資料.日期 },
  week: { 區塊: "week-section", 日期: 週資料.日期 },
  volume: { 區塊: "volume-section", 日期: 量能資料.日期 },
  sector: { 區塊: "sector-section", 日期: 族群資料.日期 },
  holders: { 區塊: "holders-section", 日期: 大戶資料.日期 },
  filter: { 區塊: "filter-section", 日期: 量能資料.日期 },
  watch: { 區塊: "watch-section", 日期: 量能資料.日期 },
};

function 切換分頁(分頁) {
  for (const [名稱, 設定] of Object.entries(分頁們)) {
    document.getElementById(設定.區塊).hidden = 名稱 !== 分頁;
  }
  document.getElementById("date").textContent = 分頁們[分頁].日期;
  document.querySelectorAll("#sections button").forEach((按鈕) => {
    按鈕.classList.toggle("active", 按鈕.dataset.section === 分頁);
  });
}

document.querySelectorAll("#sections button").forEach((按鈕) => {
  按鈕.onclick = () => 切換分頁(按鈕.dataset.section);
});
切換分頁("chips");
