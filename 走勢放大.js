// 走勢圖放大：個股總覽「近期走勢」右上的「⤢ 放大」，跳出一個大視窗（手機上是全螢幕）
//   1. 大圖：折線／K 線、3 個月／6 個月／1 年（跟小圖共用 走勢目前圖型）
//   2. 技術指標：疊在價格上的「均線」「布林通道」「K 線型態」，下面一格可以換成 成交量／KD／MACD／RSI／乖離率／DMI／OBV／ATR／外資／投信
//      （乖離率、DMI、OBV、ATR、K 線型態的計算在 走勢指標.js）
//   3. 自己畫線：趨勢線（點兩下）、水平線（點一下）、方框（點兩個對角），存在 localStorage 的「走勢畫線」，下次打開同一檔還在
// 資料：chart.js 的 走勢資料（60 天）＋走勢載入長（一年）＋走勢載入K（開高低）
//   指數（加權、櫃買、美股）也能用：taiex.js、美股.js 呼叫 放大打開(代號, {名稱, 副標, 日期們, 收們, 開們, 高們, 低們, 量們, 量名, 量單位})，資料直接給、不用下載
//   指標一律用「全部的資料」算完再切出要看的那段：MACD、KD 要一段時間才會穩定，切了再算會不準
// 指標和畫線只是看圖的輔助，畫面上一直寫著「不是買賣建議」
// 這個檔案最上層的名字都用「放大」開頭；排在 chart.js 後面

const 放大視窗 = document.getElementById("chart-dialog");
const 放大內容 = document.getElementById("chart-zoom");

// ===== 1. 設定（記在 localStorage，下次打開一樣） =====
const 放大下方們 = ["成交量", "KD", "MACD", "RSI", "乖離率", "DMI", "OBV", "ATR", "外資", "投信"];
const 放大設定 = (() => {
  const 預設 = { 均線: true, 布林: false, 型態: true, 下方: "成交量" };
  try { return { ...預設, ...JSON.parse(localStorage.getItem("走勢放大") || "{}") }; } catch { return 預設; }
})();
const 放大存設定 = () => { try { localStorage.setItem("走勢放大", JSON.stringify(放大設定)); } catch {} };

// 畫的線：{代號: [{種類: "趨勢" 或 "方框", 點們: [[日期, 價], [日期, 價]]} 或 {種類: "水平", 價}]}
const 放大線們 = (() => { try { return JSON.parse(localStorage.getItem("走勢畫線") || "{}") || {}; } catch { return {}; } })();
const 放大存線 = () => { try { localStorage.setItem("走勢畫線", JSON.stringify(放大線們)); } catch {} };

let 放大目前 = null;        // {代號, 日期們, 收們, 開們, 高們, 低們, 量們, 外資們, 投信們, 融資們, 指標}
let 放大畫線模式 = null;    // null（看圖）、"趨勢"、"水平"、"方框"
let 放大第一點 = null;      // 畫趨勢線、方框時，第一下點的 [日期, 價]
let 放大座標 = null;        // 最近一次畫圖的換算方式（滑鼠位置 → 第幾天、價格）
let 放大縮放 = null;        // 自己縮放、拖曳後看的那段：{末（全部資料的第幾天）, 天數}；null＝照 3 個月／6 個月／1 年按鈕
const 放大最少天 = 10;

// ===== 2. 技術指標（都用全部資料算；那天沒收盤就是 null） =====
// 指數移動平均：越近的日子比重越大（MACD 用）
function 放大EMA(值們, 天) {
  let 前 = null;
  return 值們.map((v) => (v == null ? null : (前 = 前 == null ? v : 前 + ((v - 前) * 2) / (天 + 1))));
}

// 布林通道：20 日線 ± 2 個標準差（價格大部分時間在通道裡，碰到上下緣代表短期漲跌比較多）
function 放大布林(收們, 天 = 20, 倍 = 2) {
  const 中 = 走勢算均線(收們, 天);
  const 上 = [], 下 = [];
  收們.forEach((v, i) => {
    if (中[i] == null) { 上.push(null); 下.push(null); return; }
    const 最近 = [];
    for (let j = i; j >= 0 && 最近.length < 天; j--) if (收們[j] != null) 最近.push(收們[j]);
    const 標準差 = Math.sqrt(最近.reduce((s, x) => s + (x - 中[i]) ** 2, 0) / 天);
    上.push(中[i] + 倍 * 標準差);
    下.push(中[i] - 倍 * 標準差);
  });
  return { 上, 中, 下 };
}

// KD（9 日）：今天收盤落在最近 9 天最高～最低之間的哪裡（RSV），再慢慢平均成 K、D；0～100，80 以上偏熱、20 以下偏冷
function 放大KD(收們, 高們, 低們, 天 = 9) {
  let K = 50, D = 50;
  const K們 = [], D們 = [];
  const 有 = [];   // 最近有收盤的日子 [高, 低]
  收們.forEach((收, i) => {
    if (收 == null) { K們.push(null); D們.push(null); return; }
    有.push([高們[i] ?? 收, 低們[i] ?? 收]);
    if (有.length > 天) 有.shift();
    const 高 = Math.max(...有.map((x) => x[0])), 低 = Math.min(...有.map((x) => x[1]));
    const RSV = 高 === 低 ? 50 : ((收 - 低) / (高 - 低)) * 100;
    K = (K * 2) / 3 + RSV / 3;
    D = (D * 2) / 3 + K / 3;
    K們.push(有.length >= 天 ? K : null);
    D們.push(有.length >= 天 ? D : null);
  });
  return { K們, D們 };
}

// MACD（12, 26, 9）：快的 EMA 減慢的 EMA＝DIF，DIF 的 9 日 EMA＝訊號線，兩個相減＝柱狀（正的紅、負的綠）
function 放大MACD(收們) {
  const 快 = 放大EMA(收們, 12), 慢 = 放大EMA(收們, 26);
  const DIF = 收們.map((v, i) => (v == null ? null : 快[i] - 慢[i]));
  const 訊號 = 放大EMA(DIF, 9);
  const 數過 = 收們.map((_, i) => 收們.slice(0, i + 1).filter((v) => v != null).length);
  const 穩 = (i) => 數過[i] >= 35;   // 前面幾十天還不穩，不畫
  return {
    DIF: DIF.map((v, i) => (v != null && 穩(i) ? v : null)),
    訊號: 訊號.map((v, i) => (v != null && 穩(i) ? v : null)),
    柱: DIF.map((v, i) => (v != null && 穩(i) ? v - 訊號[i] : null)),
  };
}

// RSI（14 日）：最近 14 天「漲的力道」佔「漲跌總力道」幾 %；70 以上偏熱、30 以下偏冷
function 放大RSI(收們, 天 = 14) {
  let 前 = null, 均漲 = null, 均跌 = null, 數 = 0, 累漲 = 0, 累跌 = 0;
  return 收們.map((v) => {
    if (v == null) return null;
    if (前 == null) { 前 = v; return null; }
    const 漲 = Math.max(0, v - 前), 跌 = Math.max(0, 前 - v);
    前 = v;
    數 += 1;
    if (數 <= 天) {
      累漲 += 漲; 累跌 += 跌;
      if (數 < 天) return null;
      均漲 = 累漲 / 天; 均跌 = 累跌 / 天;
    } else {
      均漲 = (均漲 * (天 - 1) + 漲) / 天;
      均跌 = (均跌 * (天 - 1) + 跌) / 天;
    }
    return 均漲 + 均跌 === 0 ? 50 : (均漲 / (均漲 + 均跌)) * 100;
  });
}

// ===== 3. 打開視窗、準備資料 =====
async function 放大打開(代號, 指數) {
  放大目前 = null;
  放大縮放 = null;
  放大畫線模式 = null;
  放大第一點 = null;
  放大內容.innerHTML = `
    <div class="dialog-head">
      <div><div class="dialog-title">${指數 ? 指數.名稱 : `${證券名稱(代號) || 代號} <span class="code">${代號}</span>`}</div>
        <div class="tile-sub">${指數?.副標 || "放大走勢・技術指標・畫線"}</div></div>
      <button class="dialog-close" aria-label="關閉">✕</button>
    </div>
    <div class="zoom-bar">
      <div class="mini-tabs chart-tabs">${["折線", "K線"].map((名) => `<button data-zoom-type="${名}">${名.replace("K線", "K 線")}</button>`).join("")}</div>
      <div class="mini-tabs chart-tabs">${Object.keys(走勢範圍們).map((名) => `<button data-zoom-range="${名}">${名.replace("個月", " 個月").replace("1年", "1 年")}</button>`).join("")}</div>
      <div class="mini-tabs chart-tabs"><button data-zoom-over="均線">均線</button><button data-zoom-over="布林">布林通道</button><button data-zoom-over="型態">K 線型態</button></div>
    </div>
    <div class="zoom-bar">
      <div class="mini-tabs chart-tabs zoom-lower">${放大下方們.filter((名) => !(指數 && (名 === "外資" || 名 === "投信"))).map((名) => `<button data-zoom-lower="${名}">${名}</button>`).join("")}</div>
    </div>
    <div class="zoom-bar zoom-draw">
      <button class="ghost-btn" data-zoom-draw="趨勢">╱ 趨勢線</button>
      <button class="ghost-btn" data-zoom-draw="水平">─ 水平線</button>
      <button class="ghost-btn" data-zoom-draw="方框">▭ 方框</button>
      <button class="ghost-btn" data-zoom-undo>↶ 復原</button>
      <button class="ghost-btn" data-zoom-clear>清除畫線</button>
      <span class="zoom-hint"></span>
    </div>
    <div class="zoom-bar zoom-scale">
      <button class="ghost-btn" data-zoom-scale="in" aria-label="放大圖">＋ 放大</button>
      <button class="ghost-btn" data-zoom-scale="out" aria-label="縮小圖">－ 縮小</button>
      <button class="ghost-btn" data-zoom-scale="reset">重設</button>
      <span class="zoom-scale-hint"></span>
    </div>
    <div class="chart-info zoom-info"></div>
    <div class="zoom-box"><p class="note">載入走勢資料中…</p></div>
    <section class="zoom-read" hidden></section>
    <p class="note zoom-note">技術指標和自己畫的線只是看圖的輔助，同一張圖每個人解讀不同，不是買賣建議。</p>
    <details class="market-explain zoom-explain">
      <summary>這些指標是什麼？</summary>
      <ul>
        <li><b>均線</b>：最近 N 天收盤價的平均（黃 5 日、藍 10 日、紫 20 日＝月線、橘 60 日＝季線、桃紅 240 日＝年線）。價格在均線上面代表最近買的人大多賺錢。</li>
        <li><b>布林通道</b>：20 日線上下各加 2 個標準差。價格大部分時間在通道裡；通道變窄代表最近波動小，常常是大漲大跌前的盤整。</li>
        <li><b>KD</b>：今天收盤落在最近 9 天最高～最低之間的哪裡（0～100）。80 以上偏熱、20 以下偏冷；K 線（黃）往上穿過 D 線（紫）叫黃金交叉。強勢股可能一直停在 80 以上（鈍化）。</li>
        <li><b>MACD</b>：短期（12 日）和長期（26 日）平均的差（黃）跟它的 9 日平均（紫）；柱子紅的代表短期力道比較強、綠的比較弱。反應比 KD 慢，比較適合看中期方向。</li>
        <li><b>RSI</b>：最近 14 天漲的力道佔漲跌總力道幾 %。70 以上偏熱、30 以下偏冷。</li>
        <li><b>乖離率</b>：收盤離 20 日線（黃）、60 日線（紫）幾 %。離太遠常會往均線靠回去，但「多遠算遠」每檔不同，所以解讀時跟這檔自己過去一年比。</li>
        <li><b>DMI</b>：+DI（紅）＝往上的力道、−DI（綠）＝往下的力道，ADX（白）＝趨勢強不強、不管方向。ADX 20 以下像盤整，25 以上趨勢明顯。</li>
        <li><b>OBV（能量潮）</b>：上漲那天加上成交量、下跌那天減掉，一直累積（黃），紫線是它的 20 日平均。價格創新高但 OBV 沒跟上，代表上漲時的量沒有跟著放大。</li>
        <li><b>ATR</b>：最近 14 天平均一天的波動幅度（含跳空），用來看這檔股票平常一天大概動多少。</li>
        <li><b>K 線型態</b>：十字線、長上／下影線、長紅／長黑 K、吞噬、跳空。▲（紅，在 K 線下面）偏多、▼（綠，在上面）偏空、黃點是十字線。「長」「大」都是跟這檔最近 20 天比。</li>
        <li><b>畫線</b>：趨勢線點兩個點（例如兩個低點連起來），會往右延伸成虛線；水平線點一下，常拿來標前高、前低；方框點兩個對角，框出一段盤整區間，右上角會寫上下緣和高度 %。線存在這台電腦的瀏覽器裡。</li>
        <li>網站的回測顯示，單看技術型訊號扣掉交易成本後大多沒有效果，請當成參考就好。</li>
      </ul>
    </details>`;
  放大視窗.showModal();
  放大更新按鈕();

  if (指數) {
    if (放大設定.下方 === "外資" || 放大設定.下方 === "投信") 放大設定.下方 = "成交量";   // 指數沒有法人買賣超
    放大準備({ 外資們: [], 投信們: [], 融資們: [], ...指數, 代號 });
    if (指數.量們.every((v) => v == null) && 放大設定.下方 === "成交量") 放大設定.下方 = "KD";   // 費半沒有成交量
    放大更新按鈕();
    放大畫();
    放大畫解讀();
    return;
  }
  try {
    await 走勢載入();
    const 數列 = 走勢資料.全部[代號];
    if (!數列) throw new Error("沒有資料");
    // 一年的長資料：讓 MACD、60 日線一開始就有值；抓不到就只用 60 天
    const 長 = await 走勢載入長(代號).catch(() => null);
    const 有K = await 走勢載入K().then(() => true, () => false);
    const 接好 = 長 ? 走勢接長(數列, 走勢資料.日期們, 長) : { 日期們: 走勢資料.日期們, 數列 };
    const K = 有K ? 走勢K們(代號, 接好.日期們, 長) : { 開們: [], 高們: [], 低們: [] };
    if (!放大視窗.open) return;
    放大準備({
      代號, 日期們: 接好.日期們, 收們: 接好.數列[0],
      開們: 接好.日期們.map((_, i) => K.開們[i] ?? null),
      高們: 接好.日期們.map((_, i) => K.高們[i] ?? null),
      低們: 接好.日期們.map((_, i) => K.低們[i] ?? null),
      量們: 接好.數列[3] || [], 外資們: 接好.數列[1] || [], 投信們: 接好.數列[2] || [], 融資們: 接好.數列[4] || [],
    });
    放大畫();
    放大畫解讀();
  } catch {
    if (放大視窗.open) 放大內容.querySelector(".zoom-box").innerHTML = `<p class="note">走勢資料載入失敗，請稍後再試。</p>`;
  }
}

// 資料準備好之後：記在 放大目前，算好所有指標（個股、指數共用）
function 放大準備(資) {
  放大目前 = 資;
  const 收們 = 資.收們;
  const 高們 = 資.高們.map((v, i) => v ?? 收們[i]), 低們 = 資.低們.map((v, i) => v ?? 收們[i]);
  const 有量 = 資.量們.some((v) => v != null);
  放大目前.指標 = {
    均線們: [5, 10, 20, 60, 240].map((天) => ({ ...走勢均線們[天], 值們: 走勢算均線(收們, 天) })),   // 名稱、顏色跟 chart.js 的小圖共用
    布林: 放大布林(收們),
    KD: 放大KD(收們, 高們, 低們),
    MACD: 放大MACD(收們),
    RSI: 放大RSI(收們),
    乖離20: 指標乖離(收們, 20),
    乖離60: 指標乖離(收們, 60),
    DMI: 指標DMI(收們, 高們, 低們),
    ATR: 指標ATR(收們, 高們, 低們),
    型態們: 指標型態們(放大目前.開們, 放大目前.高們, 放大目前.低們, 收們),
  };
  // 沒有成交量（費半）就不算 OBV，不然會是一條平線
  const OBV = 有量 ? 指標OBV(收們, 資.量們) : 收們.map(() => null);
  放大目前.指標.OBV = { 值們: OBV, 均: 走勢算均線(OBV, 20) };
}

// 按鈕亮起來：目前選的圖型、範圍、疊加、下方、畫線模式
function 放大更新按鈕() {
  const 亮 = (選擇器, 是) => 放大內容.querySelectorAll(選擇器).forEach((b) => b.classList.toggle("active", 是(b)));
  亮("[data-zoom-type]", (b) => b.dataset.zoomType === 走勢目前圖型);
  亮("[data-zoom-range]", (b) => b.dataset.zoomRange === 走勢目前範圍);
  亮("[data-zoom-over]", (b) => 放大設定[b.dataset.zoomOver]);
  亮("[data-zoom-lower]", (b) => b.dataset.zoomLower === 放大設定.下方);
  亮("[data-zoom-draw]", (b) => b.dataset.zoomDraw === 放大畫線模式);
  const 提示 = 放大內容.querySelector(".zoom-hint");
  if (提示) {
    提示.textContent = 放大畫線模式 === "趨勢" ? (放大第一點 ? "再點第二個點" : "在圖上點第一個點（例如一個低點）")
      : 放大畫線模式 === "方框" ? (放大第一點 ? "再點對角那一點" : "在圖上點方框的一個角")
      : 放大畫線模式 === "水平" ? "在圖上點一下要畫的價位" : "";
  }
}

// ===== 3.5 指標解讀：把最新一天各指標的狀態翻成白話，再互相對照（交叉驗證） =====
// 每個指標給一個方向：+1 偏多、-1 偏空、0 中性；另外標「過熱」「偏冷」這種提醒
// 分兩組：趨勢（均線、MACD、DMI：看中期方向，反應慢但比較穩）、動能（KD、RSI：看短線力道，反應快但容易來回）
// 另外：位置（布林、乖離率）、量（成交量、OBV）、波動（ATR，只給資訊）、型態（最近 5 天的 K 線型態）、籌碼（法人、融資）
// 兩組方向一樣＝訊號比較一致；不一樣＝常見的是「上漲中拉回」或「跌深反彈」
// 只陳述資料，不寫買賣建議
function 放大解讀(資) {
  const 指 = 資.指標;
  const i = 資.收們.length - 1 - [...資.收們].reverse().findIndex((v) => v != null);
  const 收 = 資.收們[i];
  const 前幾天 = (值們, 天) => { for (let j = i - 天; j >= 0; j--) if (值們[j] != null) return 值們[j]; return null; };
  const 兩 = (v) => (v == null ? "—" : 逗(Math.round(v * 100) / 100));
  const 項們 = [];   // {名, 組, 分, 狀態, 說明, 提醒, 資訊（只給資訊、不算多空）}
  const 近 = (值們, 天) => 值們.slice(Math.max(0, i - 天 + 1), i + 1);
  const 百分位 = (值們, v) => { const 有 = 值們.filter((x) => x != null); return 有.length ? 有.filter((x) => x <= v).length / 有.length : 0.5; };

  // 1. 均線：價格在幾條均線之上、排列、20 日線往上還是往下
  //   多空的分數只看 5、20、60 日線（10 日線跟 5 日線差不多；年線另外寫一句，不算分）
  const 均 = (天) => 指.均線們.find((m) => m.天 === 天);
  const [m5, m20, m60, m240] = [5, 20, 60, 240].map((天) => 均(天).值們[i]);
  if (m20 != null) {
    const 之上 = [[5, m5], [20, m20], [60, m60]].filter(([, m]) => m != null && 收 > m).map(([天]) => `${天}日`);
    const 有幾條 = [m5, m20, m60].filter((m) => m != null).length;
    const 月線前 = 前幾天(均(20).值們, 5);
    const 月線方向 = 月線前 == null ? "" : m20 > 月線前 ? "，20 日線往上" : m20 < 月線前 ? "，20 日線往下" : "，20 日線走平";
    let 分 = 0, 狀態 = "方向不明";
    let 說明 = `收盤 ${兩(收)}，在${之上.length ? 之上.join("、") + "線之上" : "所有均線之下"}${月線方向}。`;
    if (m60 != null && m5 > m20 && m20 > m60 && 收 > m20) { 分 = 1; 狀態 = "多頭排列"; 說明 += "5 日 > 20 日 > 60 日線，短中期都往上。"; }
    else if (m60 != null && m5 < m20 && m20 < m60 && 收 < m20) { 分 = -1; 狀態 = "空頭排列"; 說明 += "5 日 < 20 日 < 60 日線，短中期都往下。"; }
    else if (之上.length === 有幾條) { 分 = 1; 狀態 = "站上均線"; }
    else if (之上.length === 0) { 分 = -1; 狀態 = "跌破均線"; }
    else 說明 += "價格夾在均線中間，方向還不明確。";
    if (m240 != null) {
      const 離年線 = ((收 - m240) / m240) * 100;
      說明 += `年線（240 日）${兩(m240)}，收盤在年線${離年線 >= 0 ? "之上" : "之下"} ${Math.abs(離年線).toFixed(1)}%（年線常被當成長期多空的分界）。`;
    }
    項們.push({ 名: "均線", 組: "趨勢", 分, 狀態, 說明 });
  }

  // 2. MACD：DIF 在訊號線上面還是下面、在 0 軸上還是下、柱子變長還是變短、最近有沒有交叉
  const { DIF, 訊號, 柱 } = 指.MACD;
  if (DIF[i] != null && 訊號[i] != null) {
    const 上 = DIF[i] > 訊號[i];
    let 交叉 = "";
    for (let k = 1; k <= 5 && i - k >= 0; k++) {
      if (DIF[i - k] == null || 訊號[i - k] == null) break;
      if ((DIF[i - k] > 訊號[i - k]) !== (DIF[i - k + 1] > 訊號[i - k + 1])) { 交叉 = `${k} 天前${上 ? "黃金交叉（往上穿過）" : "死亡交叉（往下穿過）"}，`; break; }
    }
    const 柱前 = 柱[i - 1];
    const 柱變化 = 柱前 == null ? "" : Math.abs(柱[i]) > Math.abs(柱前) ? `柱子${上 ? "紅" : "綠"}的變長，力道在增加` : `柱子${上 ? "紅" : "綠"}的縮短，力道在減弱`;
    項們.push({
      名: "MACD", 組: "趨勢", 分: 上 ? 1 : -1,
      狀態: `${上 ? "DIF 在訊號線上" : "DIF 在訊號線下"}・${DIF[i] >= 0 ? "0 軸上" : "0 軸下"}`,
      說明: `${交叉}DIF ${兩(DIF[i])}、訊號線 ${兩(訊號[i])}；${柱變化}。${DIF[i] >= 0 ? "0 軸以上代表中期平均還在往上。" : "0 軸以下代表中期平均還在往下。"}`,
    });
  }

  // 3. KD：高檔（80 以上）、低檔（20 以下）、鈍化（連續 3 天以上在 80 以上／20 以下）、最近交叉
  const { K們, D們 } = 指.KD;
  if (K們[i] != null && D們[i] != null) {
    const K = K們[i], D = D們[i];
    let 連高 = 0, 連低 = 0;
    for (let k = i; k >= 0 && K們[k] != null && K們[k] >= 80; k--) 連高++;
    for (let k = i; k >= 0 && K們[k] != null && K們[k] <= 20; k--) 連低++;
    let 交叉 = "";
    for (let k = 1; k <= 3 && i - k >= 0; k++) {
      if (K們[i - k] == null) break;
      if ((K們[i - k] > D們[i - k]) !== (K們[i - k + 1] > D們[i - k + 1])) { 交叉 = `${k} 天前 K ${K > D ? "往上穿過 D（黃金交叉）" : "往下穿過 D（死亡交叉）"}，`; break; }
    }
    const 位置 = 連高 >= 3 ? `高檔鈍化（連 ${連高} 天在 80 以上：強勢時常見，不一定馬上回檔）`
      : 連低 >= 3 ? `低檔鈍化（連 ${連低} 天在 20 以下：弱勢時常見，不一定馬上反彈）`
      : K >= 80 ? "在 80 以上，短線偏熱" : K <= 20 ? "在 20 以下，短線偏冷" : K >= 50 ? "在 50 以上，短線偏強" : "在 50 以下，短線偏弱";
    項們.push({
      名: "KD", 組: "動能", 分: K > D ? 1 : -1, 狀態: `K ${K > D ? ">" : "<"} D`,
      說明: `${交叉}K ${兩(K)}、D ${兩(D)}，${位置}。`,
      提醒: K >= 80 ? "熱" : K <= 20 ? "冷" : "",
    });
  }

  // 4. RSI
  const R = 指.RSI[i];
  if (R != null) {
    const 分 = R >= 55 ? 1 : R <= 45 ? -1 : 0;
    項們.push({
      名: "RSI", 組: "動能", 分,
      狀態: R >= 70 ? "偏熱" : R <= 30 ? "偏冷" : 分 > 0 ? "偏強" : 分 < 0 ? "偏弱" : "中性",
      說明: `RSI ${兩(R)}：最近 14 天${R >= 50 ? "漲" : "跌"}的力道比較大。${R >= 70 ? "70 以上代表短線漲多。" : R <= 30 ? "30 以下代表短線跌多。" : ""}`,
      提醒: R >= 70 ? "熱" : R <= 30 ? "冷" : "",
    });
  }

  // 5. 布林通道：價格在通道的哪裡、通道寬度跟最近比是窄還是寬
  const { 上, 中, 下 } = 指.布林;
  if (上[i] != null) {
    const 位置 = (收 - 下[i]) / (上[i] - 下[i] || 1);
    const 寬們 = 上.map((v, k) => (v == null ? null : (v - 下[k]) / 中[k])).slice(Math.max(0, i - 119), i + 1).filter((v) => v != null);
    const 現寬 = (上[i] - 下[i]) / 中[i];
    const 窄 = 寬們.length >= 40 && 現寬 <= [...寬們].sort((a, b) => a - b)[Math.floor(寬們.length * 0.15)];
    項們.push({
      名: "布林通道", 組: "位置", 分: 位置 >= 0.8 ? 1 : 位置 <= 0.2 ? -1 : 0,
      狀態: 位置 > 1 ? "突破上緣" : 位置 < 0 ? "跌破下緣" : 位置 >= 0.8 ? "靠近上緣" : 位置 <= 0.2 ? "靠近下緣" : "通道中間",
      說明: `上緣 ${兩(上[i])}、下緣 ${兩(下[i])}，收盤在通道 ${Math.round(位置 * 100)}% 的位置。${窄 ? "通道寬度是最近幾個月最窄的一段，波動很小，常出現在大漲或大跌之前（方向不一定）。" : ""}`,
      提醒: 位置 > 1 ? "熱" : 位置 < 0 ? "冷" : "",
      窄,
    });
  }

  // 6. 成交量：今天是近 20 日平均的幾倍，配合漲跌看
  const 量們 = 資.量們.slice(Math.max(0, i - 19), i + 1).filter((v) => v != null);
  if (量們.length >= 10 && 資.量們[i] != null) {
    const 倍 = 資.量們[i] / (量們.reduce((a, b) => a + b, 0) / 量們.length);
    const 前收 = 前幾天(資.收們, 1);
    const 漲 = 前收 ? 收 - 前收 : 0;
    const 大量 = 倍 >= 1.5;
    項們.push({
      名: "成交量", 組: "量", 分: 大量 ? Math.sign(漲) : 0,
      狀態: 大量 ? (漲 > 0 ? "價漲量增" : 漲 < 0 ? "價跌量增" : "量增") : 倍 <= 0.6 ? "量縮" : "量能普通",
      說明: `今天${資.量名 || "成交量"}是近 20 日平均的 ${倍.toFixed(1)} 倍。${大量 ? (漲 > 0 ? "上漲時量放大，代表有比較多人追進。" : 漲 < 0 ? "下跌時量放大，代表賣壓比較重。" : "") : 倍 <= 0.6 ? "量縮代表觀望的人多。" : ""}`,
    });
  }

  // 7. 乖離率：離 20 日線幾 %；跟這檔自己過去一年比（每檔股票的「正常距離」不一樣）
  const 乖 = 指.乖離20[i];
  if (乖 != null) {
    const 位 = 百分位(近(指.乖離20, 250), 乖);
    const 乖60 = 指.乖離60[i];
    const 熱冷 = 位 >= 0.9 ? "熱" : 位 <= 0.1 ? "冷" : "";
    項們.push({
      名: "乖離率", 組: "位置", 分: 0,
      狀態: 熱冷 === "熱" ? "離均線偏遠（上方）" : 熱冷 === "冷" ? "離均線偏遠（下方）" : "距離正常",
      說明: `收盤在 20 日線${乖 >= 0 ? "上方" : "下方"} ${Math.abs(乖).toFixed(1)}%${乖60 != null ? `、60 日線${乖60 >= 0 ? "上方" : "下方"} ${Math.abs(乖60).toFixed(1)}%` : ""}。跟這檔過去一年比，${熱冷 === "熱" ? "比 90% 的日子都離得更遠，漲得比較急，常會往均線靠回去（可能是回檔，也可能是盤整等均線跟上）。" : 熱冷 === "冷" ? "比 90% 的日子都跌得更遠，跌得比較急，常會出現反彈或盤整等均線跟下來。" : "在平常的範圍內。"}`,
      提醒: 熱冷,
    });
  }

  // 8. DMI：ADX 看趨勢強不強；ADX 20 以上才看 +DI、−DI 誰大（趨勢不明顯時 +DI、−DI 常常來回）
  const { 正DI, 負DI, ADX } = 指.DMI;
  let ADX狀態 = null;
  if (ADX[i] != null && 正DI[i] != null) {
    const a = ADX[i], 前a = 前幾天(ADX, 5);
    const 往上 = 前a != null && a > 前a;
    const 多 = 正DI[i] > 負DI[i];
    ADX狀態 = a < 20 ? "弱" : a >= 25 && 往上 ? "強" : "中";
    項們.push({
      名: "DMI", 組: "趨勢", 分: a >= 20 ? (多 ? 1 : -1) : 0,
      狀態: a < 20 ? "趨勢不明顯" : `${a >= 25 ? "趨勢明顯" : "趨勢普通"}・${多 ? "多方" : "空方"}較強`,
      說明: `+DI ${兩(正DI[i])}、−DI ${兩(負DI[i])}，ADX ${兩(a)}${前a != null ? `（5 天前 ${兩(前a)}，${往上 ? "往上" : "往下"}）` : ""}。${a < 20 ? "ADX 在 20 以下，比較像盤整，+DI、−DI 誰大參考性低。" : `${多 ? "往上" : "往下"}的力道比較大${往上 ? "，而且趨勢在變強" : "，但趨勢強度在減弱"}。`}`,
    });
  }

  // 9. OBV：在自己的 20 日平均之上＝最近上漲日的量比較多；再看「價創新高、OBV 沒跟上」這種背離
  const { 值們: O, 均: O均 } = 指.OBV;
  if (O[i] != null && O均[i] != null) {
    const 上 = O[i] > O均[i];
    const 近收 = 近(資.收們, 20).filter((v) => v != null), 近O = 近(O, 20).filter((v) => v != null);
    let 背離 = "";
    if (近收.length >= 15 && 收 >= Math.max(...近收) && O[i] < Math.max(...近O)) 背離 = "頂";
    else if (近收.length >= 15 && 收 <= Math.min(...近收) && O[i] > Math.min(...近O)) 背離 = "底";
    項們.push({
      名: "OBV", 組: "量", 分: 上 ? 1 : -1,
      狀態: 背離 === "頂" ? "價創高、量能沒跟上" : 背離 === "底" ? "價創低、量能沒跟下" : 上 ? "在 20 日平均之上" : "在 20 日平均之下",
      說明: `${上 ? "最近上漲日的成交量比較多，買盤比較積極。" : "最近下跌日的成交量比較多，賣盤比較積極。"}${背離 === "頂" ? "收盤是近 20 天最高，但 OBV 沒有創新高：上漲時的量沒有跟著放大，要留意力道。" : 背離 === "底" ? "收盤是近 20 天最低，但 OBV 沒有創新低：下跌時的賣壓沒有跟著變大。" : ""}`,
      背離,
    });
  }

  // 10. ATR：平常一天大概波動多少（只給資訊，不算多空）
  const A = 指.ATR[i];
  if (A != null) {
    const 現 = A / 收;
    const 近收們 = 近(資.收們, 250);
    const 過去 = 近(指.ATR, 250).map((v, k) => (v == null || !近收們[k] ? null : v / 近收們[k]));
    const 位 = 百分位(過去, 現);
    項們.push({
      名: "ATR", 組: "波動", 分: 0, 資訊: true,
      狀態: 位 >= 0.8 ? "波動比平常大" : 位 <= 0.2 ? "波動比平常小" : "波動普通",
      說明: `最近 14 天平均一天波動約 ${兩(A)} 元（${(現 * 100).toFixed(1)}%）。照這個幅度，兩天的正常起伏大約在 ${兩(收 - 2 * A)}～${兩(收 + 2 * A)} 之間（只是平常波動的範圍，不是預測）。`,
    });
  }

  // 11. K 線型態：最近 5 個交易日出現過的型態；今天的型態決定方向
  const 型態們 = 指.型態們;
  if (資.開們[i] != null) {
    const 列們 = [];
    for (let k = i, 數 = 0; k >= 0 && 數 < 5; k--) {
      if (資.收們[k] == null) continue;
      數 += 1;
      型態們[k].forEach((x) => 列們.push({ ...x, 日期: 資.日期們[k], 今天: k === i }));
    }
    const 今天向 = 型態們[i].reduce((s, x) => s + x.方向, 0);
    const 近向 = 列們.reduce((s, x) => s + x.方向, 0);
    項們.push({
      名: "K 線型態", 組: "型態", 分: Math.sign(今天向),
      狀態: 型態們[i].length ? 型態們[i].map((x) => x.名).join("・") : 列們.length ? `近 5 天${近向 > 0 ? "偏多" : 近向 < 0 ? "偏空" : "多空都有"}` : "沒有明顯型態",
      說明: 列們.length ? 列們.slice(0, 4).map((x) => `${x.今天 ? "今天" : 月日(x.日期)} ${x.名}：${x.說明}。`).join("") + (列們.length > 4 ? `（另外還有 ${列們.length - 4} 個）` : "") + "單一根 K 線的訊號很短線，要配合趨勢看。"
        : "最近 5 個交易日沒有明顯的 K 線型態。",
    });
  }

  // 12. 法人：外資、投信最近 5 天合計和連續幾天
  const 法人們 = [["外資", 資.外資們], ["投信", 資.投信們]].filter(([, 值們]) => 值們[i] != null);
  let 法人分 = 0;
  if (法人們.length) {
    let 合計 = 0;
    const 段們 = 法人們.map(([名, 值們]) => {
      const 五 = 近(值們, 5).reduce((s, v) => s + (v ?? 0), 0);
      合計 += 五;
      const 向 = Math.sign(值們[i]);
      let 連 = 0;
      for (let k = i; k >= 0 && 值們[k] != null && 向 !== 0 && Math.sign(值們[k]) === 向; k--) 連++;
      return `${名}近 5 天${五 >= 0 ? "買超" : "賣超"} ${逗(Math.abs(五))} 張${連 >= 2 ? `、連 ${連} 天${向 > 0 ? "買" : "賣"}` : ""}`;
    });
    法人分 = Math.sign(合計);
    項們.push({
      名: "法人", 組: "籌碼", 分: 法人分,
      狀態: 合計 > 0 ? "近 5 天合計買超" : 合計 < 0 ? "近 5 天合計賣超" : "買賣差不多",
      說明: `${段們.join("；")}。`,
    });
  }

  // 13. 融資：最近 5 天增減，配合股價漲跌看（只給資訊，不算多空）；ETF 沒有融資資料
  const 融 = 資.融資們[i], 融前 = 前幾天(資.融資們, 5);
  let 融資情況 = "";
  if (融 != null && 融前 != null && 融前 > 0) {
    const 變 = 融 - 融前, 變率 = (變 / 融前) * 100;
    const 價前 = 前幾天(資.收們, 5);
    const 價變 = 價前 ? 收 - 價前 : 0;
    const 明顯 = Math.abs(變率) >= 3;
    融資情況 = !明顯 ? "" : 變 > 0 && 價變 < 0 ? "增跌" : 變 < 0 && 價變 > 0 ? "減漲" : 變 > 0 && 價變 > 0 ? "增漲" : "減跌";
    項們.push({
      名: "融資", 組: "籌碼", 分: 0, 資訊: true,
      狀態: !明顯 ? "變化不大" : 變 > 0 ? "近 5 天增加" : "近 5 天減少",
      說明: `融資餘額 ${逗(融)} 張，近 5 天${變 >= 0 ? "增加" : "減少"} ${逗(Math.abs(變))} 張（${號(變率, 1)}%），同期股價${價變 >= 0 ? "上漲" : "下跌"}。${融資情況 === "增跌" ? "股價跌、融資卻增加：用借錢買的散戶在接，籌碼比較亂。" : 融資情況 === "減漲" ? "股價漲、融資減少：籌碼比較乾淨，上漲比較不是靠散戶借錢追。" : 融資情況 === "增漲" ? "股價漲、融資也增加：有散戶借錢追價，之後回檔時賣壓可能比較大。" : 融資情況 === "減跌" ? "股價跌、融資也減少：借錢買的人在退場。" : ""}`,
    });
  }

  // ===== 交叉驗證 =====
  const 組分 = (組) => 項們.filter((x) => x.組 === 組).reduce((s, x) => s + x.分, 0);
  const 趨勢 = 組分("趨勢"), 動能 = 組分("動能");
  const 方向 = (n) => (n > 0 ? "偏多" : n < 0 ? "偏空" : "中性");
  const 結論們 = [];
  if (趨勢 >= 1 && 動能 >= 1) 結論們.push("趨勢（均線、MACD、DMI）和動能（KD、RSI）都偏多，方向一致，是比較明確的上漲走勢。");
  else if (趨勢 <= -1 && 動能 <= -1) 結論們.push("趨勢（均線、MACD、DMI）和動能（KD、RSI）都偏空，方向一致，是比較明確的下跌走勢。");
  else if (趨勢 >= 1 && 動能 <= -1) 結論們.push("中期趨勢還偏多，但短線動能轉弱：常見於上漲途中的拉回整理，要看能不能守住 20 日線。");
  else if (趨勢 <= -1 && 動能 >= 1) 結論們.push("中期趨勢還偏空，但短線動能轉強：常見於跌深反彈，要看能不能站回 20 日線、MACD 跟著翻正，才算轉強。");
  else 結論們.push("各指標方向不一致，比較像盤整，或是正在轉折、方向還沒出來。");
  const 熱 = 項們.filter((x) => x.提醒 === "熱").map((x) => x.名), 冷 = 項們.filter((x) => x.提醒 === "冷").map((x) => x.名);
  if (熱.length >= 2) 結論們.push(`${熱.join("、")}同時在高檔：短線漲多，接下來波動可能變大。`);
  else if (冷.length >= 2) 結論們.push(`${冷.join("、")}同時在低檔：短線跌多，接下來可能有反彈，也可能繼續弱勢。`);
  if (ADX狀態 === "弱") 結論們.push("ADX 在 20 以下，比較像盤整：這時 KD、RSI 的高低檔比較有參考性，均線、MACD 容易來回交叉。");
  else if (ADX狀態 === "強") 結論們.push("ADX 在 25 以上而且往上，趨勢明顯：這時 KD、RSI 容易一直停在高檔或低檔（鈍化），均線、MACD 比較能反映方向。");
  if (項們.some((x) => x.窄)) 結論們.push("布林通道很窄：最近波動很小，之後可能出現比較大的走勢。");
  const 量 = 項們.find((x) => x.名 === "成交量");
  if (量 && 量.分 !== 0) 結論們.push(量.分 === Math.sign(趨勢 + 動能) ? `今天${量.狀態}，量能跟著價格走，支持目前的方向。` : `今天${量.狀態}，跟其他指標的方向不太一樣，要留意。`);
  const OBV項 = 項們.find((x) => x.名 === "OBV");
  if (OBV項?.背離 === "頂") 結論們.push("價格創近期新高，但 OBV（量能）沒有跟上：上漲的力道可能不如表面上強。");
  else if (OBV項?.背離 === "底") 結論們.push("價格創近期新低，但 OBV（量能）沒有跟著創低：下跌的賣壓可能在減少。");
  const 價方向 = Math.sign(趨勢);
  if (法人分 !== 0 && 價方向 !== 0) 結論們.push(法人分 === 價方向 ? `法人最近 5 天${法人分 > 0 ? "買超" : "賣超"}，跟價格趨勢同方向。` : `法人最近 5 天${法人分 > 0 ? "買超" : "賣超"}，跟價格趨勢的方向相反，要留意是誰在推動價格。`);
  if (融資情況 === "增跌" || 融資情況 === "增漲") 結論們.push(融資情況 === "增跌" ? "股價下跌但融資增加，籌碼偏亂。" : "股價上漲、融資也明顯增加，散戶借錢追價的比重變高。");
  const 計 = 項們.filter((x) => !x.資訊);
  const 總分 = 計.reduce((s, x) => s + x.分, 0);
  return {
    日期: 資.日期們[i], 項們, 結論們, 趨勢: 方向(趨勢), 動能: 方向(動能),
    多: 計.filter((x) => x.分 > 0).length, 空: 計.filter((x) => x.分 < 0).length, 中: 計.filter((x) => x.分 === 0).length,
    總: 總分 >= 3 ? "偏多" : 總分 <= -3 ? "偏空" : "方向不一致",
  };
}

function 放大畫解讀() {
  const 區 = 放大內容.querySelector(".zoom-read");
  if (!區 || !放大目前) return;
  const 解 = 放大解讀(放大目前);
  if (!解.項們.length) { 區.hidden = true; return; }
  const 類 = (分) => (分 > 0 ? "up" : 分 < 0 ? "down" : "");
  const 總類 = 解.總 === "偏多" ? "up" : 解.總 === "偏空" ? "down" : "neutral";
  區.hidden = false;
  區.innerHTML = `
    <h3 class="dca-sub">指標怎麼說？<small>${短日期(解.日期)} 收盤</small></h3>
    <div class="zoom-read-sum zoom-read-${總類}">
      <div class="zoom-read-head">
        <span class="tag ${總類}">整體${解.總}</span>
        <span>偏多 <b class="up">${解.多}</b>・偏空 <b class="down">${解.空}</b>・中性 <b>${解.中}</b></span>
        <span>趨勢 <b class="${類(解.趨勢 === "偏多" ? 1 : 解.趨勢 === "偏空" ? -1 : 0)}">${解.趨勢}</b>・動能 <b class="${類(解.動能 === "偏多" ? 1 : 解.動能 === "偏空" ? -1 : 0)}">${解.動能}</b></span>
      </div>
      <ul>${解.結論們.map((x) => `<li>${x}</li>`).join("")}</ul>
    </div>
    <div class="zoom-read-list">
      ${解.項們.map((x) => `
        <div class="zoom-read-item">
          <div class="zoom-read-name"><b>${x.名}</b><small>${x.組}</small></div>
          <span class="tag ${x.資訊 ? "info" : 類(x.分) || "neutral"}">${x.狀態}</span>
          <p>${x.說明}</p>
        </div>`).join("")}
    </div>
    <p class="zoom-read-note">ATR、融資只給資訊、不算進偏多偏空。這是照固定規則把指標翻成白話，不是預測：指標看的都是過去的價格和量，同時出現相反的訊號很常見，網站回測也顯示單看技術訊號扣掉成本後大多沒有效果。</p>`;
}

// ===== 4. 畫圖 =====
// SVG 的座標＝實際像素（量視窗裡的寬度），手機上字才不會縮到看不見；視窗大小改變時重畫
function 放大畫() {
  const 資 = 放大目前;
  const 盒 = 放大內容.querySelector(".zoom-box");
  if (!資 || !盒) return;
  const K線 = 走勢目前圖型 === "K線" && 資.開們.some((v) => v != null);
  // 看哪一段：有自己縮放就用縮放的，不然照範圍按鈕看最後 N 天
  const 全長 = 資.日期們.length;
  let 天數, 起;
  if (放大縮放) {
    天數 = Math.min(全長, Math.max(Math.min(放大最少天, 全長), 放大縮放.天數));
    const 末 = Math.min(全長 - 1, Math.max(天數 - 1, 放大縮放.末));
    起 = 末 - 天數 + 1;
    放大縮放 = { 末, 天數 };
  } else {
    天數 = Math.min(走勢範圍們[走勢目前範圍], 全長);
    起 = 全長 - 天數;
  }
  const 切 = (值們) => 值們.slice(起, 起 + 天數);
  const 指 = 資.指標;
  const 縮放提示 = 放大內容.querySelector(".zoom-scale-hint");
  if (縮放提示) 縮放提示.textContent = `${放大縮放 ? `目前看 ${天數} 天・` : ""}${matchMedia("(pointer: coarse)").matches ? "兩指捏開放大、捏合縮小、一起移動" : "滾輪縮放、按住拖曳左右移動"}`;

  const 寬 = Math.max(300, Math.round(盒.clientWidth));
  const 右 = 58;
  const 圖寬 = 寬 - 右;
  const 價區 = Math.round(Math.min(460, Math.max(200, innerHeight * 0.42)));
  const 下區 = Math.round(Math.min(150, Math.max(80, innerHeight * 0.15)));
  const 價上 = 10, 價下 = 價上 + 價區, 下上 = 價下 + 24, 下下 = 下上 + 下區, 高 = 下下 + 22;
  const 間隔 = 圖寬 / 天數;
  const X = (i) => 間隔 * (i + 0.5);

  const 收們 = 切(資.收們), 開們 = 切(資.開們), 高們 = 切(資.高們), 低們 = 切(資.低們);
  const 均線們 = 放大設定.均線 ? 指.均線們.map((m) => ({ ...m, 值們: 切(m.值們) })) : [];
  const 布林 = 放大設定.布林 ? { 上: 切(指.布林.上), 中: 切(指.布林.中), 下: 切(指.布林.下) } : null;

  // 價格的上下範圍：收盤（K 線加上最高最低）、均線、布林、水平線都要放得下
  const 線們 = 放大線們[資.代號] || [];
  const 範圍值 = [...收們, ...(K線 ? [...高們, ...低們] : []), ...均線們.flatMap((m) => m.值們),
    ...(布林 ? [...布林.上, ...布林.下] : [])].filter((v) => v != null);
  const 軸高 = Math.max(...範圍值), 軸低 = Math.min(...範圍值);
  const 留 = (軸高 - 軸低) * 0.04 || 軸高 * 0.02 || 1;
  const 頂 = 軸高 + 留, 底 = 軸低 - 留;
  const 價Y = (v) => 價下 - ((v - 底) / (頂 - 底)) * (價下 - 價上);
  const Y轉價 = (y) => 底 + ((價下 - y) / (價下 - 價上)) * (頂 - 底);
  const 價字 = (v) => (v >= 1000 ? 逗(Math.round(v)) : v >= 100 ? v.toFixed(1) : v.toFixed(2));

  // 格線：價格區 5 條，右邊寫價格
  const 格線 = [0, 0.25, 0.5, 0.75, 1].map((p) => {
    const v = 底 + (頂 - 底) * p;
    return `<line class="chart-grid" x1="0" x2="${圖寬}" y1="${價Y(v).toFixed(1)}" y2="${價Y(v).toFixed(1)}"/>
      <text class="zoom-label" x="${圖寬 + 6}" y="${(價Y(v) + 4).toFixed(1)}">${價字(v)}</text>`;
  }).join("");

  const 路徑 = (值們, Y) => 走勢路徑(值們, X, Y);

  // 價格：K 線或折線
  const 燭寬 = Math.max(1, 間隔 * 0.62);
  const 主圖 = K線
    ? 收們.map((收, i) => {
      if (收 == null) return "";
      const x = X(i), 開 = 開們[i], 最高 = 高們[i], 最低 = 低們[i];
      if (開 == null) return `<line class="k-flat" x1="${(x - 燭寬 / 2).toFixed(1)}" x2="${(x + 燭寬 / 2).toFixed(1)}" y1="${價Y(收).toFixed(1)}" y2="${價Y(收).toFixed(1)}"/>`;
      const 類 = 收 > 開 ? "k-up" : 收 < 開 ? "k-down" : "k-flat";
      const 上緣 = 價Y(Math.max(開, 收)), 下緣 = 價Y(Math.min(開, 收));
      return `<line class="${類}" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${價Y(最高).toFixed(1)}" y2="${價Y(最低).toFixed(1)}"/>`
        + `<rect class="${類}" x="${(x - 燭寬 / 2).toFixed(1)}" y="${上緣.toFixed(1)}" width="${燭寬.toFixed(1)}" height="${Math.max(1, 下緣 - 上緣).toFixed(1)}"/>`;
    }).join("")
    : `<path class="chart-line" data-line="收盤" d="${路徑(收們, 價Y)}"/>`;

  const 布林圖 = !布林 ? "" : `
    <path class="zoom-boll-fill" d="${路徑(布林.上, 價Y)} ${布林.下.map((v, i) => [v, i]).filter(([v]) => v != null).reverse().map(([v, i], k) => `${k ? "L" : "L"}${X(i).toFixed(1)},${價Y(v).toFixed(1)}`).join(" ")} Z"/>
    <path class="zoom-boll" data-line="布林上軌" d="${路徑(布林.上, 價Y)}"/><path class="zoom-boll" data-line="布林下軌" d="${路徑(布林.下, 價Y)}"/>
    <path class="zoom-boll mid" data-line="布林中線" d="${路徑(布林.中, 價Y)}"/>`;
  const 均線圖 = 均線們.map((m) => `<path class="chart-ma ${m.類}" data-line="${m.名}" d="${路徑(m.值們, 價Y)}"/>`).join("");

  // K 線型態的記號：偏多 ▲ 畫在最低點下面、偏空 ▼ 畫在最高點上面、十字線是黃點（同一天好幾個型態就加總方向）
  const 型態圖 = !放大設定.型態 ? "" : 切(指.型態們).map((列, i) => {
    if (!列.length) return "";
    const 向 = 列.reduce((s, x) => s + x.方向, 0);
    const x = X(i), 大 = Math.min(5, Math.max(3, 間隔 * 0.4));
    if (向 > 0) { const y = 價Y(低們[i] ?? 收們[i]) + 4; return `<path class="zoom-pat up" d="M${x.toFixed(1)},${y.toFixed(1)} l${大},${(大 * 1.6).toFixed(1)} h${-2 * 大} Z"/>`; }
    if (向 < 0) { const y = 價Y(高們[i] ?? 收們[i]) - 4; return `<path class="zoom-pat down" d="M${x.toFixed(1)},${y.toFixed(1)} l${大},${(-大 * 1.6).toFixed(1)} h${-2 * 大} Z"/>`; }
    return `<circle class="zoom-pat flat" cx="${x.toFixed(1)}" cy="${(價Y(高們[i] ?? 收們[i]) - 7).toFixed(1)}" r="${(大 * 0.7).toFixed(1)}"/>`;
  }).join("");

  // 下面那一格
  const 下 = 放大下方圖(資, 起, 天數, X, 下上, 下下, 間隔, 圖寬);

  // 自己畫的線：日期換成「全部資料裡的第幾天」，再減掉這次圖的起點；太舊（資料已經沒有那天）的就不畫
  const 第幾天 = new Map(資.日期們.map((d, i) => [d, i]));
  const 畫的線 = 線們.map((線, 第幾) => {
    if (線.種類 === "水平") {
      const y = 價Y(線.價);
      if (y < 價上 - 1 || y > 價下 + 1) return "";
      return `<line class="zoom-hline" x1="0" x2="${圖寬}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/>
        <rect class="zoom-tag-bg" x="${圖寬 + 2}" y="${(y - 9).toFixed(1)}" width="${右 - 2}" height="18" rx="3"/>
        <text class="zoom-tag" x="${圖寬 + 6}" y="${(y + 4).toFixed(1)}">${價字(線.價)}</text>`;
    }
    const [[日1, 價1], [日2, 價2]] = 線.點們;
    const i1 = 第幾天.get(日1), i2 = 第幾天.get(日2);
    if (i1 == null || i2 == null || i1 === i2) return "";
    if (線.種類 === "方框") {
      // 方框：左右＝兩個日期、上下＝兩個價格；右上角寫上緣／下緣和高度 %（上緣比下緣高幾 %）
      const 右x = X(Math.max(i1, i2) - 起);
      if (右x < 0) return "";
      const 左x = Math.max(0, X(Math.min(i1, i2) - 起));
      const 上價 = Math.max(價1, 價2), 下價 = Math.min(價1, 價2);
      const y1 = 價Y(上價), y2 = 價Y(下價);
      const 字 = `${價字(上價)}／${價字(下價)}・${(((上價 - 下價) / 下價) * 100).toFixed(1)}%`;
      const 靠右 = 右x > 150;
      return `<rect class="zoom-rect" x="${左x.toFixed(1)}" y="${y1.toFixed(1)}" width="${Math.max(1, 右x - 左x).toFixed(1)}" height="${Math.max(1, y2 - y1).toFixed(1)}"/>
        <text class="zoom-rect-text" x="${(靠右 ? 右x - 4 : 左x + 4).toFixed(1)}" y="${(y1 < 價上 + 16 ? y1 + 14 : y1 - 5).toFixed(1)}" text-anchor="${靠右 ? "end" : "start"}">${字}</text>`;
    }
    const 斜率 = (價2 - 價1) / (i2 - i1);   // 每天漲跌多少
    const 右i = Math.max(i1, i2);
    const 末i = 起 + 天數 - 1;
    const 點 = (i, 價) => `${X(i - 起).toFixed(1)},${價Y(價).toFixed(1)}`;
    const 延伸 = 末i > 右i ? `<polyline class="zoom-tline ext" points="${點(右i, 價1 + 斜率 * (右i - i1))} ${點(末i, 價1 + 斜率 * (末i - i1))}"/>` : "";
    return `<polyline class="zoom-tline" points="${點(i1, 價1)} ${點(i2, 價2)}"/>${延伸}
      <circle class="zoom-tdot" cx="${X(i1 - 起).toFixed(1)}" cy="${價Y(價1).toFixed(1)}" r="3"/>
      <circle class="zoom-tdot" cx="${X(i2 - 起).toFixed(1)}" cy="${價Y(價2).toFixed(1)}" r="3"/>`;
  }).join("");

  const 日期們 = 切(資.日期們);
  const 日期字 = (d) => (天數 <= 60 ? 月日(d) : d.slice(0, 7).replace("-", "/"));
  const 日期標 = [0, Math.floor((天數 - 1) / 4), Math.floor((天數 - 1) / 2), Math.floor(((天數 - 1) * 3) / 4), 天數 - 1]
    .map((i, k) => `<text class="zoom-label" x="${X(i).toFixed(1)}" y="${高 - 5}" text-anchor="${k === 0 ? "start" : k === 4 ? "end" : "middle"}">${日期字(日期們[i])}</text>`).join("");

  盒.innerHTML = `
    <svg class="zoom-chart${放大畫線模式 ? " drawing" : ""}" viewBox="0 0 ${寬} ${高}" width="${寬}" height="${高}">
      ${格線}
      ${布林圖}
      ${主圖}
      ${均線圖}
      ${型態圖}
      <line class="chart-zero" x1="0" x2="${圖寬}" y1="${價下}" y2="${價下}"/>
      <text class="zoom-label zoom-lower-name" x="0" y="${下上 - 8}">${下.名稱}</text>
      ${下.圖}
      ${畫的線}
      <line class="zoom-preview" visibility="hidden"/>
      <rect class="zoom-preview-box" visibility="hidden"/>
      ${日期標}
      <line class="chart-cross zoom-cross-x" y1="${價上}" y2="${下下}" visibility="hidden"/>
      <line class="chart-cross zoom-cross-y" x1="0" x2="${圖寬}" visibility="hidden"/>
      <rect class="zoom-tag-bg zoom-cross-bg" x="${圖寬 + 2}" width="${右 - 2}" height="18" rx="3" visibility="hidden"/>
      <text class="zoom-tag zoom-cross-price" x="${圖寬 + 6}" visibility="hidden"></text>
      <rect class="chart-touch zoom-touch" x="0" y="0" width="${圖寬}" height="${下下}"/>
    </svg>`;

  // 滑鼠位置 → 第幾天、價格（畫線、十字線用）
  放大座標 = { 寬, 高, 起, 天數, 間隔, X, 價Y, Y轉價, 價上, 價下, 下下, 圖寬, 價字 };

  // 上面那行：滑到哪天就顯示那天；沒滑的時候顯示最後一天
  const 資訊 = 放大內容.querySelector(".zoom-info");
  const 內容 = (i) => {
    const g = 起 + i, 收 = 資.收們[g];
    const 前 = 資.收們.slice(0, g).reverse().find((v) => v != null);
    const 漲 = 收 != null && 前 ? ((收 - 前) / 前) * 100 : null;
    const 值 = (v, 位 = 2) => (v == null ? "—" : 逗(Math.round(v * 10 ** 位) / 10 ** 位));
    const 段們 = [
      `<span class="chart-day">${短日期(資.日期們[g])}</span>`,
      資.開們[g] != null ? `<span>開 <b>${值(資.開們[g])}</b> 高 <b>${值(資.高們[g])}</b> 低 <b>${值(資.低們[g])}</b></span>` : "",
      `<span>收 <b>${值(收)}</b>${漲 != null ? ` <b class="${色(漲)}">${號(漲)}%</b>` : ""}</span>`,
      ...(指.型態們[g] || []).map((x) => `<span class="zoom-pat-name"><i class="${x.方向 > 0 ? "up" : x.方向 < 0 ? "down" : "flat"}">${x.方向 > 0 ? "▲" : x.方向 < 0 ? "▼" : "●"}</i>${x.名}</span>`),
      ...均線們.map((m) => `<span class="chart-legend"><i class="${m.類}"></i>${m.名} <b>${值(m.值們[i])}</b></span>`),
      布林 ? `<span class="chart-legend"><i class="boll"></i>布林 <b>${值(布林.上[i])}／${值(布林.下[i])}</b></span>` : "",
      下.當天(g),
    ];
    return 段們.filter(Boolean).join("");
  };
  const 顯示 = (i) => { 資訊.innerHTML = 內容(i); };
  資訊.style.minHeight = "";
  const 字數 = (i) => 內容(i).replace(/<[^>]*>/g, "").length;
  let 最長 = 0;
  for (let i = 0; i < 天數; i++) if (字數(i) > 字數(最長)) 最長 = i;
  顯示(最長);
  資訊.style.minHeight = `${資訊.offsetHeight}px`;
  顯示(天數 - 1);
  // 滑到線上時標出名字（chart.js 的 走勢線名）：價格區的線＋下面那一格的線
  const 價格線們 = [
    ...(K線 ? [] : [{ 名: "收盤", 值們: 收們 }]),
    ...均線們.map((m) => ({ 名: m.名, 值們: m.值們 })),
    ...(布林 ? [{ 名: "布林上軌", 值們: 布林.上 }, { 名: "布林中線", 值們: 布林.中 }, { 名: "布林下軌", 值們: 布林.下 }] : []),
  ].map((線) => ({ Y: 價Y, 字: 價字, ...線 }));
  const svg = 盒.querySelector("svg");
  放大接滑鼠(svg, 顯示, 走勢線名(svg, [...價格線們, ...(下.線們 || [])], X, 圖寬));
}

// 下面那一格：回傳 {名稱, 圖（SVG）, 當天(全部的第幾天)（上面那行的文字）}
function 放大下方圖(資, 起, 天數, X, 上, 下, 間隔, 圖寬) {
  const 名 = 放大設定.下方;
  const 切 = (值們) => 值們.slice(起, 起 + 天數);
  const 條寬 = Math.max(1, 間隔 * 0.62);
  const 線Y = (最低, 最高) => (v) => 下 - ((v - 最低) / (最高 - 最低 || 1)) * (下 - 上);
  const 路徑 = (值們, Y) => 走勢路徑(值們, X, Y);
  const 參考線 = (Y, 值們, 字 = (v) => v) => 值們.map((v) => `<line class="chart-grid" x1="0" x2="${圖寬}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/>
    <text class="zoom-label" x="${圖寬 + 6}" y="${(Y(v) + 4).toFixed(1)}">${字(v)}</text>`).join("");
  const 有值 = (...列們) => 列們.flatMap(切).filter((v) => v != null);
  const 兩位 = (v) => (v == null ? "—" : v.toFixed(2));

  if (名 === "KD" || 名 === "RSI") {
    const Y = 線Y(0, 100);
    if (名 === "KD") {
      const { K們, D們 } = 資.指標.KD;
      return {
        名稱: "KD（9 日）",
        圖: `${參考線(Y, [80, 50, 20])}<path class="zoom-ind1" data-line="K 值" d="${路徑(切(K們), Y)}"/><path class="zoom-ind2" data-line="D 值" d="${路徑(切(D們), Y)}"/>`,
        線們: [{ 名: "K 值", 值們: 切(K們), Y, 字: 兩位 }, { 名: "D 值", 值們: 切(D們), Y, 字: 兩位 }],
        當天: (g) => `<span class="chart-legend"><i class="ind1"></i>K <b>${兩位(K們[g])}</b></span><span class="chart-legend"><i class="ind2"></i>D <b>${兩位(D們[g])}</b></span>`,
      };
    }
    const R = 資.指標.RSI;
    return {
      名稱: "RSI（14 日）",
      圖: `${參考線(Y, [70, 50, 30])}<path class="zoom-ind1" data-line="RSI" d="${路徑(切(R), Y)}"/>`,
      線們: [{ 名: "RSI", 值們: 切(R), Y, 字: 兩位 }],
      當天: (g) => `<span class="chart-legend"><i class="ind1"></i>RSI <b>${兩位(R[g])}</b></span>`,
    };
  }
  if (名 === "MACD") {
    const { DIF, 訊號, 柱 } = 資.指標.MACD;
    const 值們 = [...切(DIF), ...切(訊號), ...切(柱)].filter((v) => v != null);
    const 大 = Math.max(...值們.map(Math.abs), 0.01);
    const Y = 線Y(-大, 大);
    const 柱們 = 切(柱).map((v, i) => (v == null ? "" : `<rect class="${v >= 0 ? "bar-up" : "bar-down"}" x="${(X(i) - 條寬 / 2).toFixed(1)}" y="${Math.min(Y(0), Y(v)).toFixed(1)}" width="${條寬.toFixed(1)}" height="${Math.max(0.5, Math.abs(Y(v) - Y(0))).toFixed(1)}"/>`)).join("");
    return {
      名稱: "MACD（12, 26, 9）",
      圖: `<line class="chart-zero" x1="0" x2="${圖寬}" y1="${Y(0)}" y2="${Y(0)}"/>${柱們}<path class="zoom-ind1" data-line="DIF" d="${路徑(切(DIF), Y)}"/><path class="zoom-ind2" data-line="訊號線" d="${路徑(切(訊號), Y)}"/>`,
      線們: [{ 名: "DIF", 值們: 切(DIF), Y, 字: 兩位 }, { 名: "訊號線", 值們: 切(訊號), Y, 字: 兩位 }],
      當天: (g) => `<span class="chart-legend"><i class="ind1"></i>DIF <b>${兩位(DIF[g])}</b></span><span class="chart-legend"><i class="ind2"></i>訊號 <b>${兩位(訊號[g])}</b></span><span>柱 <b class="${色(柱[g] ?? 0)}">${兩位(柱[g])}</b></span>`,
    };
  }
  if (名 === "乖離率") {
    const a = 資.指標.乖離20, b = 資.指標.乖離60;
    const 大 = Math.max(1, ...有值(a, b).map(Math.abs));
    const Y = 線Y(-大, 大);
    const 格 = Math.max(1, Math.floor(大 / 2));
    return {
      名稱: "乖離率（%，20 日・60 日）",
      圖: `${參考線(Y, [格, -格], (v) => 號(v, 0))}<line class="chart-zero" x1="0" x2="${圖寬}" y1="${Y(0)}" y2="${Y(0)}"/><path class="zoom-ind1" data-line="20日乖離" d="${路徑(切(a), Y)}"/><path class="zoom-ind2" data-line="60日乖離" d="${路徑(切(b), Y)}"/>`,
      線們: [{ 名: "20日乖離", 值們: 切(a), Y, 字: (v) => 號(v) + "%" }, { 名: "60日乖離", 值們: 切(b), Y, 字: (v) => 號(v) + "%" }],
      當天: (g) => `<span class="chart-legend"><i class="ind1"></i>20日 <b class="${色(a[g] ?? 0)}">${a[g] == null ? "—" : 號(a[g]) + "%"}</b></span><span class="chart-legend"><i class="ind2"></i>60日 <b class="${色(b[g] ?? 0)}">${b[g] == null ? "—" : 號(b[g]) + "%"}</b></span>`,
    };
  }
  if (名 === "DMI") {
    const { 正DI, 負DI, ADX } = 資.指標.DMI;
    const Y = 線Y(0, Math.max(50, ...有值(正DI, 負DI, ADX)));
    return {
      名稱: "DMI（14 日）",
      圖: `${參考線(Y, [20, 40])}<path class="zoom-dmi-up" data-line="+DI" d="${路徑(切(正DI), Y)}"/><path class="zoom-dmi-down" data-line="−DI" d="${路徑(切(負DI), Y)}"/><path class="zoom-adx" data-line="ADX" d="${路徑(切(ADX), Y)}"/>`,
      線們: [{ 名: "+DI", 值們: 切(正DI), Y, 字: 兩位 }, { 名: "−DI", 值們: 切(負DI), Y, 字: 兩位 }, { 名: "ADX", 值們: 切(ADX), Y, 字: 兩位 }],
      當天: (g) => `<span class="chart-legend"><i class="dmi-up"></i>+DI <b>${兩位(正DI[g])}</b></span><span class="chart-legend"><i class="dmi-down"></i>−DI <b>${兩位(負DI[g])}</b></span><span class="chart-legend"><i class="adx"></i>ADX <b>${兩位(ADX[g])}</b></span>`,
    };
  }
  if (名 === "OBV") {
    const { 值們: O, 均 } = 資.指標.OBV;
    const 值們 = 有值(O, 均);
    if (!值們.length) return { 名稱: "OBV・沒有成交量資料", 圖: "", 當天: () => "" };
    const 低 = Math.min(...值們), 高 = Math.max(...值們);
    const Y = 線Y(低, 高);
    const 萬 = (v) => (Math.abs(v) >= 10000 ? `${逗(Math.round(v / 10000))}萬` : 逗(Math.round(v)));
    return {
      名稱: "OBV 能量潮（張）",
      圖: `${參考線(Y, [高, 低], 萬)}<path class="zoom-ind1" data-line="OBV" d="${路徑(切(O), Y)}"/><path class="zoom-ind2" data-line="OBV 20日平均" d="${路徑(切(均), Y)}"/>`,
      線們: [{ 名: "OBV", 值們: 切(O), Y, 字: 萬 }, { 名: "OBV 20日平均", 值們: 切(均), Y, 字: 萬 }],
      當天: (g) => `<span class="chart-legend"><i class="ind1"></i>OBV <b>${O[g] == null ? "—" : 萬(O[g])}</b></span><span class="chart-legend"><i class="ind2"></i>20日平均 <b>${均[g] == null ? "—" : 萬(均[g])}</b></span>`,
    };
  }
  if (名 === "ATR") {
    const A = 資.指標.ATR;
    const 大 = Math.max(...有值(A), 0.01);
    const Y = 線Y(0, 大 * 1.1);
    return {
      名稱: "ATR（14 日，元）",
      圖: `${參考線(Y, [大], (v) => v.toFixed(v >= 10 ? 0 : 2))}<path class="zoom-ind1" data-line="ATR" d="${路徑(切(A), Y)}"/>`,
      線們: [{ 名: "ATR", 值們: 切(A), Y, 字: (v) => 兩位(v) + " 元" }],
      當天: (g) => `<span class="chart-legend"><i class="ind1"></i>ATR <b>${兩位(A[g])} 元</b>${A[g] != null && 資.收們[g] ? `（${((A[g] / 資.收們[g]) * 100).toFixed(1)}%）` : ""}</span>`,
    };
  }
  // 成交量、外資、投信：長條
  const 是量 = 名 === "成交量";
  const 原 = 是量 ? 資.量們 : 名 === "外資" ? 資.外資們 : 資.投信們;
  const 值們 = 切(原);
  const 大 = Math.max(1, ...值們.map((v) => Math.abs(v ?? 0)));
  const 中線 = 是量 ? 下 : (上 + 下) / 2;
  const 長條們 = 值們.map((v, i) => {
    if (!v) return "";
    const g = 起 + i;
    const 長 = (Math.abs(v) / 大) * (中線 - 上);
    // 量的顏色：K 線看收盤比開盤，沒有開盤就看比前一天
    const 前 = 資.收們.slice(0, g).reverse().find((x) => x != null);
    const 漲 = 是量 ? (資.開們[g] != null ? 資.收們[g] - 資.開們[g] : 資.收們[g] - (前 ?? 資.收們[g])) : v;
    const 類 = 漲 > 0 ? "bar-up" : 漲 < 0 ? "bar-down" : "bar-flat";
    return `<rect class="${類}" x="${(X(i) - 條寬 / 2).toFixed(1)}" y="${(v > 0 ? 中線 - 長 : 中線).toFixed(1)}" width="${條寬.toFixed(1)}" height="${Math.max(0.5, 長).toFixed(1)}"/>`;
  }).join("");
  return {
    名稱: 是量 ? `${資.量名 || "成交量"}（${資.量單位 || "張"}）${值們.every((v) => v == null) ? "・沒有資料" : ""}` : `${名}買賣超（張）${值們.every((v) => v == null) ? "・還沒有資料" : ""}`,
    圖: `${是量 ? "" : `<line class="chart-zero" x1="0" x2="${圖寬}" y1="${中線}" y2="${中線}"/>`}${長條們}`,
    當天: (g) => (原[g] == null ? `<span>${名} <b>—</b></span>` : 是量 ? `<span>${資.量名 || "量"} <b>${逗(原[g])} ${資.量單位 || "張"}</b></span>` : `<span>${名} <b class="${色(原[g])}">${號逗(原[g])} 張</b></span>`),
  };
}

// ===== 5. 滑鼠／手指：十字線、畫線 =====
function 放大接滑鼠(svg, 顯示, 線名) {
  const 座 = 放大座標;
  const 觸 = svg.querySelector(".zoom-touch");
  const 十X = svg.querySelector(".zoom-cross-x"), 十Y = svg.querySelector(".zoom-cross-y");
  const 價底 = svg.querySelector(".zoom-cross-bg"), 價字 = svg.querySelector(".zoom-cross-price");
  const 預覽 = svg.querySelector(".zoom-preview"), 預覽框 = svg.querySelector(".zoom-preview-box");
  const 位置 = (事件) => {
    const 框 = svg.getBoundingClientRect();
    const x = ((事件.clientX - 框.left) / 框.width) * 座.寬;
    const y = ((事件.clientY - 框.top) / 框.height) * 座.高;
    const i = Math.min(座.天數 - 1, Math.max(0, Math.floor(x / 座.間隔)));
    return { i, y, 在價區: y >= 座.價上 && y <= 座.價下 };
  };
  const 藏 = (元素們, 藏起來) => 元素們.forEach((e) => e.setAttribute("visibility", 藏起來 ? "hidden" : "visible"));
  const 移 = (事件) => {
    const { i, y, 在價區 } = 位置(事件);
    顯示(i);
    if (!放大畫線模式) 線名(i, y, 事件.pointerType === "touch");   // 畫線的時候不要擋住
    藏([十X], false);
    十X.setAttribute("x1", 座.X(i)); 十X.setAttribute("x2", 座.X(i));
    藏([十Y, 價底, 價字], !在價區);
    if (在價區) {
      十Y.setAttribute("y1", y); 十Y.setAttribute("y2", y);
      價底.setAttribute("y", y - 9);
      價字.setAttribute("y", y + 4);
      價字.textContent = 座.價字(座.Y轉價(y));
    }
    // 畫趨勢線時，第一個點到滑鼠之間先畫一條預覽線
    if (放大畫線模式 === "趨勢" && 放大第一點 && 在價區) {
      const 第一 = 放大目前.日期們.indexOf(放大第一點[0]) - 座.起;
      預覽.setAttribute("x1", 座.X(第一)); 預覽.setAttribute("y1", 座.價Y(放大第一點[1]));
      預覽.setAttribute("x2", 座.X(i)); 預覽.setAttribute("y2", y);
      藏([預覽], false);
    }
    // 畫方框時，第一個角到滑鼠之間先畫一個預覽框
    if (放大畫線模式 === "方框" && 放大第一點 && 在價區) {
      const x1 = 座.X(放大目前.日期們.indexOf(放大第一點[0]) - 座.起), y1 = 座.價Y(放大第一點[1]);
      const x2 = 座.X(i);
      預覽框.setAttribute("x", Math.min(x1, x2)); 預覽框.setAttribute("width", Math.abs(x2 - x1));
      預覽框.setAttribute("y", Math.min(y1, y)); 預覽框.setAttribute("height", Math.abs(y - y1));
      藏([預覽框], false);
    }
  };
  const 離開 = () => { 顯示(座.天數 - 1); 線名(null); 藏([十X, 十Y, 價底, 價字, 預覽, 預覽框], true); };
  觸.addEventListener("pointermove", 移);
  觸.addEventListener("pointerdown", 移);
  觸.addEventListener("pointerleave", 離開);
  觸.addEventListener("pointercancel", 離開);
  觸.addEventListener("click", (事件) => {
    if (!放大畫線模式) return;
    const { i, y, 在價區 } = 位置(事件);
    if (!在價區) return;
    const 日期 = 放大目前.日期們[座.起 + i];
    const 價 = Math.round(座.Y轉價(y) * 100) / 100;
    const 線們 = (放大線們[放大目前.代號] ??= []);
    if (放大畫線模式 === "水平") {
      線們.push({ 種類: "水平", 價 });
    } else if (!放大第一點) {
      放大第一點 = [日期, 價];
      放大更新按鈕();
      return;
    } else {
      if (日期 === 放大第一點[0]) return;   // 同一天兩個點畫不出斜線、方框
      線們.push({ 種類: 放大畫線模式, 點們: [放大第一點, [日期, 價]].sort((a, b) => a[0].localeCompare(b[0])) });
    }
    放大存線();
    放大畫線模式 = null;
    放大第一點 = null;
    放大更新按鈕();
    放大畫();
  });
}

// ===== 6. 按鈕 =====
放大視窗.addEventListener("click", (事件) => {
  const t = 事件.target;
  if (t === 放大視窗 || t.closest(".dialog-close")) { 放大關閉(); return; }
  const 按 = (名) => t.closest(`[${名}]`);
  let b;
  if ((b = 按("data-zoom-type"))) {
    走勢目前圖型 = b.dataset.zoomType;
    try { localStorage.setItem("走勢圖型", 走勢目前圖型); } catch {}
  } else if ((b = 按("data-zoom-range"))) {
    走勢目前範圍 = b.dataset.zoomRange;
    放大縮放 = null;
  } else if ((b = 按("data-zoom-scale"))) {
    if (!放大座標) return;
    const 方向 = b.dataset.zoomScale;
    if (方向 === "reset") 放大縮放 = null;
    else {   // 按鈕：以最右邊（最新那天）為準放大縮小
      const { 起, 天數 } = 放大看的範圍();
      放大改範圍(天數 * (方向 === "in" ? 0.7 : 1 / 0.7), 起 + 天數, 1);
      return;
    }
  } else if ((b = 按("data-zoom-over"))) {
    放大設定[b.dataset.zoomOver] = !放大設定[b.dataset.zoomOver];
    放大存設定();
  } else if ((b = 按("data-zoom-lower"))) {
    放大設定.下方 = b.dataset.zoomLower;
    放大存設定();
  } else if ((b = 按("data-zoom-draw"))) {
    放大畫線模式 = 放大畫線模式 === b.dataset.zoomDraw ? null : b.dataset.zoomDraw;   // 再按一次取消
    放大第一點 = null;
  } else if (按("data-zoom-undo")) {
    放大線們[放大目前?.代號]?.pop();
    放大存線();
  } else if (按("data-zoom-clear")) {
    const 線們 = 放大線們[放大目前?.代號];
    if (!線們?.length || !confirm(`清除這檔畫的 ${線們.length} 條線？`)) return;
    delete 放大線們[放大目前.代號];
    放大存線();
  } else {
    return;
  }
  放大更新按鈕();
  放大畫();
});

// Esc：正在畫線就先取消畫線，不要直接關掉視窗；沒在畫線就照常關掉
放大視窗.addEventListener("cancel", (事件) => {
  事件.preventDefault();
  if (!放大畫線模式) { 放大關閉(); return; }
  放大畫線模式 = null;
  放大第一點 = null;
  放大更新按鈕();
  放大畫();
});

// ===== 7. 縮放、拖曳看圖 =====
// 錨點：放大縮小時「固定不動的那個位置」（滑鼠所在的那天）
//   位置 = 全部資料的第幾天（可以有小數），比例 = 它在圖上的左右位置（0＝最左、1＝最右）
// 現在要看的那段：剛縮放、還沒重畫時用 放大縮放（連續滾輪才不會用到舊的）
function 放大看的範圍() {
  return 放大縮放 ? { 起: 放大縮放.末 - 放大縮放.天數 + 1, 天數: 放大縮放.天數 } : { 起: 放大座標.起, 天數: 放大座標.天數 };
}
function 放大改範圍(新天數, 位置, 比例) {
  const 全長 = 放大目前?.日期們.length;
  if (!全長) return;
  新天數 = Math.round(Math.min(全長, Math.max(Math.min(放大最少天, 全長), 新天數)));
  const 起 = Math.round(Math.min(全長 - 新天數, Math.max(0, 位置 - 比例 * 新天數)));
  const 新 = { 末: 起 + 新天數 - 1, 天數: 新天數 };
  const 舊 = 放大看的範圍();
  if (新.天數 === 舊.天數 && 起 === 舊.起) return;   // 沒變就不用重畫
  放大縮放 = 新;
  放大排畫();
}
// 拖曳時事件很多，一個畫面只重畫一次
let 放大排了 = false;
function 放大排畫() {
  if (放大排了) return;
  放大排了 = true;
  requestAnimationFrame(() => { 放大排了 = false; 放大畫(); });
}
// 螢幕上的 x → 圖上的比例、全部資料的第幾天
function 放大螢幕位置(svg, clientX) {
  const 框 = svg.getBoundingClientRect(), 座 = 放大座標, 看 = 放大看的範圍();
  const 比例 = Math.min(1, Math.max(0, ((clientX - 框.left) / 框.width) * 座.寬 / 座.圖寬));
  return { 比例, 位置: 看.起 + 比例 * 看.天數, 每天px: (框.width / 座.寬) * (座.圖寬 / 看.天數) };
}

// 滾輪（筆電觸控板兩指撥也是）：往上放大、往下縮小，滑鼠指的那天不動
放大視窗.addEventListener("wheel", (事件) => {
  const svg = 事件.target.closest?.(".zoom-chart");
  if (!svg || !放大座標) return;
  事件.preventDefault();
  const { 比例, 位置 } = 放大螢幕位置(svg, 事件.clientX);
  放大改範圍(放大看的範圍().天數 * (事件.deltaY < 0 ? 0.85 : 1 / 0.85), 位置, 比例);
}, { passive: false });

// 按住拖曳（滑鼠）：左右移動；兩指（手機）：捏開放大、捏合縮小、一起移動
const 放大指們 = new Map();   // 按在圖上的手指：pointerId → x
let 放大拖 = null;           // 拖曳開始時的狀態
放大視窗.addEventListener("pointerdown", (事件) => {
  const svg = 事件.target.closest?.(".zoom-chart");
  if (!svg || !放大座標 || 放大畫線模式) return;
  if (事件.pointerType === "mouse") {
    if (事件.button !== 0) return;
    放大拖 = { 種類: "滑鼠", x: 事件.clientX, ...放大看的範圍(), 每天px: 放大螢幕位置(svg, 事件.clientX).每天px };
    return;
  }
  放大指們.set(事件.pointerId, 事件.clientX);
  if (放大指們.size === 2) {
    const [a, b] = [...放大指們.values()];
    const 中 = 放大螢幕位置(svg, (a + b) / 2);
    放大拖 = { 種類: "兩指", 距: Math.max(20, Math.abs(a - b)), 天數: 放大看的範圍().天數, 位置: 中.位置 };
  }
});
放大視窗.addEventListener("pointermove", (事件) => {
  if (!放大拖 || !放大座標) return;
  const svg = 放大內容.querySelector(".zoom-chart");
  if (!svg) return;
  if (放大拖.種類 === "滑鼠") {
    if (!(事件.buttons & 1)) { 放大拖 = null; return; }
    const 移 = Math.round((放大拖.x - 事件.clientX) / 放大拖.每天px);
    if (移) svg.classList.add("dragging");
    放大改範圍(放大拖.天數, 放大拖.起 + 移, 0);
    return;
  }
  if (!放大指們.has(事件.pointerId)) return;
  放大指們.set(事件.pointerId, 事件.clientX);
  if (放大指們.size !== 2) return;
  const [a, b] = [...放大指們.values()];
  const 中 = 放大螢幕位置(svg, (a + b) / 2);
  // 兩指距離變大＝放大（天數變少）；一開始兩指中間那天，跟著兩指中間走
  放大改範圍(放大拖.天數 * (放大拖.距 / Math.max(20, Math.abs(a - b))), 放大拖.位置, 中.比例);
});
const 放大放開 = (事件) => {
  放大指們.delete(事件.pointerId);
  if (放大拖?.種類 === "滑鼠" || 放大指們.size < 2) {
    放大拖 = null;
    放大內容.querySelector(".zoom-chart")?.classList.remove("dragging");
  }
};
addEventListener("pointerup", 放大放開);
addEventListener("pointercancel", 放大放開);

// 關掉放大視窗：小圖可能換了圖型、範圍，照新的設定重畫
//   不靠 dialog 的 close 事件（有的瀏覽器不一定會發），關的時候直接呼叫
function 放大關閉() {
  放大視窗.close();
  const 區 = 放大目前 && document.querySelector(`[data-chart-code="${放大目前.代號}"]`);
  if (!區) return;
  區.querySelectorAll("[data-chart-type]").forEach((b) => b.classList.toggle("active", b.dataset.chartType === 走勢目前圖型));
  區.querySelectorAll("[data-chart-range]").forEach((b) => b.classList.toggle("active", b.dataset.chartRange === 走勢目前範圍));
  走勢畫圖(區.dataset.chartCode);
}

// 視窗大小改變（手機轉橫向、拉視窗）：照新的寬度重畫
let 放大重畫計時 = null;
addEventListener("resize", () => {
  if (!放大視窗.open) return;
  clearTimeout(放大重畫計時);
  放大重畫計時 = setTimeout(放大畫, 150);
});

// 個股總覽「近期走勢」的「⤢ 放大」按鈕（chart.js 的 走勢區塊）
document.addEventListener("click", (事件) => {
  const 按鈕 = 事件.target.closest("[data-chart-zoom]");
  if (按鈕) 放大打開(按鈕.dataset.chartZoom);
});
