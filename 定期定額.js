// 定期定額試算：每個月固定某一天、固定金額買一檔股票或 ETF，算出這段期間買了多少股、現在賺賠多少
// 計畫存在瀏覽器的 localStorage（跟我的持股一樣，只存在這台電腦、這個瀏覽器，不會上傳）
//   「定期定額」＝[{代號, 金額（每月）, 日（每月幾號扣款）, 開始（"2026-10"）}]
// 怎麼算：
//   1. 每個月的扣款日用那天的收盤價買；遇到假日順延到下一個交易日（券商實際多用開盤價或均價，會差一點）
//   2. 買幾股：連手續費一起不超過每月金額，買整數股（零股）；用不完的零頭不累積
//      手續費用 策略.js 的 策略手續費（使用者的券商 6 折＝0.0855%；整張最低 20 元、零股最低 1 元）
//   3. 配息：除權息紀錄.py 的 data-dividend-past.js；除權息日「前一天」就持有的股數 × 每股配多少
//      配股票的換算成錢（權值），一律當成現金領走、不再投入
//   4. 損益＝目前市值＋領到的配息－投入金額（還沒扣賣出的手續費、證交稅）
// 價格：data-chart.js 的最近 60 個交易日（chart.js 的 走勢載入），開始月份更早就再接 chart-long 的一年資料（走勢載入長）
// 這個檔案最上層的名字都用「定額」開頭，避免跟其他檔案撞名；排在 策略.js（手續費）、chart.js（載入走勢）後面

const 定額存檔名 = "定期定額";
const 定額區塊 = document.getElementById("dca-section");
const 定額表單 = document.getElementById("dca-form");
const 定額代號框 = document.getElementById("dca-code");
const 定額金額框 = document.getElementById("dca-amount");
const 定額日框 = document.getElementById("dca-day");
const 定額開始框 = document.getElementById("dca-start");
const 定額提示 = document.getElementById("dca-hint");
const 定額送出鈕 = document.getElementById("dca-submit");
const 定額取消鈕 = document.getElementById("dca-cancel");
let 定額編輯中 = null;   // 正在改第幾個計畫；null＝新增模式
const 定額清單區 = document.getElementById("dca-list");
const 定額總計區 = document.getElementById("dca-summary");

function 定額讀取() {
  try {
    const 存的 = JSON.parse(localStorage.getItem(定額存檔名));
    return Array.isArray(存的) ? 存的.filter((x) => x && /^[0-9A-Z]{4,7}$/.test(x.代號) && x.金額 > 0 && x.日 >= 1 && /^\d{4}-\d{2}$/.test(x.開始)) : [];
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

// 一次扣款：連手續費一起不能超過「金額」，先粗估股數，超過就一股一股減（跟 策略.js 的 策略算一檔 一樣）
function 定額買幾股(價, 金額) {
  let 股數 = Math.floor(金額 / (價 * (1 + 策略手續費率)));
  while (股數 > 0 && 股數 * 價 + 策略手續費(股數, 價) > 金額) 股數 -= 1;
  const 手續費 = 策略手續費(股數, 價);
  return { 價, 股數, 花費: 股數 * 價 + 手續費, 手續費 };
}

function 定額模擬(計畫, 價格) {
  const { 日期們, 收盤們 } = 價格;
  const 最後 = 日期們.length - 1;
  const 買們 = [];   // [{日期, 價, 股數, 花費, 手續費}]
  let 下次 = null;   // 還沒到的扣款日
  for (let 年月 = 計畫.開始; 年月 <= 定額本月; 年月 = 定額月份加(年月, 1)) {
    // 每月 31 號這種日子，小月就用月底
    const 月底 = new Date(Date.UTC(+年月.slice(0, 4), +年月.slice(5), 0)).getUTCDate();
    const 目標 = `${年月}-${String(Math.min(計畫.日, 月底)).padStart(2, "0")}`;
    const i = 日期們.findIndex((日期, k) => 日期 >= 目標 && 收盤們[k] != null);
    if (i < 0) { 下次 ??= 目標; continue; }    // 扣款日還沒到（或資料還沒到那天）
    if (日期們[i] > 目標 && i === 0) continue;  // 那個月的資料不夠早（開始月份比資料還舊），跳過
    if (買們.length && 買們.at(-1).日期 === 日期們[i]) continue;   // 連續假日順延撞到同一天，不重複買
    買們.push({ 日期: 日期們[i], ...定額買幾股(收盤們[i], 計畫.金額) });
  }

  // 這個月已經扣過了：下次就是下個月
  if (!下次) {
    const 下月 = 定額月份加(定額本月, 1);
    const 月底 = new Date(Date.UTC(+下月.slice(0, 4), +下月.slice(5), 0)).getUTCDate();
    下次 = `${下月}-${String(Math.min(計畫.日, 月底)).padStart(2, "0")}`;
  }
  下次 = 定額避開週末(下次);

  // 配息：除權息日前一天就持有的股數才領得到（除權息日當天買的領不到）
  const 紀錄 = (typeof 除權息紀錄資料 !== "undefined" && 除權息紀錄資料.紀錄[計畫.代號]) || [];
  const 配們 = [];   // [{日期, 每股, 類型, 股數, 金額}]
  for (const [日期, 每股, 類型] of 紀錄) {
    if (日期 > 日期們[最後]) continue;
    const 股數 = 買們.filter((x) => x.日期 < 日期).reduce((s, x) => s + x.股數, 0);
    if (股數 > 0) 配們.push({ 日期, 每股, 類型, 股數, 金額: Math.floor(股數 * 每股) });
  }

  const 投入 = 買們.reduce((s, x) => s + x.花費, 0);
  const 股數 = 買們.reduce((s, x) => s + x.股數, 0);
  const 現價 = 收盤們[最後] ?? [...收盤們].reverse().find((x) => x != null);
  const 市值 = 股數 * 現價;
  const 配息 = 配們.reduce((s, x) => s + x.金額, 0);
  const 損益 = 市值 + 配息 - 投入;

  // 走勢：每天的「投入累計」和「資產＝市值＋已領配息」，從第一次扣款那天開始
  const 線 = [];
  if (買們.length) {
    let 累投 = 0, 累股 = 0, 累配 = 0, b = 0, d = 0;
    for (let k = 日期們.indexOf(買們[0].日期); k <= 最後; k++) {
      while (b < 買們.length && 買們[b].日期 === 日期們[k]) { 累投 += 買們[b].花費; 累股 += 買們[b].股數; b++; }
      while (d < 配們.length && 配們[d].日期 <= 日期們[k]) { 累配 += 配們[d].金額; d++; }
      if (收盤們[k] != null) 線.push([日期們[k], 累投, 累股 * 收盤們[k] + 累配]);
    }
  }

  // 接下來要除權息（data-dividend.js 的預告），提醒一下
  const 預告 = ((typeof 除權息資料 !== "undefined" && 除權息資料.全部[計畫.代號]) || [])
    .filter(([日期]) => 日期 > 日期們[最後]);

  return { 買們, 配們, 投入, 股數, 現價, 市值, 配息, 損益, 報酬率: 投入 > 0 ? (損益 / 投入) * 100 : 0, 線, 下次, 預告 };
}

// ===== 3. 畫面 =====
// 卡片平常只顯示數字；走勢圖和明細點了才跳出視窗看（不然一張卡片佔太多版面）
// 小走勢圖：藍綠實線＝資產（市值＋配息）、灰色虛線＝投入的錢；跟漲跌無關，所以不用紅綠
function 定額小圖(線) {
  if (線.length < 2) return "";
  const 寬 = 600, 高 = 130, 上 = 8, 下 = 112, 右 = 70;
  const 值們 = 線.flatMap(([, 投, 資]) => [投, 資]);
  const 大 = Math.max(...值們), 小 = Math.min(...值們);
  const x = (i) => (i / (線.length - 1)) * (寬 - 右);
  const y = (v) => (大 === 小 ? (上 + 下) / 2 : 下 - ((v - 小) / (大 - 小)) * (下 - 上));
  const 折線 = (第幾) => 線.map((點, i) => `${x(i).toFixed(1)},${y(點[第幾]).toFixed(1)}`).join(" ");
  const 字 = (n) => (n >= 10000 ? `${(n / 10000).toFixed(n >= 100000 ? 1 : 2)} 萬` : 逗(Math.round(n)));
  return `
    <div class="dca-legend"><span class="dca-key-asset">資產（市值＋配息）</span><span class="dca-key-cost">投入的錢</span></div>
    <svg class="dca-chart" viewBox="0 0 ${寬} ${高}" role="img" aria-label="資產和投入金額的走勢">
      <polyline class="dca-cost" points="${折線(1)}"/>
      <polyline class="dca-asset" points="${折線(2)}"/>
      <text x="${寬 - 右 + 6}" y="${上 + 10}">${字(大)}</text>
      <text x="${寬 - 右 + 6}" y="${下}">${字(小)}</text>
      <text x="0" y="${高 - 2}">${月日(線[0][0])}</text>
      <text x="${寬 - 右}" y="${高 - 2}" text-anchor="end">${月日(線.at(-1)[0])}</text>
    </svg>`;
}

// 點「走勢圖、明細」跳出視窗（#dca-dialog）：放在卡片裡展開的話，兩欄排版旁邊那張會空出一大塊
function 定額打開明細(第幾) {
  const 計畫 = 定額計畫們[第幾], 結果 = 定額結果們[第幾];
  if (!計畫 || !結果) return;
  const 列們 = [
    ...結果.買們.map((x) => ({ 日期: x.日期, html: `
      <tr><td>${月日(x.日期)}</td><td>扣款買進</td><td>${定額價(x.價)}</td><td>${逗(x.股數)} 股</td><td>${定額元(x.花費)}<small>手續費 ${x.手續費}</small></td></tr>` })),
    ...結果.配們.map((x) => ({ 日期: x.日期, html: `
      <tr class="dca-div-row"><td>${月日(x.日期)}</td><td>除${x.類型}</td><td>每股 ${x.每股}</td><td>${逗(x.股數)} 股</td><td>領 ${定額元(x.金額)}</td></tr>` })),
  ].sort((a, b) => a.日期.localeCompare(b.日期));
  document.getElementById("dca-detail").innerHTML = `
    <div class="dialog-head">
      <div>
        <div class="dialog-title">${證券名稱(計畫.代號) || 計畫.代號} <span class="code">${計畫.代號}</span></div>
        <div class="tile-sub">每月 ${計畫.日} 號・${定額元(計畫.金額)}・${定額年月(計畫.開始)} 起</div>
      </div>
      <button class="dialog-close" aria-label="關閉">✕</button>
    </div>
    <div class="strategy-calc-sum">
      <div><span>投入</span><b>${定額元(結果.投入)}</b></div>
      <div><span>目前市值</span><b>${定額元(結果.市值)}</b></div>
      <div><span>領到配息</span><b>${定額元(結果.配息)}</b></div>
      <div><span>損益（含配息）</span><b class="${色(結果.損益)}">${定額號元(結果.損益)}（${號(結果.報酬率)}%）</b></div>
    </div>
    ${定額小圖(結果.線)}
    <table class="dca-table">
      <thead><tr><th>日期</th><th>事件</th><th>價格</th><th>股數</th><th>金額</th></tr></thead>
      <tbody>${列們.map((x) => x.html).join("")}</tbody>
    </table>`;
  document.getElementById("dca-dialog").showModal();
}

function 定額卡片(計畫, 第幾, 結果) {
  const 名稱 = 證券名稱(計畫.代號) || 計畫.代號;
  const 編輯 = 第幾 === 定額編輯中 ? " dca-editing" : "";
  const 說明 = `每月 ${計畫.日} 號・${定額元(計畫.金額)}・${定額年月(計畫.開始)} 起`;
  const 刪除 = `
    <div class="hold-tools">
      <button class="watch-remove" data-dca-edit="${第幾}" aria-label="修改" title="修改">✎</button>
      <button class="watch-remove" data-dca-remove="${第幾}" aria-label="刪除" title="刪除">✕</button>
    </div>`;
  const 頭 = (右邊) => `
    <div class="watch-top">
      <div><span class="name clickable" data-code="${計畫.代號}">${名稱}</span><span class="code">${計畫.代號}</span><div class="detail">${說明}</div></div>
      ${右邊}${刪除}
    </div>`;
  if (!結果) return `<li class="watch-card dca-card${編輯}">${頭("")}<div class="detail">找不到這檔的股價資料（可能下市或改代號）。</div></li>`;
  if (!結果.買們.length) {
    return `<li class="watch-card dca-card${編輯}">${頭("")}<div class="detail">還沒有扣款${結果.下次 ? `，第一次扣款日是 ${短日期(結果.下次)}` : ""}。</div></li>`;
  }
  const 平均 = 結果.股數 ? (結果.投入 / 結果.股數) : 0;
  const 提醒們 = [
    結果.下次 ? `下次扣款 ${短日期(結果.下次)}` : "",
    ...結果.預告.map(([日期, 類型, 現金]) => `${短日期(日期)} 除${類型}${現金 ? `，每股 ${現金} 元` : ""}`),
    結果.買們.some((x) => x.股數 === 0) ? "有一次金額不夠買 1 股" : "",
  ].filter(Boolean);
  return `
    <li class="watch-card dca-card watch-${色(結果.損益) || "flat"}${編輯}">
      ${頭(`<div class="hold-pl"><b class="${色(結果.損益)}">${定額號元(結果.損益)}</b><span class="${色(結果.報酬率)}">${號(結果.報酬率)}%</span></div>`)}
      <div class="hold-grid dca-grid">
        <div><small>投入</small><b>${定額元(結果.投入)}</b></div>
        <div><small>累積股數</small><b>${逗(結果.股數)} 股</b></div>
        <div><small>平均成本</small><b>${定額價(平均)}</b></div>
        <div><small>現價</small><b>${定額價(結果.現價)}</b></div>
        <div><small>市值</small><b>${定額元(結果.市值)}</b></div>
        <div><small>配息</small><b>${定額元(結果.配息)}</b></div>
      </div>
      ${提醒們.length ? `<div class="tags">${提醒們.map((x) => `<span class="tag">${x}</span>`).join("")}</div>` : ""}
      <button class="dca-open" data-dca-open="${第幾}" type="button">走勢圖、明細（${結果.買們.length} 次扣款${結果.配們.length ? `、${結果.配們.length} 次配息` : ""}）›</button>
    </li>`;
}

function 定額畫總計(結果們) {
  const 有 = 結果們.filter((x) => x && x.買們.length);
  if (!有.length) { 定額總計區.hidden = true; return; }
  const 加 = (欄) => 有.reduce((s, x) => s + x[欄], 0);
  const 投入 = 加("投入"), 市值 = 加("市值"), 配息 = 加("配息"), 損益 = 加("損益");
  定額總計區.hidden = false;
  定額總計區.innerHTML = `
    <div class="board-head"><h2>全部計畫合計</h2></div>
    <div class="strategy-calc-sum">
      <div><span>投入</span><b>${定額元(投入)}</b></div>
      <div><span>目前市值</span><b>${定額元(市值)}</b></div>
      <div><span>領到配息</span><b>${定額元(配息)}</b></div>
      <div><span>損益（含配息）</span><b class="${色(損益)}">${定額號元(損益)}（${號(投入 ? (損益 / 投入) * 100 : 0)}%）</b></div>
    </div>`;
}

let 定額結果們 = [];   // 最後一次算好的結果（跳出視窗用，不用再算一次）
let 定額畫第幾次 = 0;   // 連續按很快時，只畫最後一次的結果
async function 定額畫() {
  const 這次 = ++定額畫第幾次;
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
  定額清單區.innerHTML = 定額計畫們.map((計畫, i) => 定額卡片(計畫, i, 結果們[i])).join("");
}

// ===== 4. 表單 =====
function 定額更新提示() {
  const 代號 = 定額代號框.value.trim().toUpperCase();
  const 名稱 = 代號 && 證券名稱(代號);
  const 行情 = 名稱 && 證券行情(代號);
  定額提示.className = "hold-hint" + (代號 && !名稱 ? " bad" : 名稱 ? " ok" : "");
  定額提示.textContent = !代號 ? "例如 0056、00878、2330；ETF 和個股都可以"
    : !名稱 ? "找不到這個代號（上市、上櫃的個股和 ETF 才有）"
    : `${名稱}・今天收盤 ${行情 ? 定額價(行情.收盤) : "—"}`;
}
定額代號框.addEventListener("input", 定額更新提示);
定額更新提示();

定額表單.addEventListener("submit", (事件) => {
  事件.preventDefault();   // 不要讓瀏覽器真的送出表單（會重新整理頁面）
  const 代號 = 定額代號框.value.trim().toUpperCase();
  const 金額 = Math.round(Number(定額金額框.value));
  const 日 = Math.round(Number(定額日框.value));
  const 開始 = 定額開始框.value;
  if (!證券名稱(代號)) { 定額更新提示(); 定額代號框.focus(); return; }
  if (!(金額 >= 100)) { alert("每月金額至少 100 元（券商定期定額通常最低 1,000 或 3,000 元）"); 定額金額框.focus(); return; }
  if (!(日 >= 1 && 日 <= 31)) { alert("扣款日要填 1～31"); 定額日框.focus(); return; }
  if (!/^\d{4}-\d{2}$/.test(開始) || 開始 < 定額開始框.min || 開始 > 定額開始框.max) {
    alert(`開始月份要在 ${定額年月(定額開始框.min)}～${定額年月(定額開始框.max)} 之間（股價資料只有最近一年）`);
    定額開始框.focus();
    return;
  }
  if (定額編輯中 != null && 定額計畫們[定額編輯中]) 定額計畫們[定額編輯中] = { 代號, 金額, 日, 開始 };   // 修改：換掉原本那個
  else 定額計畫們.push({ 代號, 金額, 日, 開始 });
  定額儲存();
  定額結束編輯();
  定額畫();
});

// ✎ 修改：把那個計畫的內容填回上面的表單，按鈕變成「儲存修改」，改完按下去就換掉原本的計畫
function 定額開始編輯(第幾) {
  const 計畫 = 定額計畫們[第幾];
  if (!計畫) return;
  定額編輯中 = 第幾;
  定額代號框.value = 計畫.代號;
  定額金額框.value = 計畫.金額;
  定額日框.value = 計畫.日;
  // 開始月份太舊（超過一年，資料已經沒有了）就改成最早能選的月份
  定額開始框.value = 計畫.開始 < 定額開始框.min ? 定額開始框.min : 計畫.開始;
  定額送出鈕.textContent = "儲存修改";
  定額取消鈕.hidden = false;
  定額更新提示();
  定額清單區.querySelectorAll(".dca-card").forEach((卡, i) => 卡.classList.toggle("dca-editing", i === 第幾));
  定額表單.scrollIntoView({ behavior: "smooth", block: "nearest" });
  定額金額框.focus({ preventScroll: true });
}

function 定額結束編輯() {
  定額編輯中 = null;
  定額代號框.value = "";
  定額送出鈕.textContent = "試算";
  定額取消鈕.hidden = true;
  定額更新提示();
  定額清單區.querySelectorAll(".dca-editing").forEach((卡) => 卡.classList.remove("dca-editing"));
}
定額取消鈕.addEventListener("click", 定額結束編輯);

定額清單區.addEventListener("click", (事件) => {
  const 開 = 事件.target.closest("[data-dca-open]");
  if (開) { 定額打開明細(Number(開.dataset.dcaOpen)); return; }
  const 改 = 事件.target.closest("[data-dca-edit]");
  if (改) { 定額開始編輯(Number(改.dataset.dcaEdit)); return; }
  const 刪 = 事件.target.closest("[data-dca-remove]");
  if (!刪) return;
  const 計畫 = 定額計畫們[Number(刪.dataset.dcaRemove)];
  if (!計畫 || !confirm(`刪除「${證券名稱(計畫.代號) || 計畫.代號} 每月 ${逗(計畫.金額)} 元」這個計畫？`)) return;
  定額計畫們 = 定額計畫們.filter((x) => x !== 計畫);
  定額結束編輯();   // 刪掉以後第幾個會跑掉，正在改的就先取消
  定額儲存();
  定額畫();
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
