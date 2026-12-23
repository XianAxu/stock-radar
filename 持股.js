// 我的持股：輸入買了哪一檔、幾股、平均成本，用今天收盤價算市值和損益
// 清單存在瀏覽器的 localStorage（跟自選股一樣，只存在這台電腦、這個瀏覽器）
// 用到 工具.js 的：號、色、逗、號逗；stock.js 的：證券名稱、證券行情、是ETF
// 這個檔案最上層的名字都用「持股」開頭，避免跟其他檔案撞名

// ===== 1. 讀取、儲存 =====
// 存的格式：[{ 代號: "2330", 股數: 1000, 成本: 580.5, 停損: 520, 目標: 700 }, ...]（成本＝每股平均買進價；停損、目標選填，沒填就沒有這個欄位）
const 持股存檔名 = "我的持股";

// 台股的交易成本（算「賣掉大概實拿多少」用）：
//   工具.js 的 交易賣出費用＝手續費（0.0855%，整張最低 20 元、零股最低 1 元）＋證交稅（股票 0.3%、ETF 0.1%）
//     例如 1,500 股要賣兩筆：整股 1 張＋零股 500 股，手續費、證交稅都分開算

const 持股像代號 = (c) => typeof c === "string" && /^\d{4,6}[A-Z]?$/.test(c);
const 持股合理 = (x) => 持股像代號(x?.代號) && Number.isFinite(x.股數) && x.股數 > 0 && Number.isFinite(x.成本) && x.成本 > 0;

const 持股正數 = (n) => Number.isFinite(n) && n > 0;

function 持股讀取() {
  try {
    const 存的 = JSON.parse(localStorage.getItem(持股存檔名));
    if (Array.isArray(存的)) return 存的.filter(持股合理).map(({ 代號, 股數, 成本, 停損, 目標 }) => ({
      代號, 股數, 成本,
      ...(持股正數(停損) ? { 停損 } : {}),
      ...(持股正數(目標) ? { 目標 } : {}),
    }));
  } catch {}
  return [];
}
let 持股清單 = 持股讀取();
let 持股編輯中 = null;          // 正在改哪一檔（代號）；null＝新增模式
// 排序存在 localStorage 的「持股排序」；預設「我的順序」＝持股清單存的順序（可以拖動調整）
const 持股排序存檔名 = "持股排序";
let 持股目前排序 = (() => { try { return localStorage.getItem(持股排序存檔名) || "我的順序"; } catch { return "我的順序"; } })();

function 持股儲存() {
  try { localStorage.setItem(持股存檔名, JSON.stringify(持股清單)); } catch {}
}

// ===== 2. 計算 =====
// 一檔的各種數字；今天沒有行情（下市、改代號）就回傳 null 的現價，畫面上另外處理
function 持股計算({ 代號, 股數, 成本, 停損, 目標 }) {
  const 行情 = 證券行情(代號);
  const 總成本 = 股數 * 成本;
  if (!行情) return { 代號, 股數, 成本, 總成本, 停損, 目標, 現價: null };
  const 市值 = 股數 * 行情.收盤;
  const 帳面損益 = 市值 - 總成本;
  // 賣掉的費用：手續費＋證交稅（工具.js 的 交易賣出費用）
  const 賣出費用 = 交易賣出費用(代號, 股數, 行情.收盤);
  // 損益＝扣掉賣出費用後的「預估損益」，跟券商 App 顯示的算法一樣（手續費用 6 折）
  const 損益 = 帳面損益 - 賣出費用;
  return {
    代號, 股數, 成本, 總成本, 市值, 損益, 帳面損益, 停損, 目標,
    現價: 行情.收盤,
    漲幅: 行情.漲幅,
    報酬率: (損益 / 總成本) * 100,
    今日損益: 股數 * 行情.漲跌,
    賣出費用,
  };
}

// 金額：四捨五入到元、加千分位
const 持股元 = (n) => 逗(Math.round(n));
const 持股號元 = (n) => 號逗(Math.round(n));
// 成本價最多顯示兩位小數（580 → "580"、580.5 → "580.5"）
const 持股價 = (n) => n.toLocaleString("zh-TW", { maximumFractionDigits: 2 });

// ===== 3. 畫面 =====
// 上面的總覽：四張小卡（總市值、總損益、今日損益、賣掉實拿）
function 持股畫總覽(算好的) {
  const 區 = document.getElementById("hold-summary");
  const 有價 = 算好的.filter((x) => x.現價 != null);
  if (!有價.length) { 區.hidden = true; return; }
  const 加總 = (欄) => 有價.reduce((s, x) => s + x[欄], 0);
  const 市值 = 加總("市值"), 成本 = 加總("總成本"), 損益 = 加總("損益"), 今日 = 加總("今日損益"), 費用 = 加總("賣出費用");
  const 報酬率 = (損益 / 成本) * 100;
  const 昨天市值 = 市值 - 今日;
  const 今日率 = 昨天市值 > 0 ? (今日 / 昨天市值) * 100 : 0;
  const 卡 = (標題, 主, 副, 數值) => `
    <div class="market-card ${數值 > 0 ? "market-up" : 數值 < 0 ? "market-down" : ""}">
      <div class="label">${標題}</div>
      <div class="market-main">${主}</div>
      <div class="market-sub">${副}</div>
    </div>`;
  區.innerHTML = `
    <div class="board-head">
      <h2>持股總覽</h2>
      <span class="market-date">收盤價 ${量能資料.日期}</span>
    </div>
    <div class="market-cards">
      ${卡("總市值", `<b>${持股元(市值)}</b>`, `<span class="market-item">成本 ${持股元(成本)}</span><span class="market-item">${有價.length} 檔</span>`, 0)}
      ${卡("預估損益", `<b class="${色(損益)}">${持股號元(損益)}</b>`, `<span class="market-item">報酬率 <b class="${色(報酬率)}">${號(報酬率)}%</b></span><span class="market-item">未扣費 ${持股號元(損益 + 費用)}</span>`, 損益)}
      ${卡("今日損益", `<b class="${色(今日)}">${持股號元(今日)}</b>`, `<span class="market-item">今天 <b class="${色(今日率)}">${號(今日率)}%</b></span>`, 今日)}
      ${卡("全部賣掉約實拿", `<b>${持股元(市值 - 費用)}</b>`, `<span class="market-item">賣出費用約 ${持股元(費用)}</span>`, 0)}
    </div>
    ${持股比重圈(有價, 市值)}
    ${持股集中(有價, 市值)}
    <p class="ov-hint">「預估損益」跟券商 App 一樣，已扣掉賣出手續費（0.1425% 打 6 折＝0.0855%；整張最低 20 元、零股最低 1 元，分開算）和證交稅（股票 0.3%、ETF 0.1%）。成本請填券商 App 上的「成本均價」，它已經含買進手續費。</p>`;
  區.hidden = false;
  // 有些瀏覽器不會自動重繪 innerHTML 裡的 SVG（圈的形狀不更新），強制觸發一次
  const 圈SVG = 區.querySelector(".hold-donut svg");
  if (圈SVG) { 圈SVG.style.display = "none"; 圈SVG.offsetHeight; 圈SVG.style.display = ""; }
}

// 持股比重的甜甜圈圖：市值最大的 6 檔各一塊，其他合成「其他」
// 顏色刻意不用紅綠（紅綠在這裡代表漲跌），用藍綠、紫、黃、橘…
const 持股圈色們 = ["#45c9e3", "#a78bfa", "#fbbf24", "#fb923c", "#6366f1", "#38bdf8", "#64748b"];
function 持股比重圈(有價, 總市值) {
  if (有價.length < 2 || 總市值 <= 0) return "";
  const 排好 = [...有價].sort((a, b) => b.市值 - a.市值);
  const 塊們 = 排好.slice(0, 6).map((x) => ({ 名稱: 證券名稱(x.代號) || x.代號, 比: x.市值 / 總市值 }));
  const 其他 = 排好.slice(6).reduce((s, x) => s + x.市值, 0);
  if (其他 > 0) 塊們.push({ 名稱: `其他 ${排好.length - 6} 檔`, 比: 其他 / 總市值 });
  // 用 SVG 圓的虛線（stroke-dasharray）畫每一塊：圓周長設成 100，比例直接當長度
  const 半徑 = 100 / (2 * Math.PI);
  let 起點 = 0;
  const 圈們 = 塊們.map((塊, i) => {
    const 長 = 塊.比 * 100;
    // 滑過時這一塊往外凸出：沿著「這一塊中間的方向」移一點點（--dx、--dy 給 CSS 用）
    const 角度 = ((起點 + 長 / 2) / 100) * 2 * Math.PI - Math.PI / 2;
    const 位移 = `--dx:${(Math.cos(角度) * 1.6).toFixed(2)}px; --dy:${(Math.sin(角度) * 1.6).toFixed(2)}px`;
    const 圈 = `<circle class="hold-slice" data-slice="${i}" style="${位移}" r="${半徑}" cx="21" cy="21" fill="none" stroke="${持股圈色們[i]}" stroke-width="7"
      stroke-dasharray="${Math.max(0, 長 - 0.4).toFixed(2)} ${(100 - 長 + 0.4).toFixed(2)}" stroke-dashoffset="${(25 - 起點).toFixed(2)}"><title>${跳脫(塊.名稱)} ${(塊.比 * 100).toFixed(1)}%</title></circle>`;
    起點 += 長;
    return 圈;
  }).join("");
  const 圖例 = 塊們.map((塊, i) => `<li data-slice="${i}"><i style="background:${持股圈色們[i]}"></i><span>${跳脫(塊.名稱)}</span><b>${(塊.比 * 100).toFixed(1)}%</b></li>`).join("");
  return `
    <div class="hold-donut">
      <svg viewBox="0 0 42 42" role="img" aria-label="持股比重">${圈們}<text x="21" y="20" class="hold-donut-n">${有價.length}</text><text x="21" y="26" class="hold-donut-t">檔</text></svg>
      <ul class="hold-donut-legend">${圖例}</ul>
    </div>`;
}

// 族群集中度：同一個族群的股票常常一起漲跌，買了 5 檔半導體其實只算押一邊
const 持股集中門檻 = 60;   // 一個族群佔 60% 以上就提醒
function 持股集中(有價, 總市值) {
  if (有價.length < 2 || 總市值 <= 0) return "";
  const 族們 = new Map();
  有價.forEach((x) => {
    const 名 = 是ETF(x.代號) ? "ETF" : 個股族群[x.代號]?.名稱 || "其他";
    const 族 = 族們.get(名) || { 名, 市值: 0, 檔: 0 };
    族.市值 += x.市值; 族.檔 += 1;
    族們.set(名, 族);
  });
  const 排好 = [...族們.values()].sort((a, b) => b.市值 - a.市值);
  const 率 = (族) => (族.市值 / 總市值) * 100;
  // 提醒只看股票族群：ETF 本來就分散在很多檔
  const 重 = 排好.find((族) => 族.名 !== "ETF" && 族.名 !== "其他" && 率(族) >= 持股集中門檻);
  return `
    <div class="hold-mix">
      <div class="hold-mix-title">各族群佔多少</div>
      ${排好.slice(0, 6).map((族) => `<div class="hold-mix-row"><span>${族.名} <small>${族.檔} 檔</small></span><i><u style="width:${率(族).toFixed(1)}%"></u></i><b>${率(族).toFixed(1)}%</b></div>`).join("")}
      ${排好.length > 6 ? `<small class="hold-mix-more">還有 ${排好.length - 6} 個族群，合計 ${排好.slice(6).reduce((s, 族) => s + 率(族), 0).toFixed(1)}%</small>` : ""}
      ${重 ? `<p class="hold-mix-warn">${重.名}佔你持股的 ${率(重).toFixed(0)}%，比較集中。如果這個族群一起跌 10%，你大約會少 ${持股元(重.市值 * 0.1)} 元。</p>` : ""}
    </div>`;
}

// 卡片上的停損、目標價：顯示離現價還差幾 %；已經到了就加標籤
function 持股停損行(x) {
  if (!x.停損 && !x.目標) return "";
  const 項 = [];
  if (x.停損) {
    const 差 = (x.停損 / x.現價 - 1) * 100;
    項.push(x.現價 <= x.停損
      ? `<span class="tag down strong">已跌破停損 ${持股價(x.停損)}</span>`
      : `停損 ${持股價(x.停損)}<small>（再跌 ${Math.abs(差).toFixed(1)}%）</small>`);
  }
  if (x.目標) {
    const 差 = (x.目標 / x.現價 - 1) * 100;
    項.push(x.現價 >= x.目標
      ? `<span class="tag up strong">已到目標 ${持股價(x.目標)}</span>`
      : `目標 ${持股價(x.目標)}<small>（還差 ${差.toFixed(1)}%）</small>`);
  }
  return `<div class="hold-stops">${項.join("<span class=\"market-slash\">・</span>")}<button type="button" class="hold-stops-edit" data-hold-stops="${x.代號}" title="修改目標價、停損">✎ 改</button></div>`;
}

// ----- 卡片上直接設目標價、停損（不用打開上面的大表單） -----
//   沒設過：卡片上一顆「＋ 設定目標價、停損」；設過：目標／停損那行後面的「✎ 改」
//   點了卡片原地變成小表單，下面列參考價位（點一下填進去）；只是位置、不是建議
let 持股設價中 = null;   // 正在設哪一檔（代號）

// 目標價的參考位置：近 60 日最高收盤、52 週高點、成本 +10%／+20%（走勢資料沒載好就只有成本那兩個）
function 持股目標參考們(x) {
  const 走 = typeof 走勢資料 !== "undefined" ? 走勢資料.全部[x.代號] : null;
  const 收們 = 走 ? 走[0].filter((v) => v != null) : [];
  const 年 = 走?.[5] || [];
  return [
    收們.length >= 20 ? ["近 60 日最高", Math.max(...收們)] : null,
    年[0] ? ["52 週高點", 年[0]] : null,
    ["成本 +10%", x.成本 * 1.1],
    ["成本 +20%", x.成本 * 1.2],
  ].filter(Boolean);
}

function 持股設價區(x) {
  if (持股設價中 !== x.代號) {
    return x.停損 || x.目標 ? 持股停損行(x)
      : `<button type="button" class="hold-stops-add" data-hold-stops="${x.代號}">＋ 設定目標價、停損</button>`;
  }
  // 走勢資料還沒載入：先載入，好了再畫一次（參考價位才有近 60 日、52 週）
  if (typeof 走勢資料 === "undefined" && typeof 走勢載入 === "function") 走勢載入().then(() => { if (持股設價中 === x.代號) 持股畫(); }).catch(() => {});
  const 鈕們 = (價位們, 欄) => 價位們.map(([名, v]) => {
    const 價 = +v.toFixed(2);
    const 差 = (價 / x.現價 - 1) * 100;
    return `<button type="button" class="hold-level" data-stops-fill="${欄}" data-value="${價}">${名} <b>${持股價(價)}</b><small>${號(差, 1)}%</small></button>`;
  }).join("");
  const 停損參考 = 持股參考價位們(x.代號) || [];
  return `
    <form class="hold-stops-form" data-hold-stops-form="${x.代號}" autocomplete="off">
      <label><span>目標價（漲到就提醒）</span><input name="目標" type="number" inputmode="decimal" min="0" step="any" value="${x.目標 ?? ""}" placeholder="不設就留空"></label>
      <label><span>停損價（跌到就提醒）</span><input name="停損" type="number" inputmode="decimal" min="0" step="any" value="${x.停損 ?? ""}" placeholder="不設就留空"></label>
      <div class="hold-stops-refs"><span class="hold-levels-title">目標參考：</span>${鈕們(持股目標參考們(x), "目標")}</div>
      ${停損參考.length ? `<div class="hold-stops-refs"><span class="hold-levels-title">停損參考：</span>${鈕們(停損參考, "停損")}</div>` : ""}
      <small class="hold-levels-note">現價 ${持股價(x.現價)}。這些只是常被拿來參考的位置，不是建議；目標、停損設多少由你決定。</small>
      <p class="hold-hint bad hold-stops-msg"></p>
      <div class="hold-buttons">
        <button class="hold-submit" type="submit">儲存</button>
        <button class="ghost-btn" type="button" data-hold-stops-cancel>取消</button>
      </div>
    </form>`;
}

// 卡片上的筆記：寫過就顯示當時的理由（最多一行），沒寫過是一顆按鈕（筆記.js 處理點擊）
function 持股筆記鈕(代號) {
  if (typeof 筆記畫 !== "function") return "";
  const 筆記 = 筆記們.filter((x) => x.代號 === 代號 && !x.檢討).at(-1);
  return 筆記 ? `<button type="button" class="note-peek" data-note-code="${代號}" title="看筆記、修改">買進理由：${跳脫(筆記.理由 || "還沒寫")}</button>`
    : `<button type="button" class="hold-stops-add" data-note-code="${代號}">＋ 寫下買進理由</button>`;
}

// 一檔一張卡片：左邊色帶跟著「損益」變色（不是今天漲跌）
function 持股卡片(x, 總市值) {
  const 名稱 = 證券名稱(x.代號) || x.代號;
  const 按鈕們 = `
    <div class="hold-tools">
      <button class="watch-remove hold-sell" data-hold-sell="${x.代號}" aria-label="記錄賣出" title="記錄賣出（已實現損益）">賣</button>
      <button class="watch-remove" data-hold-edit="${x.代號}" aria-label="修改" title="修改">✎</button>
      <button class="watch-remove" data-hold-remove="${x.代號}" aria-label="刪除" title="刪除">✕</button>
    </div>`;
  if (x.現價 == null) {
    return `
      <li class="watch-card hold-card" data-order="${x.代號}">
        <div class="watch-top">${拖動把手()}<div><span class="name">${名稱}</span><span class="code">${x.代號}</span></div>${按鈕們}</div>
        <div class="detail">今天沒有這檔的收盤價（可能下市或改代號）。持有 ${股數字(x.股數)}，成本 ${持股價(x.成本)}</div>
      </li>`;
  }
  const 比重 = 總市值 > 0 ? (x.市值 / 總市值) * 100 : 0;
  return `
    <li class="watch-card hold-card clickable watch-${色(x.損益) || "flat"}" data-code="${x.代號}" data-order="${x.代號}">
      <div class="watch-top">
        ${拖動把手()}
        <div>
          <span class="name">${名稱}</span><span class="code">${x.代號}</span>
          <div class="detail">${股數字(x.股數)}・比重 ${比重.toFixed(1)}%</div>
        </div>
        <div class="hold-pl">
          <b class="${色(x.損益)}">${持股號元(x.損益)}</b>
          <span class="${色(x.報酬率)}">${號(x.報酬率)}%</span>
        </div>
        ${按鈕們}
      </div>
      ${持股設價區(x)}
      ${持股筆記鈕(x.代號)}
      <div class="hold-grid">
        <div><small>成本</small><b>${持股價(x.成本)}</b></div>
        <div><small>現價</small><b>${持股價(x.現價)}</b></div>
        <div><small>市值</small><b>${持股元(x.市值)}</b></div>
        <div><small>今日</small><b class="${色(x.今日損益)}">${持股號元(x.今日損益)}</b></div>
      </div>
    </li>`;
}

const 持股排序們 = {
  我的順序: null,   // 不排，照 持股清單 的順序
  損益: (x) => x.損益,
  報酬率: (x) => x.報酬率,
  市值: (x) => x.市值,
  今日: (x) => x.今日損益,
};

function 持股畫() {
  const 算好的 = 持股清單.map(持股計算);
  持股畫總覽(算好的);
  if (typeof 健檢畫 === "function") 健檢畫();   // 持股健檢（健檢.js）
  if (typeof 對照畫 === "function") 對照畫();   // 策略對照（對照.js）跟著持股一起更新
  if (typeof 總覽畫 === "function") 總覽畫();   // 總覽首頁的持股摘要、停損提醒
  if (typeof 資產記 === "function") 資產記();   // 我的資產走勢（資產.js）：持股有變就記下來
  if (typeof 股息畫 === "function") 股息畫();   // 一年大概領多少股息（股息.js）
  if (typeof 筆記畫 === "function") 筆記畫();   // 買賣筆記（筆記.js）
  if (typeof 已實現畫 === "function") 已實現畫();   // 已實現損益（已實現.js）：記了賣出要一起重畫

  // 大分頁按鈕上顯示檔數
  const 分頁按鈕 = document.querySelector('#sections [data-section="hold"]');
  if (分頁按鈕) 分頁按鈕.textContent = 持股清單.length ? `我的持股 (${持股清單.length})` : "我的持股";

  if (!(持股目前排序 in 持股排序們)) 持股目前排序 = "我的順序";
  document.getElementById("hold-sort").hidden = 持股清單.length < 2;
  document.getElementById("hold-sort-hint").innerHTML = 持股目前排序 === "我的順序" ? "按住卡片左邊的 <b>⋮⋮</b> 拖動排順序" : "";
  document.querySelectorAll("#hold-sort button").forEach((按鈕) => {
    按鈕.classList.toggle("active", 按鈕.dataset.sort === 持股目前排序);
  });

  const 清單 = document.getElementById("hold-list");
  if (!持股清單.length) {
    清單.innerHTML = `
      <li class="watch-empty">
        <b>還沒有持股</b>
        <p>在上面輸入股票代號、股數和成本（每股均價或總成本都可以），按「加入」就會用今天的收盤價幫你算損益。</p>
        <p class="detail">資料只存在這個瀏覽器裡，換電腦或清除瀏覽資料就會不見。</p>
      </li>`;
    return;
  }
  const 總市值 = 算好的.reduce((s, x) => s + (x.市值 || 0), 0);
  const 取值 = 持股排序們[持股目前排序];
  // 「我的順序」才能拖動：清單加上 can-drag，CSS 才顯示把手
  清單.classList.toggle("can-drag", !取值 && 持股清單.length >= 2);
  // 沒有行情的排最後（我的順序不排）
  const 順序 = !取值 ? 算好的 : [...算好的].sort((a, b) => {
    if (a.現價 == null) return 1;
    if (b.現價 == null) return -1;
    return 取值(b) - 取值(a);
  });
  清單.innerHTML = 順序.map((x) => 持股卡片(x, 總市值)).join("");
}

// ===== 4. 輸入表單 =====
const 持股表單 = document.getElementById("hold-form");
const 持股代號框 = document.getElementById("hold-code");
const 持股股數框 = document.getElementById("hold-shares");
const 持股成本框 = document.getElementById("hold-cost");
const 持股提示 = document.getElementById("hold-hint");
const 持股送出鈕 = document.getElementById("hold-submit");
const 持股取消鈕 = document.getElementById("hold-cancel");
const 持股停損框 = document.getElementById("hold-stop");
const 持股目標框 = document.getElementById("hold-target");
const 持股價位區 = document.getElementById("hold-levels");

// 成本的填法：「均價」＝每股平均成本、「總成本」＝這一檔一共花了多少（券商 App 上的「投資成本」）
// 不管怎麼填，存起來都是「每股成本」（不四捨五入），總成本 ÷ 股數 算出來的小數全部留著，才不會有誤差
// 選哪一種記在 localStorage，下次打開還是同一種
const 持股填法存檔名 = "持股成本填法";
let 持股填法 = 讀設定(持股填法存檔名) === "總成本" ? "總成本" : "均價";
let 持股編輯填的 = null;   // 修改時，成本欄一開始填的字（沒動過就沿用原本精確的成本）

function 持股畫填法() {
  document.querySelectorAll("[data-cost-mode]").forEach((按鈕) => {
    const 選到 = 按鈕.dataset.costMode === 持股填法;
    按鈕.classList.toggle("active", 選到);
    按鈕.setAttribute("aria-pressed", 選到);
  });
  持股成本框.placeholder = 持股填法 === "均價" ? "例如 580.5" : "例如 20457";
}

// 把一筆持股的成本，照目前的填法填進成本欄（修改時用）
function 持股填成本(x) {
  持股成本框.value = 持股填法 === "均價"
    ? String(Math.round(x.成本 * 10000) / 10000)     // 均價最多顯示 4 位小數
    : String(Math.round(x.股數 * x.成本));           // 總成本到元
  持股編輯填的 = 持股成本框.value;
}

document.querySelectorAll("[data-cost-mode]").forEach((按鈕) => {
  按鈕.onclick = () => {
    const 新填法 = 按鈕.dataset.costMode;
    if (新填法 === 持股填法) return;
    const 舊值 = Number(持股成本框.value);
    const 股數 = Number(持股股數框.value);
    const 原本 = 持股編輯中 && 持股清單.find((x) => x.代號 === 持股編輯中);
    const 沒動過 = 原本 && 持股成本框.value === 持股編輯填的;
    持股填法 = 新填法;
    try { localStorage.setItem(持股填法存檔名, 持股填法); } catch {}
    持股畫填法();
    // 已經填了數字：幫忙換算成另一種填法，不用重打
    if (沒動過) 持股填成本(原本);
    else if (舊值 > 0 && 股數 > 0) {
      持股成本框.value = 持股填法 === "總成本"
        ? String(Math.round(舊值 * 股數))
        : String(Math.round((舊值 / 股數) * 10000) / 10000);
    }
    持股更新提示();
  };
});

// 代號框打字時，下面即時顯示股票名稱和今天收盤價，打錯馬上看得出來
function 持股更新提示() {
  // 打的是名稱（例如「台積電」）也認得；打到一半的字就照原樣（下面會跳出搜尋清單）
  const 代號 = 代號從字(持股代號框.value) || 持股代號框.value.trim().toUpperCase();
  if (!代號) { 持股提示.textContent = "1 張 = 1,000 股；零股直接輸入股數，例如 150"; 持股提示.className = "hold-hint"; 持股價位區.hidden = true; return; }
  const 名稱 = 證券名稱(代號);
  const 行情 = 證券行情(代號);
  if (名稱) {
    const 已有 = 持股清單.find((x) => x.代號 === 代號);
    const 補充 = 已有 && 持股編輯中 !== 代號 ? `（已持有 ${股數字(已有.股數)}，加入會合併、重算平均成本）` : "";
    // 填總成本時，順便顯示換算出來的每股均價，方便跟券商 App 對照
    const 股數 = Number(持股股數框.value), 成本值 = Number(持股成本框.value);
    const 換算 = 持股填法 === "總成本" && 股數 > 0 && 成本值 > 0
      ? `　每股均價 ${(成本值 / 股數).toLocaleString("zh-TW", { maximumFractionDigits: 4 })}` : "";
    持股提示.textContent = `${名稱}${行情 ? `　今天收盤 ${持股價(行情.收盤)}` : ""}${換算}${補充}`;
    持股提示.className = "hold-hint ok";
    持股畫價位(代號);
  } else if (搜尋代號們(代號).length) {
    持股提示.textContent = "從下面的清單選一檔";
    持股提示.className = "hold-hint";
    持股價位區.hidden = true;
  } else {
    持股提示.textContent = "找不到這個代號或名稱（只支援上市、上櫃的股票和 ETF）";
    持股提示.className = "hold-hint bad";
    持股價位區.hidden = true;
  }
}

// 表單平常收起來，只露出「＋ 新增持股」按鈕；還沒有任何持股時直接展開
const 持股新增鈕 = document.getElementById("hold-add-btn");
function 持股表單開關(開) {
  持股表單.hidden = !開;
  持股新增鈕.hidden = 開;
  持股取消鈕.hidden = !開 || (!持股清單.length && !持股編輯中);
}
持股新增鈕.addEventListener("click", () => {
  持股表單開關(true);
  持股代號框.focus();
});

// 參考價位：常見拿來設停損的位置（近 60 日最低收盤、20 日線、60 日線、年線、52 週低點），用今天以前的收盤價算
//   只是把位置列出來，讓你自己決定停損價；點一下會填進停損欄
//   走勢資料（data-chart.js）比較大、延遲載入，第一次要等一下
function 持股參考價位們(代號) {
  const 走 = typeof 走勢資料 !== "undefined" ? 走勢資料.全部[代號] : null;
  if (!走) return null;
  const 收們 = 走[0].filter((v) => v != null);
  if (收們.length < 20) return null;
  const 平均 = (n) => (收們.length >= n ? 收們.slice(-n).reduce((a, b) => a + b, 0) / n : null);
  const 年 = 走[5] || [];
  return [
    ["近 60 日最低", Math.min(...收們)],
    ["20 日線", 平均(20)],
    ["60 日線", 平均(60)],
    ["年線", 年[2]],
    ["52 週低點", 年[1]],
  ].filter(([, v]) => v != null);
}
function 持股畫價位(代號) {
  const 行情 = 證券行情(代號);
  if (!行情) { 持股價位區.hidden = true; return; }
  const 價位們 = 持股參考價位們(代號);
  if (!價位們) {
    // 還沒載入：先載入再畫一次（載入失敗就不顯示）
    if (typeof 走勢資料 === "undefined" && typeof 走勢載入 === "function") {
      走勢載入().then(() => { if (代號從字(持股代號框.value) === 代號) 持股畫價位(代號); }).catch(() => {});
    }
    持股價位區.hidden = true;
    return;
  }
  const 現價 = 行情.收盤;
  持股價位區.innerHTML = `<span class="hold-levels-title">參考價位（點一下填進停損欄）：</span>` +
    價位們.map(([名, v]) => {
      const 差 = (v / 現價 - 1) * 100;
      return `<button type="button" class="hold-level" data-level="${+v.toFixed(2)}">${名} <b>${持股價(+v.toFixed(2))}</b><small>${號(差, 1)}%</small></button>`;
    }).join("") +
    `<small class="hold-levels-note">這些是很多人拿來參考的支撐位置，不是建議；停損設多少，要看你能承受跌多少。</small>`;
  持股價位區.hidden = false;
}
持股價位區.addEventListener("click", (事件) => {
  const 鈕 = 事件.target.closest("[data-level]");
  if (鈕) 持股停損框.value = 鈕.dataset.level;
});

function 持股清空表單() {
  持股編輯中 = null;
  持股編輯填的 = null;
  持股表單.reset();
  持股代號框.disabled = false;
  持股送出鈕.textContent = "加入";
  持股更新提示();
  持股表單開關(持股清單.length === 0);
}

持股代號框.addEventListener("input", 持股更新提示);
代號搜尋(持股代號框, 持股更新提示);   // 打中文名稱也能找（stock.js），選了就填代號
持股股數框.addEventListener("input", 持股更新提示);
持股成本框.addEventListener("input", 持股更新提示);

持股表單.addEventListener("submit", (事件) => {
  事件.preventDefault();   // 不要讓瀏覽器真的送出表單（會重新整理頁面）
  const 代號 = 代號從字(持股代號框.value);   // 代號或完整名稱都可以
  const 股數 = Math.round(Number(持股股數框.value));
  const 填的 = Number(持股成本框.value);
  // 停損、目標：空白＝不設
  const 停損 = 持股停損框.value === "" ? null : Number(持股停損框.value);
  const 目標 = 持股目標框.value === "" ? null : Number(持股目標框.value);
  if (停損 != null && !(停損 > 0)) { alert("停損價要大於 0（不設就留空白）"); 持股停損框.focus(); return; }
  if (目標 != null && !(目標 > 0)) { alert("目標價要大於 0（不設就留空白）"); 持股目標框.focus(); return; }
  if (!證券名稱(代號)) { 持股更新提示(); 持股代號框.focus(); return; }
  if (!(股數 > 0)) { alert("股數要大於 0"); 持股股數框.focus(); return; }
  if (!(填的 > 0)) { alert("成本要大於 0"); 持股成本框.focus(); return; }

  const 已有 = 持股清單.find((x) => x.代號 === 代號);
  // 換算成「每股成本」：填總成本就除以股數（小數全部留著）
  let 成本 = 持股填法 === "均價" ? 填的 : 填的 / 股數;
  // 修改時成本欄沒動過：沿用原本精確的數字（畫面上顯示的是四捨五入過的）
  if (持股編輯中 && 持股成本框.value === 持股編輯填的) {
    成本 = 持股填法 === "均價" ? 已有.成本 : (已有.股數 * 已有.成本) / 股數;
  }
  // 設定停損、目標（空白就拿掉）
  const 設價 = (x) => {
    if (停損 != null) x.停損 = 停損; else delete x.停損;
    if (目標 != null) x.目標 = 目標; else delete x.目標;
  };
  if (持股編輯中) {
    // 修改：直接換成新的數字
    Object.assign(已有, { 股數, 成本 });
    設價(已有);
  } else if (已有) {
    // 同一檔又買：合併，平均成本＝(舊的總成本＋新的總成本) ÷ 總股數
    const 總股數 = 已有.股數 + 股數;
    已有.成本 = (已有.股數 * 已有.成本 + 股數 * 成本) / 總股數;
    已有.股數 = 總股數;
    if (停損 != null || 目標 != null) 設價(已有);   // 合併時有填才更新，沒填就沿用原本的
  } else {
    const 新的 = { 代號, 股數, 成本 };
    設價(新的);
    持股清單.push(新的);
  }
  持股儲存();
  持股清空表單();
  持股畫();
});

持股取消鈕.addEventListener("click", 持股清空表單);

// 卡片上的 ✎、✕：不要打開個股總覽（stopPropagation，跟自選股的 ✕ 一樣）
document.getElementById("hold-list").addEventListener("click", (事件) => {
  const 改 = 事件.target.closest("[data-hold-edit]");
  const 刪 = 事件.target.closest("[data-hold-remove]");
  if (!改 && !刪) return;
  事件.stopPropagation();
  if (改) {
    const x = 持股清單.find((y) => y.代號 === 改.dataset.holdEdit);
    持股編輯中 = x.代號;
    持股代號框.value = x.代號;
    持股代號框.disabled = true;     // 改的時候代號不能換，要換就刪掉重加
    持股股數框.value = x.股數;
    持股填成本(x);
    持股停損框.value = x.停損 ?? "";
    持股目標框.value = x.目標 ?? "";
    持股送出鈕.textContent = "更新";
    持股表單開關(true);
    持股更新提示();
    持股表單.scrollIntoView({ behavior: "smooth", block: "center" });
    持股股數框.focus({ preventScroll: true });
    return;
  }
  const 代號 = 刪.dataset.holdRemove;
  if (!confirm(`確定刪除 ${證券名稱(代號) || 代號} 的持股紀錄？`)) return;
  持股清單 = 持股清單.filter((x) => x.代號 !== 代號);
  if (持股編輯中 === 代號) 持股清空表單();
  持股儲存();
  持股畫();
});

document.querySelectorAll("#hold-sort button").forEach((按鈕) => {
  按鈕.onclick = () => {
    持股目前排序 = 按鈕.dataset.sort;
    try { localStorage.setItem(持股排序存檔名, 持股目前排序); } catch {}
    持股畫();
  };
});

// 卡片上的設目標價、停損：按鈕、小表單裡點任何地方都不要打開個股總覽
const 持股清單區 = document.getElementById("hold-list");
持股清單區.addEventListener("click", (事件) => {
  const 在設價 = 事件.target.closest("[data-hold-stops], .hold-stops-form");
  if (!在設價) return;
  事件.stopPropagation();
  const 開 = 事件.target.closest("[data-hold-stops]");
  if (開) {
    持股設價中 = 開.dataset.holdStops;
    持股畫();
    持股清單區.querySelector('.hold-stops-form input[name="目標"]')?.focus({ preventScroll: true });
    return;
  }
  const 填 = 事件.target.closest("[data-stops-fill]");
  if (填) { 在設價.elements[填.dataset.stopsFill].value = 填.dataset.value; return; }
  if (事件.target.closest("[data-hold-stops-cancel]")) { 持股設價中 = null; 持股畫(); }
});
持股清單區.addEventListener("keydown", (事件) => {
  if (事件.key === "Escape" && 事件.target.closest(".hold-stops-form")) { 持股設價中 = null; 持股畫(); }
});
持股清單區.addEventListener("submit", (事件) => {
  const 表單 = 事件.target.closest("[data-hold-stops-form]");
  if (!表單) return;
  事件.preventDefault();
  const x = 持股清單.find((y) => y.代號 === 表單.dataset.holdStopsForm);
  if (!x) return;
  const 讀 = (名) => (表單.elements[名].value.trim() === "" ? null : Number(表單.elements[名].value));
  const 目標 = 讀("目標"), 停損 = 讀("停損");
  const 錯 = 目標 != null && !(目標 > 0) ? "目標價要大於 0（不設就留空）"
    : 停損 != null && !(停損 > 0) ? "停損價要大於 0（不設就留空）"
    : 目標 != null && 停損 != null && 停損 >= 目標 ? "停損價應該比目標價低" : "";
  if (錯) { 表單.querySelector(".hold-stops-msg").textContent = 錯; return; }
  if (目標 != null) x.目標 = 目標; else delete x.目標;
  if (停損 != null) x.停損 = 停損; else delete x.停損;
  持股儲存();
  持股設價中 = null;
  持股畫();   // 總覽首頁的停損／目標提醒也會跟著更新
});

// 拖動排序（工具.js）：放開時照畫面上的順序存回 持股清單
拖動排序(document.getElementById("hold-list"), {
  可以拖: () => 持股目前排序 === "我的順序",
  放開: (代號們) => {
    const 新順序 = 代號們.map((c) => 持股清單.find((x) => x.代號 === c)).filter(Boolean);
    if (新順序.length !== 持股清單.length) return;   // 保險：對不起來就不存，避免弄丟持股
    持股清單 = 新順序;
    持股儲存();
    持股畫();   // 健檢、總覽首頁也照新順序
  },
});

// 在別的瀏覽器分頁改了持股，這裡也跟著更新
window.addEventListener("storage", (事件) => {
  if (事件.key !== 持股存檔名) return;
  持股清單 = 持股讀取();
  持股畫();
});

// 甜甜圈圖：滑過圖例的某一行（或圖上的某一塊），那一塊凸出來、圖例那行亮起來
function 持股圈亮(第幾塊) {
  const 圖 = document.querySelector("#hold-summary .hold-donut");
  if (!圖) return;
  圖.classList.toggle("picking", 第幾塊 != null);
  圖.querySelectorAll("[data-slice]").forEach((元素) => 元素.classList.toggle("on", 元素.dataset.slice === 第幾塊));
}
document.getElementById("hold-summary").addEventListener("mouseover", (事件) => {
  const 塊 = 事件.target.closest(".hold-donut [data-slice]");
  持股圈亮(塊 ? 塊.dataset.slice : null);
});
document.getElementById("hold-summary").addEventListener("mouseleave", () => 持股圈亮(null));

持股畫填法();
持股更新提示();
持股表單開關(持股清單.length === 0);
持股畫();
