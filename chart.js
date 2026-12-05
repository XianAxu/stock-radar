// 個股走勢圖：上面是收盤價折線，下面是外資（或投信）每天的買賣超長條
// 用 SVG 自己畫，不用額外的套件
// data-chart.js 比較大，等第一次打開個股總覽才載入（「延遲載入」），首頁才不會變慢
// 這個檔案最上層的名字都用「走勢」開頭，避免跟其他檔案撞名

// ===== 1. 延遲載入資料 =====
let 走勢載入中 = null;   // 正在載入的 Promise；載入過一次就不用再載

function 走勢載入() {
  if (typeof 走勢資料 !== "undefined") return Promise.resolve();
  走勢載入中 ??= new Promise((成功, 失敗) => {
    // 動態加一個 <script src="data-chart.js">，跟寫在 index.html 裡的效果一樣，只是時間晚一點
    const 標籤 = document.createElement("script");
    標籤.src = "data-chart.js";
    標籤.onload = 成功;
    標籤.onerror = () => { 走勢載入中 = null; 失敗(); };   // 失敗了下次可以再試
    document.head.appendChild(標籤);
  });
  return 走勢載入中;
}

// ===== 2. 圖的尺寸（SVG 的座標，實際大小會跟著畫面縮放） =====
const 走勢尺寸 = {
  寬: 600,
  右邊留白: 64,      // 放最高、最低價的文字（手機上字比較大，要留寬一點）
  價上: 18, 價下: 150, // 折線區的上下（上面留一點空間，最高價的字才不會被切掉）
  條上: 168, 條下: 238, // 長條區的上下
  高: 258,           // 最下面放日期
};
const 走勢法人名 = { 1: "外資", 2: "投信" };
// 均線：顏色刻意不用紅綠（紅綠代表漲跌），5 日線黃色、20 日線紫色
const 走勢均線設定 = [
  { 天: 5, 名: "5日線", 類: "ma5" },
  { 天: 20, 名: "20日線", 類: "ma20" },
];

// 算 N 日均線：每一天往前找 N 個「有收盤價的日子」取平均；不滿 N 天就是 null（不畫）
function 走勢算均線(收盤們, 天) {
  return 收盤們.map((v, i) => {
    if (v == null) return null;
    const 最近 = [];
    for (let j = i; j >= 0 && 最近.length < 天; j--) {
      if (收盤們[j] != null) 最近.push(收盤們[j]);
    }
    return 最近.length === 天 ? 最近.reduce((a, b) => a + b, 0) / 天 : null;
  });
}

// 把一串數字變成 SVG 的折線路徑；遇到 null 就斷開，下一段用 M 重新起筆
function 走勢路徑(值們, X, Y) {
  let 路徑 = "", 斷開 = true;
  值們.forEach((v, i) => {
    if (v == null) { 斷開 = true; return; }
    路徑 += `${斷開 ? "M" : "L"}${X(i).toFixed(1)},${Y(v).toFixed(1)} `;
    斷開 = false;
  });
  return 路徑;
}
let 走勢目前法人 = 1;   // 1 = 外資、2 = 投信（對應資料裡的第幾條數列）

// 個股總覽裡先放一個空位，等資料載入後再畫進去
function 走勢區塊(代號) {
  return `
    <section class="ov-section chart-section" data-chart-code="${代號}">
      <div class="board-head">
        <h3>近期走勢</h3>
        <div class="mini-tabs chart-tabs">
          ${Object.entries(走勢法人名).map(([欄, 名]) =>
            `<button data-chart-inst="${欄}" class="${Number(欄) === 走勢目前法人 ? "active" : ""}">${名}</button>`).join("")}
        </div>
      </div>
      <div class="chart-info"></div>
      <div class="chart-box"><p class="note">載入走勢資料中…</p></div>
      <div class="chart-summary"></div>
    </section>`;
}

// ===== 3. 畫圖 =====
function 走勢畫(代號) {
  走勢載入()
    .then(() => 走勢畫圖(代號))
    .catch(() => {
      const 區 = document.querySelector(`[data-chart-code="${代號}"] .chart-box`);
      if (區) 區.innerHTML = `<p class="note">走勢資料載入失敗，請稍後再試。</p>`;
    });
}

function 走勢畫圖(代號) {
  const 區 = document.querySelector(`[data-chart-code="${代號}"]`);
  if (!區) return;   // 資料載入期間使用者已經關掉或換了別檔股票
  const 數列 = 走勢資料.全部[代號];
  if (!數列) {
    區.querySelector(".chart-box").innerHTML = `<p class="note">沒有這檔股票的走勢資料。</p>`;
    return;
  }

  const [收盤們, ...法人們] = 數列;
  const 法人值 = 法人們[走勢目前法人 - 1];
  const 日期們 = 走勢資料.日期們;
  const 天數 = 日期們.length;
  const 尺 = 走勢尺寸;
  const 圖寬 = 尺.寬 - 尺.右邊留白;
  const 間隔 = 圖寬 / 天數;
  const X = (i) => 間隔 * (i + 0.5);   // 第 i 天在圖上的橫座標（放在那一格的正中間）

  // 均線：每一天的「最近 N 天收盤價平均」（5 日線、20 日線）
  const 均線們 = 走勢均線設定.map((設定) => ({ ...設定, 值們: 走勢算均線(收盤們, 設定.天) }));

  // 價格：最高的在最上面、最低的在最下面
  // 上下範圍要把均線也算進去，不然均線可能超出圖外
  const 有價 = 收盤們.filter((v) => v != null);
  const 最高 = Math.max(...有價), 最低 = Math.min(...有價);   // 標在右邊的是收盤價的最高、最低
  const 全部值 = 有價.concat(...均線們.map((m) => m.值們.filter((v) => v != null)));
  const 軸高 = Math.max(...全部值), 軸低 = Math.min(...全部值);
  const 範圍 = 軸高 - 軸低 || 1;
  const 價Y = (v) => 尺.價下 - ((v - 軸低) / 範圍) * (尺.價下 - 尺.價上);

  const 線 = 走勢路徑(收盤們, X, 價Y);
  const 均線路徑 = 均線們
    .map((m) => `<path class="chart-ma ${m.類}" d="${走勢路徑(m.值們, X, 價Y)}"/>`)
    .join("");
  // 折線下方淡淡的面積：把線的頭尾往下拉到底部，圍成一塊
  const 第一 = 收盤們.findIndex((v) => v != null);
  const 最後 = 收盤們.length - 1 - [...收盤們].reverse().findIndex((v) => v != null);
  const 面積 = `${線} L${X(最後).toFixed(1)},${尺.價下} L${X(第一).toFixed(1)},${尺.價下} Z`;

  // 長條：以中線為 0，買超往上（紅）、賣超往下（綠）
  const 最大量 = Math.max(1, ...法人值.map((v) => Math.abs(v ?? 0)));
  const 中線 = (尺.條上 + 尺.條下) / 2;
  const 條寬 = Math.max(1, 間隔 * 0.62);
  const 長條們 = 法人值.map((v, i) => {
    if (!v) return "";
    const 長 = (Math.abs(v) / 最大量) * (中線 - 尺.條上);
    return `<rect class="${v > 0 ? "bar-up" : "bar-down"}" x="${(X(i) - 條寬 / 2).toFixed(1)}" y="${(v > 0 ? 中線 - 長 : 中線).toFixed(1)}" width="${條寬.toFixed(1)}" height="${Math.max(0.5, 長).toFixed(1)}"/>`;
  }).join("");

  // 日期：第一天、中間、最後一天
  const 日期標 = [0, Math.floor((天數 - 1) / 2), 天數 - 1]
    .map((i, k) => `<text class="chart-date" x="${X(i).toFixed(1)}" y="${尺.高 - 4}" text-anchor="${["start", "middle", "end"][k]}">${日期們[i].slice(5).replace("-", "/")}</text>`)
    .join("");

  區.querySelector(".chart-box").innerHTML = `
    <svg class="chart" viewBox="0 0 ${尺.寬} ${尺.高}" role="img" aria-label="近 ${天數} 日收盤價與${走勢法人名[走勢目前法人]}買賣超">
      <defs>
        <linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#22d3ee" stop-opacity="0.22"/>
          <stop offset="1" stop-color="#22d3ee" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <line class="chart-grid" x1="0" x2="${圖寬}" y1="${價Y(最高)}" y2="${價Y(最高)}"/>
      <line class="chart-grid" x1="0" x2="${圖寬}" y1="${價Y(最低)}" y2="${價Y(最低)}"/>
      <text class="chart-label" x="${圖寬 + 6}" y="${價Y(最高) + 4}">${逗(最高)}</text>
      <text class="chart-label" x="${圖寬 + 6}" y="${價Y(最低) + 4}">${逗(最低)}</text>
      <path class="chart-area" d="${面積}"/>
      ${均線路徑}
      <path class="chart-line" d="${線}"/>
      <line class="chart-zero" x1="0" x2="${圖寬}" y1="${中線}" y2="${中線}"/>
      <text class="chart-label" x="${圖寬 + 6}" y="${尺.條上 + 8}">${走勢法人名[走勢目前法人]}</text>
      ${長條們}
      ${日期標}
      <line class="chart-cross" y1="${尺.價上}" y2="${尺.條下}" visibility="hidden"/>
      <circle class="chart-dot" r="4" visibility="hidden"/>
      <rect class="chart-touch" x="0" y="0" width="${圖寬}" height="${尺.高}"/>
    </svg>`;

  // 區間摘要：這段期間漲跌多少、法人累計買賣超
  const 漲跌 = ((收盤們[最後] - 收盤們[第一]) / 收盤們[第一]) * 100;
  const 有法人 = 法人值.filter((v) => v != null);
  const 累計 = 有法人.reduce((a, b) => a + b, 0);
  // 最新收盤價在 20 日線之上還是之下、差幾 %
  const 月線 = 均線們.find((m) => m.天 === 20)?.值們[最後];
  const 離月線 = 月線 ? ((收盤們[最後] - 月線) / 月線) * 100 : null;
  const 月線文字 = 離月線 == null ? ""
    : `・收盤在 20 日線<b class="${色(離月線)}">${離月線 >= 0 ? "之上" : "之下"} ${號(離月線)}%</b>`;
  區.querySelector(".chart-summary").innerHTML = `
    ${最後 - 第一 + 1} 日漲跌 <b class="${色(漲跌)}">${號(漲跌)}%</b>${月線文字}
    ・${走勢法人名[走勢目前法人]}累計 <b class="${色(累計)}">${累計 > 0 ? "+" : ""}${逗(累計)} 張</b>（${有法人.length} 天）
    ${有法人.length < 天數 ? `<br><small>法人紀錄從 ${日期們[法人值.findIndex((v) => v != null)] ?? "—"} 開始累積，之後會自動補滿。</small>` : ""}`;

  // ===== 4. 滑過（手機用手指拖）時，顯示那一天的數字 =====
  const svg = 區.querySelector("svg");
  const 十字線 = svg.querySelector(".chart-cross");
  const 圓點 = svg.querySelector(".chart-dot");
  const 資訊 = 區.querySelector(".chart-info");

  function 顯示(i, 標出來) {
    const 收 = 收盤們[i];
    const 前 = 收盤們.slice(0, i).reverse().find((v) => v != null);   // 前一個有資料的日子
    const 當天漲 = 收 != null && 前 ? ((收 - 前) / 前) * 100 : null;
    const 法 = 法人值[i];
    資訊.innerHTML = `
      <span class="chart-day">${日期們[i]}</span>
      <span>收盤 <b>${收 != null ? 逗(收) : "—"}</b>${當天漲 != null ? ` <b class="${色(當天漲)}">${號(當天漲)}%</b>` : ""}</span>
      <span>${走勢法人名[走勢目前法人]} ${法 != null ? `<b class="${色(法)}">${法 > 0 ? "+" : ""}${逗(法)} 張</b>` : "<b>—</b>"}</span>
      ${均線們.map((m) => `<span class="chart-legend"><i class="${m.類}"></i>${m.名} <b>${m.值們[i] != null ? 逗(Math.round(m.值們[i] * 100) / 100) : "—"}</b></span>`).join("")}`;
    const 看得到 = 標出來 && 收 != null ? "visible" : "hidden";
    十字線.setAttribute("visibility", 標出來 ? "visible" : "hidden");
    十字線.setAttribute("x1", X(i)); 十字線.setAttribute("x2", X(i));
    圓點.setAttribute("visibility", 看得到);
    if (收 != null) { 圓點.setAttribute("cx", X(i)); 圓點.setAttribute("cy", 價Y(收)); }
  }

  // 把滑鼠（手指）的位置換算成第幾天
  function 第幾天(事件) {
    const 框 = svg.getBoundingClientRect();
    const x = ((事件.clientX - 框.left) / 框.width) * 尺.寬;
    return Math.min(天數 - 1, Math.max(0, Math.floor(x / 間隔)));
  }
  const 觸控區 = svg.querySelector(".chart-touch");
  觸控區.addEventListener("pointermove", (事件) => 顯示(第幾天(事件), true));
  觸控區.addEventListener("pointerdown", (事件) => 顯示(第幾天(事件), true));
  觸控區.addEventListener("pointerleave", () => 顯示(最後, false));
  觸控區.addEventListener("pointercancel", () => 顯示(最後, false));
  顯示(最後, false);   // 一開始顯示最新一天
}

// 切換外資／投信：記住選擇，重畫目前這張圖
document.addEventListener("click", (事件) => {
  const 按鈕 = 事件.target.closest("[data-chart-inst]");
  if (!按鈕) return;
  走勢目前法人 = Number(按鈕.dataset.chartInst);
  const 區 = 按鈕.closest("[data-chart-code]");
  區.querySelectorAll("[data-chart-inst]").forEach((b) => b.classList.toggle("active", b === 按鈕));
  走勢畫圖(區.dataset.chartCode);
});
