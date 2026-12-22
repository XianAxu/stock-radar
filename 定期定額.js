// 定期定額試算：每個月固定某一天、固定金額買一檔股票或 ETF，算出這段期間買了多少股、現在賺賠多少
// 計畫存在瀏覽器的 localStorage（跟我的持股一樣，只存在這台電腦、這個瀏覽器，不會上傳）
//   「定期定額」＝[{代號, 金額（每月）, 日（每月幾號扣款）, 開始（"2026-10"）, 再投入（配息拿去買同一檔：true／false）}]
// 怎麼算：
//   1. 每個月的扣款日用那天的收盤價買；遇到假日順延到下一個交易日（券商實際多用開盤價或均價，會差一點）
//   2. 買幾股：連手續費一起不超過每月金額，買整數股（零股）；用不完的零頭不累積
//      手續費用 工具.js 的 交易買幾股（使用者的券商 6 折＝0.0855%；整張最低 20 元、零股最低 1 元）
//   3. 配息：除權息紀錄.py 的 data-dividend-past.js；除權息日「前一天」就持有的股數 × 每股配多少
//      配股票的換算成錢（權值）；領現金＝留在手上，再投入＝除息後約 30 天入帳，用那天之後第一個交易日的收盤價買
//   4. 損益＝股票全部賣掉實拿（扣賣出手續費、證交稅：工具.js 的 交易賣出費用）＋手上現金－投入金額
//   5. 比較：配息改另一種方式、第一次扣款日就把同樣的錢一次買進，各算一次（定額跑 跑三遍）
// 價格：data-chart.js 的最近 60 個交易日（chart.js 的 走勢載入），開始月份更早就再接 chart-long 的一年資料（走勢載入長）
// 這個檔案最上層的名字都用「定額」開頭，避免跟其他檔案撞名；排在 chart.js（載入走勢）後面

const 定額存檔名 = "定期定額";
const 定額表單 = document.getElementById("dca-form");
const 定額代號框 = document.getElementById("dca-code");
const 定額開始框 = document.getElementById("dca-start");
const 定額提示 = document.getElementById("dca-hint");
let 定額編輯中 = null;   // 正在卡片裡修改第幾個計畫；null＝沒有在改
const 定額清單區 = document.getElementById("dca-list");
const 定額總計區 = document.getElementById("dca-summary");

function 定額讀取() {
  try {
    const 存的 = JSON.parse(localStorage.getItem(定額存檔名));
    return Array.isArray(存的) ? 存的.filter((x) => x && /^[0-9A-Z]{4,7}$/.test(x.代號) && x.金額 > 0 && x.日 >= 1 && /^\d{4}-\d{2}$/.test(x.開始))
      .map((x) => ({ 代號: x.代號, 金額: x.金額, 日: x.日, 開始: x.開始, 再投入: x.再投入 === true })) : [];
  } catch {
    return [];
  }
}
let 定額計畫們 = 定額讀取();
const 定額儲存 = () => { try { localStorage.setItem(定額存檔名, JSON.stringify(定額計畫們)); } catch {} };

const 定額元 = (n) => `${逗(Math.round(n))} 元`;
const 定額號元 = (n) => `${n > 0 ? "+" : ""}${逗(Math.round(n))} 元`;
const 定額價 = (n) => (n >= 100 ? n.toFixed(1) : n.toFixed(2));
const 定額年月 = (開始) => `${開始.slice(0, 4)}/${開始.slice(5)}`;

// 預設開始月份：資料日期往前兩個月（12 月 → 10 月）；最早只能選到一年前（長走勢只有一年）
function 定額月份加(年月, 加幾個月) {
  const [年, 月] = 年月.split("-").map(Number);
  const 總 = 年 * 12 + (月 - 1) + 加幾個月;
  return `${Math.floor(總 / 12)}-${String((總 % 12) + 1).padStart(2, "0")}`;
}
const 定額本月 = 量能資料.日期.slice(0, 7);
定額開始框.value = 定額月份加(定額本月, -2);
定額開始框.min = 定額月份加(定額本月, -11);
定額開始框.max = 定額本月;

// ===== 1. 價格資料 =====
// 回傳 {日期們, 收盤們}；開始的日子比 data-chart.js 第一天還早，就接上 chart-long 的長資料
async function 定額價格(代號, 開始日) {
  await 走勢載入();
  const 近 = 走勢資料.全部[代號];
  if (!近) return null;
  if (開始日 >= 走勢資料.日期們[0]) return { 日期們: 走勢資料.日期們, 收盤們: 近[0] };
  try {
    const 接好 = 走勢接長(近, 走勢資料.日期們, await 走勢載入長(代號));
    return { 日期們: 接好.日期們, 收盤們: 接好.數列[0] };
  } catch {
    return { 日期們: 走勢資料.日期們, 收盤們: 近[0] };   // 長資料抓不到：只能從 60 天前開始算
  }
}

// ===== 2. 模擬一個計畫 =====
// 還沒到的扣款日遇到週六、週日，順延到週一（國定假日就不管了，只是預估）
function 定額避開週末(日期) {
  const 天 = new Date(日期 + "T00:00:00Z");
  while ([0, 6].includes(天.getUTCDay())) 天.setUTCDate(天.getUTCDate() + 1);
  return 天.toISOString().slice(0, 10);
}
function 定額加天(日期, 天數) {
  const 天 = new Date(日期 + "T00:00:00Z");
  天.setUTCDate(天.getUTCDate() + 天數);
  return 天.toISOString().slice(0, 10);
}
// 配息大約除息後一個月才入帳（ETF 大多 3～4 週、個股 1～2 個月）；再投入就用入帳那天之後第一個交易日的收盤價買
const 定額入帳天數 = 30;

// 照「扣款們」[{k: 第幾個交易日, 金額, 零頭留著}] 一天一天跑：買進、除息、配息再投入、每天的資產
//   再投入＝true：配息入帳後拿去買同一檔；false：當現金領走
//   零頭留著＝true（一次全部買進用）：買不到 1 股的零頭算在手上的現金；定期定額的零頭留在銀行，不算投入
// 回傳的「現金」＝手上的錢（領現金的配息、還沒入帳的配息、零頭），損益＝全賣實拿＋現金－投入
function 定額跑(代號, 價格, 扣款們, 再投入) {
  const { 日期們, 收盤們 } = 價格;
  const 最後 = 日期們.length - 1;
  const 紀錄 = ((typeof 除權息紀錄資料 !== "undefined" && 除權息紀錄資料.紀錄[代號]) || []).filter(([日期]) => 日期 <= 日期們[最後]);
  const 事件們 = [];   // [{日期, 種類 "扣款"／"配息"／"再投入", 價, 股數, 金額, 手續費, 每股, 類型, 入帳}]
  const 線 = [];       // [[日期, 累計投入, 資產＝市值＋現金]]
  let 股數 = 0, 現金 = 0, 投入 = 0, 買進花費 = 0, 配息 = 0, d = 0, 待入帳們 = [];   // 待入帳：[{日期, 金額}]
  const 待入帳總 = () => 待入帳們.reduce((s, x) => s + x.金額, 0);
  const 起 = 扣款們.length ? 扣款們[0].k : 最後 + 1;
  for (let k = 起; k <= 最後; k++) {
    const 日期 = 日期們[k], 價 = 收盤們[k];
    // 1. 除權息：除息日「前一天」持有的股數才領得到，所以先算配息、再處理今天的扣款
    while (d < 紀錄.length && 紀錄[d][0] <= 日期) {
      const [除息日, 每股, 類型] = 紀錄[d++];
      const 金額 = Math.floor(股數 * 每股);
      if (!(金額 > 0)) continue;
      配息 += 金額;
      const 入帳 = 定額加天(除息日, 定額入帳天數);
      事件們.push({ 日期: 除息日, 種類: "配息", 每股, 類型, 股數, 金額, 入帳: 再投入 ? 入帳 : null });
      if (再投入) 待入帳們.push({ 日期: 入帳, 金額 });
      else 現金 += 金額;
    }
    if (價 == null) continue;
    // 2. 配息再投入：入帳了就連同之前買剩的零頭一起買
    if (再投入 && 待入帳們.some((x) => x.日期 <= 日期)) {
      const 可用 = 現金 + 待入帳們.filter((x) => x.日期 <= 日期).reduce((s, x) => s + x.金額, 0);
      待入帳們 = 待入帳們.filter((x) => x.日期 > 日期);
      const 買 = 交易買幾股(可用, 價);
      現金 = 可用 - 買.花費;
      if (買.股數 > 0) {
        股數 += 買.股數;
        買進花費 += 買.花費;
        事件們.push({ 日期, 種類: "再投入", 價, ...買, 金額: 買.花費 });
      }
    }
    // 3. 扣款買進
    for (const 扣 of 扣款們) {
      if (扣.k !== k) continue;
      const 買 = 交易買幾股(扣.金額, 價);
      股數 += 買.股數;
      買進花費 += 買.花費;
      投入 += 扣.零頭留著 ? 扣.金額 : 買.花費;
      if (扣.零頭留著) 現金 += 扣.金額 - 買.花費;
      事件們.push({ 日期, 種類: "扣款", 價, ...買, 金額: 買.花費 });
    }
    線.push([日期, 投入, 股數 * 價 + 現金 + 待入帳總()]);
  }
  const 現價 = 收盤們[最後] ?? [...收盤們].reverse().find((x) => x != null);
  const 市值 = 股數 * 現價;
  const 賣出費用 = 股數 > 0 ? 交易賣出費用(代號, 股數, 現價) : 0;
  const 實拿 = 市值 - 賣出費用;
  const 手上現金 = 現金 + 待入帳總();
  const 損益 = 實拿 + 手上現金 - 投入;
  return {
    事件們, 線, 投入, 股數, 現價, 市值, 賣出費用, 實拿, 現金: 手上現金, 配息, 損益,
    報酬率: 投入 > 0 ? (損益 / 投入) * 100 : 0,
    平均成本: 股數 > 0 ? 買進花費 / 股數 : 0,
    扣款次數: 事件們.filter((x) => x.種類 === "扣款").length,
    配息次數: 事件們.filter((x) => x.種類 === "配息").length,
  };
}

// 一個計畫：照計畫的配息方式算，另外算兩種對照（配息改另一種方式、第一次扣款就把同樣的錢一次買進）
function 定額模擬(計畫, 價格) {
  const { 日期們, 收盤們 } = 價格;
  const 扣款們 = [];
  let 下次 = null;   // 還沒到的扣款日
  for (let 年月 = 計畫.開始; 年月 <= 定額本月; 年月 = 定額月份加(年月, 1)) {
    // 每月 31 號這種日子，小月就用月底
    const 月底 = new Date(Date.UTC(+年月.slice(0, 4), +年月.slice(5), 0)).getUTCDate();
    const 目標 = `${年月}-${String(Math.min(計畫.日, 月底)).padStart(2, "0")}`;
    const k = 日期們.findIndex((日期, i) => 日期 >= 目標 && 收盤們[i] != null);
    if (k < 0) { 下次 ??= 目標; continue; }    // 扣款日還沒到（或資料還沒到那天）
    if (日期們[k] > 目標 && k === 0) continue;  // 那個月的資料不夠早（開始月份比資料還舊），跳過
    if (扣款們.length && 扣款們.at(-1).k === k) continue;   // 連續假日順延撞到同一天，不重複買
    扣款們.push({ k, 金額: 計畫.金額 });
  }
  // 這個月已經扣過了：下次就是下個月
  if (!下次) {
    const 下月 = 定額月份加(定額本月, 1);
    const 月底 = new Date(Date.UTC(+下月.slice(0, 4), +下月.slice(5), 0)).getUTCDate();
    下次 = `${下月}-${String(Math.min(計畫.日, 月底)).padStart(2, "0")}`;
  }
  下次 = 定額避開週末(下次);

  const 主 = 定額跑(計畫.代號, 價格, 扣款們, 計畫.再投入);
  const 比較 = 扣款們.length ? {
    另一種配息: 定額跑(計畫.代號, 價格, 扣款們, !計畫.再投入),
    一次買進: 定額跑(計畫.代號, 價格, [{ k: 扣款們[0].k, 金額: 主.投入, 零頭留著: true }], 計畫.再投入),
  } : null;

  // 接下來要除權息（data-dividend.js 的預告），提醒一下
  const 預告 = ((typeof 除權息資料 !== "undefined" && 除權息資料.全部[計畫.代號]) || [])
    .filter(([日期]) => 日期 > 日期們.at(-1));

  return { ...主, 下次, 預告, 比較 };
}

// ===== 3. 畫面 =====
// 卡片平常只顯示數字；走勢圖、比較和明細點了才跳出視窗看（不然一張卡片佔太多版面）
// 走勢圖：跟個股走勢圖同一種樣子（chart.js 的 .chart 樣式、走勢滑過）
//   藍綠實線＋淡淡底色＝定期定額的資產（市值＋手上現金）、灰色虛線＝投入的錢、紫色點線＝一次全部買進
//   跟漲跌無關，所以線不用紅綠；滑鼠移過去（手機用手指拖）時，上面那行顯示那一天的金額
function 定額畫圖(容器, 結果) {
  const 線 = 結果.線;
  if (線.length < 2) { 容器.innerHTML = ""; return; }
  const 一次線 = 結果.比較 && 結果.比較.一次買進.線;
  const 一次 = 一次線 && 一次線.length === 線.length ? 一次線 : null;   // 從同一天開始，一天對一天
  const 寬 = 600, 右 = 64, 上 = 14, 下 = 188, 高 = 212;
  const 圖寬 = 寬 - 右, 天數 = 線.length, 間隔 = 圖寬 / 天數;
  const X = (i) => 間隔 * (i + 0.5);
  const 日期們 = 線.map((點) => 點[0]), 投入們 = 線.map((點) => 點[1]), 資產們 = 線.map((點) => 點[2]);
  const 一次們 = 一次 ? 一次.map((點) => 點[2]) : [];
  const 全部 = [...投入們, ...資產們, ...一次們];
  const 軸高 = Math.max(...全部), 軸低 = Math.min(...全部), 距 = 軸高 - 軸低 || 1;
  const Y = (v) => 下 - ((v - 軸低) / 距) * (下 - 上);
  const 路徑 = (值們) => 值們.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ");
  const 字 = (n) => (n >= 10000 ? `${(n / 10000).toFixed(n >= 100000 ? 1 : 2)}萬` : 逗(Math.round(n)));
  // 橫的格線：最高、中間、最低三條，右邊寫金額
  const 格線 = [軸高, (軸高 + 軸低) / 2, 軸低].map((v) => `
      <line class="chart-grid" x1="0" x2="${圖寬}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/>
      <text class="chart-label" x="${圖寬 + 6}" y="${(Y(v) + 4).toFixed(1)}">${字(v)}</text>`).join("");
  const 日期標 = [0, Math.floor((天數 - 1) / 2), 天數 - 1]
    .map((i, k) => `<text class="chart-date" x="${X(i).toFixed(1)}" y="${高 - 4}" text-anchor="${["start", "middle", "end"][k]}">${月日(日期們[i])}</text>`).join("");

  容器.innerHTML = `
    <div class="chart-info dca-chart-info"></div>
    <svg class="chart dca-chart" viewBox="0 0 ${寬} ${高}" role="img" aria-label="資產和投入金額的走勢">
      <defs>
        <linearGradient id="dca-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color: var(--accent)" stop-opacity="0.22"/>
          <stop offset="1" style="stop-color: var(--accent)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${格線}
      <path class="dca-area" d="${路徑(資產們)} L${X(天數 - 1).toFixed(1)},${下} L${X(0).toFixed(1)},${下} Z"/>
      ${一次 ? `<path class="dca-lump" d="${路徑(一次們)}"/>` : ""}
      <path class="chart-line" d="${路徑(資產們)}"/>
      <path class="dca-cost" d="${路徑(投入們)}"/>
      ${日期標}
      <line class="chart-cross" y1="${上}" y2="${下}" visibility="hidden"/>
      <circle class="chart-dot" r="4" visibility="hidden"/>
      <rect class="chart-touch" x="0" y="0" width="${圖寬}" height="${高}"/>
    </svg>`;

  // 上面那行：那一天的資產、投入、損益、一次買進，還有那天發生的事（扣款、除息、再投入）
  const 當天事件 = (日期) => 結果.事件們.filter((x) => x.日期 === 日期).map((x) =>
    x.種類 === "扣款" ? `扣款買 ${逗(x.股數)} 股` : x.種類 === "再投入" ? `配息再投入 ${逗(x.股數)} 股` : `除${x.類型} ${定額元(x.金額)}`);
  const 內容 = (i) => {
    const 損益 = 資產們[i] - 投入們[i];
    const 事件 = 當天事件(日期們[i]);
    return `
      <span class="chart-day">${短日期(日期們[i])}</span>
      <span class="chart-legend"><i class="dca-i-asset"></i>資產 <b>${定額元(資產們[i])}</b></span>
      <span class="chart-legend"><i class="dca-i-cost"></i>投入 <b>${定額元(投入們[i])}</b></span>
      <span>帳面損益 <b class="${色(Math.round(損益))}">${定額號元(損益)}</b></span>
      ${一次 ? `<span class="chart-legend"><i class="dca-i-lump"></i>一次買進 <b>${定額元(一次們[i])}</b></span>` : ""}
      ${事件.length ? `<span class="dca-chart-event">${事件.join("、")}</span>` : ""}`;
  };
  const 資訊 = 容器.querySelector(".chart-info");
  const 顯示 = (i) => { 資訊.innerHTML = 內容(i); };
  // 文字長短不一時圖會上下跳：用字最多的那天量高度，固定住（chart.js 的 走勢固定高度）
  走勢固定高度(資訊, 內容, 日期們.length);
  走勢滑過(容器.querySelector("svg"), {
    寬, 天數, 間隔, X, Y, 值們: 資產們,
    寫文字: (i) => 顯示(i ?? 天數 - 1),
  });
}

// 四格數字：投入｜全部賣掉實拿｜手上現金｜損益（卡片點開的視窗、全部合計共用）
function 定額四格({ 投入, 實拿, 賣出費用, 現金, 損益 }, 再投入) {
  return `
    <div class="strategy-calc-sum">
      <div><span>投入</span><b>${定額元(投入)}</b></div>
      <div><span>股票全賣實拿</span><b>${定額元(實拿)}</b><small>扣賣出費用 ${逗(賣出費用)} 元</small></div>
      <div><span>${再投入 === true ? "現金（待再投入）" : 再投入 === false ? "現金（配息）" : "手上現金"}</span><b>${定額元(現金)}</b></div>
      <div><span>損益</span><b class="${色(損益)}">${定額號元(損益)}</b><small>報酬率 ${號(投入 ? (損益 / 投入) * 100 : 0)}%</small></div>
    </div>`;
}

// 換個做法會怎樣：配息改另一種方式、一次全部買進，各差多少
function 定額比較(計畫, 結果) {
  if (!結果.比較) return "";
  const { 另一種配息: 另, 一次買進: 一次 } = 結果.比較;
  const 列 = (名稱, 說明, x, 是自己) => `
    <div class="dca-compare-row${是自己 ? " mine" : ""}">
      <div><b>${名稱}</b><small>${說明}</small></div>
      <div class="dca-compare-num"><b class="${色(x.損益)}">${定額號元(x.損益)}</b><small class="${色(x.報酬率)}">${號(x.報酬率)}%</small></div>
      <div class="dca-compare-diff">${是自己 ? "<small>基準</small>" : `<b class="${色(x.損益 - 結果.損益)}">${定額號元(x.損益 - 結果.損益)}</b><small>跟你的計畫比</small>`}</div>
    </div>`;
  const 第一次 = 結果.事件們.find((x) => x.種類 === "扣款").日期;
  const 你的配息 = 計畫.再投入 ? "配息再投入" : "配息領現金";
  const 沒配息 = !結果.配息次數 && !另.配息次數;   // 沒除過息：兩種配息方式結果一樣，不用比
  return `
    <h3 class="dca-sub">換個做法會差多少？</h3>
    <div class="dca-compare">
      ${列("你的計畫", `每月扣款・${你的配息}`, 結果, true)}
 ${沒配息 ? "" : 列(計畫.再投入 ? "配息改領現金" : "配息改成再投入", 計畫.再投入 ? "配息當現金領走" : `配息入帳（除息後約 ${定額入帳天數} 天）就買同一檔`, 另, false)}
      ${列("一次全部買進", `${月日(第一次)} 就把 ${定額元(結果.投入)} 一次買進・${你的配息}`, 一次, false)}
    </div>
    <p class="dca-compare-note">一次買進比較好或比較差，要看這段期間是先漲還是先跌，換一段期間結果可能相反；定期定額的好處是不用挑時間、分散買進的價格。${沒配息 ? "這段期間沒有除息，配息領現金或再投入結果一樣。" : ""}</p>`;
}

// 點「走勢圖、明細」跳出視窗（#dca-dialog）：放在卡片裡展開的話，兩欄排版旁邊那張會空出一大塊
function 定額打開明細(第幾) {
  const 計畫 = 定額計畫們[第幾], 結果 = 定額結果們[第幾];
  if (!計畫 || !結果) return;
  const 列 = (x) => {
    if (x.種類 === "扣款") return `<tr><td>${月日(x.日期)}</td><td>扣款買進</td><td>${定額價(x.價)}</td><td>${逗(x.股數)} 股</td><td>${定額元(x.金額)}<small>手續費 ${x.手續費}</small></td></tr>`;
    if (x.種類 === "再投入") return `<tr class="dca-div-row"><td>${月日(x.日期)}</td><td>配息再投入</td><td>${定額價(x.價)}</td><td>${逗(x.股數)} 股</td><td>${定額元(x.金額)}<small>手續費 ${x.手續費}</small></td></tr>`;
    return `<tr class="dca-div-row"><td>${月日(x.日期)}</td><td>除${x.類型}<small>${x.入帳 ? `約 ${月日(x.入帳)} 入帳` : "領現金"}</small></td><td>每股 ${x.每股}</td><td>${逗(x.股數)} 股</td><td>${定額元(x.金額)}</td></tr>`;
  };
  document.getElementById("dca-detail").innerHTML = `
    <div class="dialog-head">
      <div>
        <div class="dialog-title">${證券名稱(計畫.代號) || 計畫.代號} <span class="code">${計畫.代號}</span></div>
        <div class="tile-sub">${定額說明(計畫)}</div>
      </div>
      <button class="dialog-close" aria-label="關閉">✕</button>
    </div>
    ${定額四格(結果, 計畫.再投入)}
    <div class="dca-chart-box"></div>
    ${定額比較(計畫, 結果)}
    <h3 class="dca-sub">每次扣款、配息</h3>
    <table class="dca-table">
      <thead><tr><th>日期</th><th>事件</th><th>價格</th><th>股數</th><th>金額</th></tr></thead>
      <tbody>${結果.事件們.map(列).join("")}</tbody>
    </table>`;
  document.getElementById("dca-dialog").showModal();
  定額畫圖(document.querySelector("#dca-detail .dca-chart-box"), 結果);   // 打開後才畫：要量文字高度
}

const 定額說明 = (計畫) => `每月 ${計畫.日} 號・${定額元(計畫.金額)}・${定額年月(計畫.開始)} 起・配息${計畫.再投入 ? "再投入" : "領現金"}`;

// ✎ 修改：卡片原地變成一個小表單（不跳到最上面的新增表單），改完按「儲存」只換掉這個計畫
function 定額編輯卡片(計畫, 第幾) {
  const 選 = (是) => (是 ? " selected" : "");
  // 開始月份太舊（超過一年，資料已經沒有了）就改成最早能選的月份
  const 開始 = 計畫.開始 < 定額開始框.min ? 定額開始框.min : 計畫.開始;
  return `
    <li class="watch-card dca-card dca-editing">
      <form class="hold-form dca-edit-form" data-dca-form="${第幾}" autocomplete="off">
        <div class="dca-edit-title"><b>修改計畫</b><span class="code">${證券名稱(計畫.代號) || ""}</span></div>
        <label><span>代號</span><input name="代號" value="${計畫.代號}" maxlength="20"></label>
        <label><span>每月金額（元）</span><input name="金額" type="number" inputmode="numeric" min="100" step="100" value="${計畫.金額}"></label>
        <label><span>每月幾號扣款</span><input name="日" type="number" inputmode="numeric" min="1" max="31" step="1" value="${計畫.日}"></label>
        <label><span>從哪個月開始</span><input name="開始" type="month" min="${定額開始框.min}" max="${定額開始框.max}" value="${開始}"></label>
        <label class="dca-edit-wide"><span>配息</span><select name="再投入"><option value="0"${選(!計畫.再投入)}>領現金</option><option value="1"${選(計畫.再投入)}>再投入（買同一檔）</option></select></label>
        <p class="hold-hint bad dca-edit-msg"></p>
        <div class="hold-buttons">
          <button class="hold-submit" type="submit">儲存</button>
          <button class="ghost-btn" type="button" data-dca-cancel>取消</button>
        </div>
      </form>
    </li>`;
}

// 一般卡片：整張點了就跳出走勢圖、比較、明細（像個股卡片一樣）；點名稱是打開個股總覽
function 定額卡片(計畫, 第幾, 結果) {
  if (第幾 === 定額編輯中) return 定額編輯卡片(計畫, 第幾);
  const 名稱 = 證券名稱(計畫.代號) || 計畫.代號;
  const 工具 = `
    <div class="hold-tools">
      <button class="watch-remove" data-dca-edit="${第幾}" aria-label="修改" title="修改">✎</button>
      <button class="watch-remove" data-dca-remove="${第幾}" aria-label="刪除" title="刪除">✕</button>
    </div>`;
  const 頭 = (右邊) => `
    <div class="watch-top">
      ${拖動把手()}
      <div><span class="name clickable" data-code="${計畫.代號}">${名稱}</span><span class="code">${計畫.代號}</span><div class="detail">${定額說明(計畫)}</div></div>
      ${右邊}${工具}
    </div>`;
  if (!結果) return `<li class="watch-card dca-card" data-order="${第幾}">${頭("")}<div class="detail">找不到這檔的股價資料（可能下市或改代號）。</div></li>`;
  if (!結果.扣款次數) {
    return `<li class="watch-card dca-card" data-order="${第幾}">${頭("")}<div class="detail">還沒有扣款${結果.下次 ? `，第一次扣款日是 ${短日期(結果.下次)}` : ""}。</div></li>`;
  }
  const 提醒們 = [
    結果.下次 ? `下次扣款 ${短日期(結果.下次)}` : "",
    ...結果.預告.map(([日期, 類型, 現金]) => `${短日期(日期)} 除${類型}${現金 ? `，每股 ${現金} 元` : ""}`),
    結果.事件們.some((x) => x.種類 === "扣款" && x.股數 === 0) ? "有一次金額不夠買 1 股" : "",
  ].filter(Boolean);
  const 次數 = `${結果.扣款次數} 次扣款${結果.配息次數 ? `・${結果.配息次數} 次配息` : ""}`;
  return `
    <li class="watch-card dca-card dca-clickable watch-${色(結果.損益) || "flat"}" data-dca-open="${第幾}" data-order="${第幾}" tabindex="0">
      ${頭(`<div class="hold-pl"><b class="${色(結果.損益)}">${定額號元(結果.損益)}</b><span class="${色(結果.報酬率)}">${號(結果.報酬率)}%</span></div>`)}
      <div class="hold-grid dca-grid">
        <div><small>投入</small><b>${定額元(結果.投入)}</b></div>
        <div><small>累積股數</small><b>${逗(結果.股數)} 股</b></div>
        <div><small>平均成本</small><b>${定額價(結果.平均成本)}</b></div>
        <div><small>現價</small><b>${定額價(結果.現價)}</b></div>
        <div><small>市值</small><b>${定額元(結果.市值)}</b></div>
        <div><small>${計畫.再投入 ? "配息（已再投入）" : "領到配息"}</small><b>${定額元(結果.配息)}</b></div>
      </div>
      ${提醒們.length ? `<div class="tags">${提醒們.map((x) => `<span class="tag">${x}</span>`).join("")}</div>` : ""}
      <div class="dca-more"><span>${次數}</span><span>走勢圖、比較、明細 ›</span></div>
    </li>`;
}

function 定額畫總計(結果們) {
  const 有 = 結果們.filter((x) => x && x.扣款次數);
  if (!有.length) { 定額總計區.hidden = true; return; }
  const 加 = (欄) => 有.reduce((s, x) => s + x[欄], 0);
  // 現金那格的名稱：全部領現金、全部再投入，或兩種都有
  const 方式們 = new Set(定額計畫們.filter((x, i) => 結果們[i] && 結果們[i].扣款次數).map((x) => x.再投入));
  const 全部再投入 = 方式們.size === 1 ? [...方式們][0] : null;
  定額總計區.hidden = false;
  定額總計區.innerHTML = `
    <div class="board-head"><h2>全部計畫合計</h2></div>
    ${定額四格({ 投入: 加("投入"), 實拿: 加("實拿"), 賣出費用: 加("賣出費用"), 現金: 加("現金"), 損益: 加("損益") }, 全部再投入)}`;
}

let 定額結果們 = [];   // 最後一次算好的結果（跳出視窗用，不用再算一次）
let 定額畫第幾次 = 0;   // 連續按很快時，只畫最後一次的結果
async function 定額畫() {
  const 這次 = ++定額畫第幾次;
  定額畫全部改();   // 計畫數量變了（新增、刪除）：「全部一起改」按鈕跟著出現或消失
  if (!定額計畫們.length) {
    定額總計區.hidden = true;
    定額清單區.innerHTML = `<li class="dca-empty">還沒有計畫。在上面填代號、每月金額、扣款日和開始月份，就會算出這段期間買了多少股、賺賠多少。</li>`;
    return;
  }
  定額清單區.innerHTML = `<li class="dca-empty">計算中…</li>`;
  let 結果們;
  try {
    結果們 = await Promise.all(定額計畫們.map(async (計畫) => {
      const 價格 = await 定額價格(計畫.代號, `${計畫.開始}-01`);
      return 價格 ? 定額模擬(計畫, 價格) : null;
    }));
  } catch {
    if (這次 === 定額畫第幾次) 定額清單區.innerHTML = `<li class="dca-empty">股價資料載入失敗，請重新整理網頁再試一次。</li>`;
    return;
  }
  if (這次 !== 定額畫第幾次) return;
  定額畫總計(結果們);
  定額結果們 = 結果們;
  定額畫卡片們();
}
// 只重畫卡片、不重算（開始／取消修改用）
const 定額可以拖 = () => 定額計畫們.length >= 2 && 定額編輯中 == null && !定額全部改中;   // 正在修改時不能拖（第幾個會跑掉）
const 定額畫卡片們 = () => {
  定額清單區.innerHTML = 定額計畫們.map((計畫, i) => 定額卡片(計畫, i, 定額結果們[i])).join("");
  定額清單區.classList.toggle("can-drag", 定額可以拖());   // 有 can-drag 才顯示拖動把手
};
// 拖動排序（工具.js）：data-order 是原本第幾個，放開時照新順序重排計畫（算好的結果也一起排，不用重算）
拖動排序(定額清單區, {
  可以拖: 定額可以拖,
  放開: (第幾們) => {
    const 順序 = 第幾們.map(Number);
    if (順序.length !== 定額計畫們.length) return;
    定額計畫們 = 順序.map((i) => 定額計畫們[i]);
    定額結果們 = 順序.map((i) => 定額結果們[i]);
    定額儲存();
    定額畫卡片們();   // 重畫：每張卡片的第幾個要更新
  },
});

// ===== 4. 表單 =====
function 定額更新提示() {
  const 字 = 定額代號框.value.trim();
  const 代號 = 代號從字(字);   // 代號或完整名稱都可以
  const 名稱 = 代號 && 證券名稱(代號);
  const 還在打 = 字 && !名稱 && 搜尋代號們(字).length > 0;   // 打到一半、下面有清單可以選：先不要說找不到
  const 行情 = 名稱 && 證券行情(代號);
  定額提示.className = "hold-hint" + (名稱 ? " ok" : 字 && !還在打 ? " bad" : "");
  定額提示.textContent = !字 ? "打代號或名稱都能找，例如 0056、高股息、台積電"
    : 還在打 ? "從清單選一檔"
    : !名稱 ? "找不到這個代號或名稱（上市、上櫃的個股和 ETF 才有）"
    : `${名稱}・今天收盤 ${行情 ? 定額價(行情.收盤) : "—"}`;
}
定額代號框.addEventListener("input", 定額更新提示);
代號搜尋(定額代號框, 定額更新提示);   // 打一部分就跳出清單（stock.js），選了就填代號
定額更新提示();

// 讀表單（最上面的新增表單、卡片裡的修改表單欄位名稱一樣）、檢查有沒有填錯；錯了回傳說明文字
function 定額讀表單(表單) {
  const 值 = (名) => 表單.elements[名].value;
  return {
    代號: 代號從字(值("代號")),
    金額: Math.round(Number(值("金額"))),
    日: Math.round(Number(值("日"))),
    開始: 值("開始"),
    再投入: 值("再投入") === "1",
  };
}
function 定額檢查({ 代號, 金額, 日, 開始 }) {
  if (!證券名稱(代號)) return "找不到這個代號或名稱，請從清單選一檔（上市、上櫃的個股和 ETF 才有）";
  if (!(金額 >= 100)) return "每月金額至少 100 元（券商定期定額通常最低 1,000 或 3,000 元）";
  if (!(日 >= 1 && 日 <= 31)) return "扣款日要填 1～31";
  if (!/^\d{4}-\d{2}$/.test(開始) || 開始 < 定額開始框.min || 開始 > 定額開始框.max) {
    return `開始月份要在 ${定額年月(定額開始框.min)}～${定額年月(定額開始框.max)} 之間（股價資料只有最近一年）`;
  }
  return "";
}

// 新增
定額表單.addEventListener("submit", (事件) => {
  事件.preventDefault();   // 不要讓瀏覽器真的送出表單（會重新整理頁面）
  const 計畫 = 定額讀表單(定額表單);
  const 錯 = 定額檢查(計畫);
  if (錯) { 定額提示.className = "hold-hint bad"; 定額提示.textContent = 錯; return; }
  定額計畫們.push(計畫);
  定額儲存();
  定額代號框.value = "";
  定額更新提示();
  定額編輯中 = null;
  定額畫();
});

// 卡片裡的修改表單：儲存
定額清單區.addEventListener("submit", (事件) => {
  const 表單 = 事件.target.closest("[data-dca-form]");
  if (!表單) return;
  事件.preventDefault();
  const 第幾 = Number(表單.dataset.dcaForm);
  const 計畫 = 定額讀表單(表單);
  const 錯 = 定額檢查(計畫);
  if (錯) { 表單.querySelector(".dca-edit-msg").textContent = 錯; return; }
  if (!定額計畫們[第幾]) return;
  定額計畫們[第幾] = 計畫;
  定額儲存();
  定額編輯中 = null;
  定額畫();
});

function 定額開始編輯(第幾) {
  if (!定額計畫們[第幾]) return;
  定額編輯中 = 第幾;   // 一次只改一張：點另一張的 ✎，原本那張就取消
  if (定額全部改中) { 定額全部改中 = false; 定額畫全部改(); }   // 同時只開一個修改表單
  定額畫卡片們();
  const 代號框 = 定額清單區.querySelector('[data-dca-form] input[name="代號"]');
  if (代號框) 代號搜尋(代號框, undefined, { 顯示名稱: true });
  const 框 = 定額清單區.querySelector('[data-dca-form] input[name="金額"]');
  if (框) { 框.focus({ preventScroll: true }); 框.select(); }
}
function 定額結束編輯() {
  if (定額編輯中 == null) return;
  定額編輯中 = null;
  定額畫卡片們();
}

// ===== 5. 全部一起改：金額、扣款日、開始月份、配息，一次套用到所有計畫 =====
//   每一欄「留空／不改」就保留各計畫原本的設定；全部計畫原本一樣的欄位，先把那個值填好
//   代號不能一起改（每個計畫買的股票本來就不同）
const 定額全部改區 = document.getElementById("dca-batch");
let 定額全部改中 = false;

function 定額畫全部改() {
  const 計畫們 = 定額計畫們;
  定額清單區.classList.toggle("can-drag", 定額可以拖());   // 開著「全部一起改」時藏起拖動把手
  定額全部改區.hidden = 計畫們.length < 2;   // 只有 1 個計畫，用卡片上的 ✎ 就好
  if (計畫們.length < 2) { 定額全部改中 = false; return; }
  if (!定額全部改中) {
    定額全部改區.innerHTML = `<button class="ghost-btn dca-batch-btn" type="button" data-dca-batch-open>✎ 全部一起改（${計畫們.length} 個計畫）</button>`;
    return;
  }
  // 大家都一樣就回傳那個值，不一樣回傳 null（欄位留空、寫「各自不同」）
  const 一樣 = (欄) => (計畫們.every((x) => x[欄] === 計畫們[0][欄]) ? 計畫們[0][欄] : null);
  const 金額 = 一樣("金額"), 日 = 一樣("日"), 開始 = 一樣("開始"), 再投入 = 一樣("再投入");
  const 提示 = (值) => (值 == null ? ' placeholder="各自不同"' : "");
  定額全部改區.innerHTML = `
    <form class="board hold-form dca-edit-form dca-batch-form" data-dca-batch-form autocomplete="off">
      <div class="dca-edit-title"><b>全部一起改</b><span class="code">${計畫們.length} 個計畫・留空的欄位不改</span></div>
      <label><span>每月金額（元）</span><input name="金額" type="number" inputmode="numeric" min="100" step="100" value="${金額 ?? ""}"${提示(金額)}></label>
      <label><span>每月幾號扣款</span><input name="日" type="number" inputmode="numeric" min="1" max="31" step="1" value="${日 ?? ""}"${提示(日)}></label>
      <label><span>從哪個月開始</span><input name="開始" type="month" min="${定額開始框.min}" max="${定額開始框.max}" value="${開始 != null && 開始 >= 定額開始框.min ? 開始 : ""}"></label>
      <label><span>配息</span><select name="再投入">
        <option value="">${再投入 == null ? "各自不同（不改）" : "不改"}</option>
        <option value="0">全部領現金</option><option value="1">全部再投入</option>
      </select></label>
      <p class="hold-hint bad dca-edit-msg"></p>
      <div class="hold-buttons">
        <button class="hold-submit" type="submit">全部套用</button>
        <button class="ghost-btn" type="button" data-dca-batch-cancel>取消</button>
      </div>
    </form>`;
}

定額全部改區.addEventListener("click", (事件) => {
  if (事件.target.closest("[data-dca-batch-open]")) {
    定額全部改中 = true;
    if (定額編輯中 != null) 定額結束編輯();   // 卡片上正在改的先取消，同時只開一個修改表單
    定額畫全部改();
    定額全部改區.querySelector('input[name="金額"]')?.focus({ preventScroll: true });
  } else if (事件.target.closest("[data-dca-batch-cancel]")) {
    定額全部改中 = false;
    定額畫全部改();
  }
});
定額全部改區.addEventListener("keydown", (事件) => {
  if (事件.key === "Escape") { 定額全部改中 = false; 定額畫全部改(); }
});

定額全部改區.addEventListener("submit", (事件) => {
  事件.preventDefault();
  const 表單 = 事件.target;
  const 值 = (名) => 表單.elements[名].value.trim();
  // 只放有填的欄位：{...舊計畫, ...要改} 就只換掉這幾欄
  const 要改 = {};
  if (值("金額")) 要改.金額 = Math.round(Number(值("金額")));
  if (值("日")) 要改.日 = Math.round(Number(值("日")));
  if (值("開始")) 要改.開始 = 值("開始");
  if (值("再投入")) 要改.再投入 = 值("再投入") === "1";
  const 訊息 = 表單.querySelector(".dca-edit-msg");
  if (!Object.keys(要改).length) { 訊息.textContent = "每一欄都是空的，沒有要改的地方"; return; }
  // 開始月份太舊（超過一年）的跟卡片修改一樣，改成最早能選的月份，不然檢查會擋下來
  const 新計畫們 = 定額計畫們.map((計畫) => {
    const 新 = { ...計畫, ...要改 };
    if (新.開始 < 定額開始框.min) 新.開始 = 定額開始框.min;
    return 新;
  });
  // 先全部檢查過才存：不會改到一半，前面的改了、後面的沒改
  for (const 計畫 of 新計畫們) {
    const 錯 = 定額檢查(計畫);
    if (錯) { 訊息.textContent = `${證券名稱(計畫.代號) || 計畫.代號}：${錯}`; return; }
  }
  定額計畫們 = 新計畫們;
  定額儲存();
  定額全部改中 = false;
  定額編輯中 = null;
  定額畫();
});

定額清單區.addEventListener("click", (事件) => {
  const 改 = 事件.target.closest("[data-dca-edit]");
  if (改) { 定額開始編輯(Number(改.dataset.dcaEdit)); return; }
  if (事件.target.closest("[data-dca-cancel]")) { 定額結束編輯(); return; }
  const 刪 = 事件.target.closest("[data-dca-remove]");
  if (刪) {
    const 計畫 = 定額計畫們[Number(刪.dataset.dcaRemove)];
    if (!計畫 || !confirm(`刪除「${證券名稱(計畫.代號) || 計畫.代號} 每月 ${逗(計畫.金額)} 元」這個計畫？`)) return;
    定額計畫們 = 定額計畫們.filter((x) => x !== 計畫);
    定額編輯中 = null;   // 刪掉以後第幾個會跑掉，正在改的就先取消
    定額儲存();
    定額畫();
    return;
  }
  // 點名稱（data-code）是打開個股總覽，交給 stock.js；其他地方點了就跳出走勢圖、比較、明細
  if (事件.target.closest("[data-code], form")) return;
  const 開 = 事件.target.closest("[data-dca-open]");
  if (開) 定額打開明細(Number(開.dataset.dcaOpen));
});
// 鍵盤：卡片上按 Enter／空白鍵打開；修改表單裡按 Esc 取消
定額清單區.addEventListener("keydown", (事件) => {
  if (事件.key === "Escape" && 事件.target.closest("[data-dca-form]")) { 定額結束編輯(); return; }
  if ((事件.key === "Enter" || 事件.key === " ") && 事件.target.matches("[data-dca-open]")) {
    事件.preventDefault();
    定額打開明細(Number(事件.target.dataset.dcaOpen));
  }
});

// 視窗：點背景或 ✕ 關閉
document.getElementById("dca-dialog").addEventListener("click", (事件) => {
  const 視窗 = 事件.currentTarget;
  if (事件.target === 視窗 || 事件.target.closest(".dialog-close")) 視窗.close();
});

// 切到這個分頁才算（要載入 data-chart.js，比較大），之後新增、刪除計畫會自己重畫
let 定額畫過 = false;
document.querySelector('#sections [data-section="dca"]').addEventListener("click", () => {
  if (定額畫過) return;
  定額畫過 = true;
  定額畫();
});
