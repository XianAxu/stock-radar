// 走勢圖放大：個股總覽「近期走勢」右上的「⤢ 放大」，跳出一個大視窗（手機上是全螢幕）
//   1. 大圖：折線／K 線、3 個月／6 個月／1 年（跟小圖共用 走勢目前圖型）
//   2. 技術指標：疊在價格上的「均線」「布林通道」，下面一格可以換成 成交量／KD／MACD／RSI／外資／投信
//   3. 自己畫線：趨勢線（點兩下）、水平線（點一下），存在 localStorage 的「走勢畫線」，下次打開同一檔還在
// 資料：chart.js 的 走勢資料（60 天）＋走勢載入長（一年）＋走勢載入K（開高低）
//   指標一律用「全部的資料」算完再切出要看的那段：MACD、KD 要一段時間才會穩定，切了再算會不準
// 指標和畫線只是看圖的輔助，畫面上一直寫著「不是買賣建議」
// 這個檔案最上層的名字都用「放大」開頭；排在 chart.js 後面

const 放大視窗 = document.getElementById("chart-dialog");
const 放大內容 = document.getElementById("chart-zoom");

// ===== 1. 設定（記在 localStorage，下次打開一樣） =====
const 放大下方們 = ["成交量", "KD", "MACD", "RSI", "外資", "投信"];
const 放大設定 = (() => {
  const 預設 = { 均線: true, 布林: false, 下方: "成交量" };
  try { return { ...預設, ...JSON.parse(localStorage.getItem("走勢放大") || "{}") }; } catch { return 預設; }
})();
const 放大存設定 = () => { try { localStorage.setItem("走勢放大", JSON.stringify(放大設定)); } catch {} };

// 畫的線：{代號: [{種類: "趨勢", 點們: [[日期, 價], [日期, 價]]} 或 {種類: "水平", 價}]}
const 放大線們 = (() => { try { return JSON.parse(localStorage.getItem("走勢畫線") || "{}") || {}; } catch { return {}; } })();
const 放大存線 = () => { try { localStorage.setItem("走勢畫線", JSON.stringify(放大線們)); } catch {} };

let 放大目前 = null;        // {代號, 日期們, 收們, 開們, 高們, 低們, 量們, 外資們, 投信們, 指標}
let 放大畫線模式 = null;    // null（看圖）、"趨勢"、"水平"
let 放大第一點 = null;      // 畫趨勢線時，第一下點的 [日期, 價]
let 放大座標 = null;        // 最近一次畫圖的換算方式（滑鼠位置 → 第幾天、價格）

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
async function 放大打開(代號) {
  放大目前 = null;
  放大畫線模式 = null;
  放大第一點 = null;
  放大內容.innerHTML = `
    <div class="dialog-head">
      <div><div class="dialog-title">${證券名稱(代號) || 代號} <span class="code">${代號}</span></div>
        <div class="tile-sub">放大走勢・技術指標・畫線</div></div>
      <button class="dialog-close" aria-label="關閉">✕</button>
    </div>
    <div class="zoom-bar">
      <div class="mini-tabs chart-tabs">${["折線", "K線"].map((名) => `<button data-zoom-type="${名}">${名.replace("K線", "K 線")}</button>`).join("")}</div>
      <div class="mini-tabs chart-tabs">${Object.keys(走勢範圍們).map((名) => `<button data-zoom-range="${名}">${名.replace("個月", " 個月").replace("1年", "1 年")}</button>`).join("")}</div>
      <div class="mini-tabs chart-tabs"><button data-zoom-over="均線">均線</button><button data-zoom-over="布林">布林通道</button></div>
    </div>
    <div class="zoom-bar">
      <div class="mini-tabs chart-tabs zoom-lower">${放大下方們.filter((名) => !(是ETF(代號) && 名 === "融資")).map((名) => `<button data-zoom-lower="${名}">${名}</button>`).join("")}</div>
    </div>
    <div class="zoom-bar zoom-draw">
      <button class="ghost-btn" data-zoom-draw="趨勢">╱ 趨勢線</button>
      <button class="ghost-btn" data-zoom-draw="水平">─ 水平線</button>
      <button class="ghost-btn" data-zoom-undo>↶ 復原</button>
      <button class="ghost-btn" data-zoom-clear>清除畫線</button>
      <span class="zoom-hint"></span>
    </div>
    <div class="chart-info zoom-info"></div>
    <div class="zoom-box"><p class="note">載入走勢資料中…</p></div>
    <p class="note zoom-note">技術指標和自己畫的線只是看圖的輔助，同一張圖每個人解讀不同，不是買賣建議。</p>
    <details class="market-explain zoom-explain">
      <summary>這些指標是什麼？</summary>
      <ul>
        <li><b>均線</b>：最近 N 天收盤價的平均（黃 5 日、紫 20 日、橘 60 日）。價格在均線上面代表最近買的人大多賺錢。</li>
        <li><b>布林通道</b>：20 日線上下各加 2 個標準差。價格大部分時間在通道裡；通道變窄代表最近波動小，常常是大漲大跌前的盤整。</li>
        <li><b>KD</b>：今天收盤落在最近 9 天最高～最低之間的哪裡（0～100）。80 以上偏熱、20 以下偏冷；K 線（黃）往上穿過 D 線（紫）叫黃金交叉。強勢股可能一直停在 80 以上（鈍化）。</li>
        <li><b>MACD</b>：短期（12 日）和長期（26 日）平均的差（黃）跟它的 9 日平均（紫）；柱子紅的代表短期力道比較強、綠的比較弱。反應比 KD 慢，比較適合看中期方向。</li>
        <li><b>RSI</b>：最近 14 天漲的力道佔漲跌總力道幾 %。70 以上偏熱、30 以下偏冷。</li>
        <li><b>畫線</b>：趨勢線點兩個點（例如兩個低點連起來），會往右延伸成虛線；水平線點一下，常拿來標前高、前低。線存在這台電腦的瀏覽器裡。</li>
        <li>網站的回測顯示，單看技術型訊號扣掉交易成本後大多沒有效果，請當成參考就好。</li>
      </ul>
    </details>`;
  放大視窗.showModal();
  放大更新按鈕();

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
    const 收們 = 接好.數列[0];
    放大目前 = {
      代號, 日期們: 接好.日期們, 收們,
      開們: 接好.日期們.map((_, i) => K.開們[i] ?? null),
      高們: 接好.日期們.map((_, i) => K.高們[i] ?? null),
      低們: 接好.日期們.map((_, i) => K.低們[i] ?? null),
      量們: 接好.數列[3] || [], 外資們: 接好.數列[1] || [], 投信們: 接好.數列[2] || [],
    };
    const 高們 = 放大目前.高們.map((v, i) => v ?? 收們[i]), 低們 = 放大目前.低們.map((v, i) => v ?? 收們[i]);
    放大目前.指標 = {
      均線們: [[5, "ma5"], [20, "ma20"], [60, "ma60"]].map(([天, 類]) => ({ 名: `${天}日線`, 類, 值們: 走勢算均線(收們, 天) })),
      布林: 放大布林(收們),
      KD: 放大KD(收們, 高們, 低們),
      MACD: 放大MACD(收們),
      RSI: 放大RSI(收們),
    };
    放大畫();
  } catch {
    if (放大視窗.open) 放大內容.querySelector(".zoom-box").innerHTML = `<p class="note">走勢資料載入失敗，請稍後再試。</p>`;
  }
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
      : 放大畫線模式 === "水平" ? "在圖上點一下要畫的價位" : "";
  }
}

// ===== 4. 畫圖 =====
// SVG 的座標＝實際像素（量視窗裡的寬度），手機上字才不會縮到看不見；視窗大小改變時重畫
function 放大畫() {
  const 資 = 放大目前;
  const 盒 = 放大內容.querySelector(".zoom-box");
  if (!資 || !盒) return;
  const K線 = 走勢目前圖型 === "K線" && 資.開們.some((v) => v != null);
  const 天數 = Math.min(走勢範圍們[走勢目前範圍], 資.日期們.length);
  const 起 = 資.日期們.length - 天數;
  const 切 = (值們) => 值們.slice(起);
  const 指 = 資.指標;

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
    : `<path class="chart-line" d="${路徑(收們, 價Y)}"/>`;

  const 布林圖 = !布林 ? "" : `
    <path class="zoom-boll-fill" d="${路徑(布林.上, 價Y)} ${布林.下.map((v, i) => [v, i]).filter(([v]) => v != null).reverse().map(([v, i], k) => `${k ? "L" : "L"}${X(i).toFixed(1)},${價Y(v).toFixed(1)}`).join(" ")} Z"/>
    <path class="zoom-boll" d="${路徑(布林.上, 價Y)}"/><path class="zoom-boll" d="${路徑(布林.下, 價Y)}"/>
    <path class="zoom-boll mid" d="${路徑(布林.中, 價Y)}"/>`;
  const 均線圖 = 均線們.map((m) => `<path class="chart-ma ${m.類}" d="${路徑(m.值們, 價Y)}"/>`).join("");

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
      <line class="chart-zero" x1="0" x2="${圖寬}" y1="${價下}" y2="${價下}"/>
      <text class="zoom-label zoom-lower-name" x="0" y="${下上 - 8}">${下.名稱}</text>
      ${下.圖}
      ${畫的線}
      <line class="zoom-preview" visibility="hidden"/>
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
  放大接滑鼠(盒.querySelector("svg"), 顯示);
}

// 下面那一格：回傳 {名稱, 圖（SVG）, 當天(全部的第幾天)（上面那行的文字）}
function 放大下方圖(資, 起, 天數, X, 上, 下, 間隔, 圖寬) {
  const 名 = 放大設定.下方;
  const 切 = (值們) => 值們.slice(起, 起 + 天數);
  const 條寬 = Math.max(1, 間隔 * 0.62);
  const 線Y = (最低, 最高) => (v) => 下 - ((v - 最低) / (最高 - 最低 || 1)) * (下 - 上);
  const 路徑 = (值們, Y) => 走勢路徑(值們, X, Y);
  const 參考線 = (Y, 值們) => 值們.map((v) => `<line class="chart-grid" x1="0" x2="${圖寬}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/>
    <text class="zoom-label" x="${圖寬 + 6}" y="${(Y(v) + 4).toFixed(1)}">${v}</text>`).join("");
  const 兩位 = (v) => (v == null ? "—" : v.toFixed(2));

  if (名 === "KD" || 名 === "RSI") {
    const Y = 線Y(0, 100);
    if (名 === "KD") {
      const { K們, D們 } = 資.指標.KD;
      return {
        名稱: "KD（9 日）",
        圖: `${參考線(Y, [80, 50, 20])}<path class="zoom-ind1" d="${路徑(切(K們), Y)}"/><path class="zoom-ind2" d="${路徑(切(D們), Y)}"/>`,
        當天: (g) => `<span class="chart-legend"><i class="ind1"></i>K <b>${兩位(K們[g])}</b></span><span class="chart-legend"><i class="ind2"></i>D <b>${兩位(D們[g])}</b></span>`,
      };
    }
    const R = 資.指標.RSI;
    return {
      名稱: "RSI（14 日）",
      圖: `${參考線(Y, [70, 50, 30])}<path class="zoom-ind1" d="${路徑(切(R), Y)}"/>`,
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
      圖: `<line class="chart-zero" x1="0" x2="${圖寬}" y1="${Y(0)}" y2="${Y(0)}"/>${柱們}<path class="zoom-ind1" d="${路徑(切(DIF), Y)}"/><path class="zoom-ind2" d="${路徑(切(訊號), Y)}"/>`,
      當天: (g) => `<span class="chart-legend"><i class="ind1"></i>DIF <b>${兩位(DIF[g])}</b></span><span class="chart-legend"><i class="ind2"></i>訊號 <b>${兩位(訊號[g])}</b></span><span>柱 <b class="${色(柱[g] ?? 0)}">${兩位(柱[g])}</b></span>`,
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
    名稱: 是量 ? "成交量（張）" : `${名}買賣超（張）${值們.every((v) => v == null) ? "・還沒有資料" : ""}`,
    圖: `${是量 ? "" : `<line class="chart-zero" x1="0" x2="${圖寬}" y1="${中線}" y2="${中線}"/>`}${長條們}`,
    當天: (g) => (原[g] == null ? `<span>${名} <b>—</b></span>` : 是量 ? `<span>量 <b>${逗(原[g])} 張</b></span>` : `<span>${名} <b class="${色(原[g])}">${號逗(原[g])} 張</b></span>`),
  };
}

// ===== 5. 滑鼠／手指：十字線、畫線 =====
function 放大接滑鼠(svg, 顯示) {
  const 座 = 放大座標;
  const 觸 = svg.querySelector(".zoom-touch");
  const 十X = svg.querySelector(".zoom-cross-x"), 十Y = svg.querySelector(".zoom-cross-y");
  const 價底 = svg.querySelector(".zoom-cross-bg"), 價字 = svg.querySelector(".zoom-cross-price");
  const 預覽 = svg.querySelector(".zoom-preview");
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
  };
  const 離開 = () => { 顯示(座.天數 - 1); 藏([十X, 十Y, 價底, 價字, 預覽], true); };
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
      if (日期 === 放大第一點[0]) return;   // 同一天兩個點畫不出斜線
      線們.push({ 種類: "趨勢", 點們: [放大第一點, [日期, 價]].sort((a, b) => a[0].localeCompare(b[0])) });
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
