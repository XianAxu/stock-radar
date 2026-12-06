// 個股走勢圖：上面是收盤價折線，下面是長條（可以切換：外資、投信買賣超，成交量，融資增減）
// 用 SVG 自己畫，不用額外的套件
// data-chart.js 比較大，等第一次打開個股總覽才載入（「延遲載入」），首頁才不會變慢
// 這個檔案最上層的名字都用「走勢」開頭，避免跟其他檔案撞名

// ===== 1. 延遲載入資料 =====
// 個股的 data-chart.js 和 ETF 的 data-etf-chart.js（ETF.py）一起載入，載完把 ETF 併進 走勢資料.全部，
// 後面畫圖、自選股迷你圖就不用分個股還是 ETF
let 走勢載入中 = null;   // 正在載入的 Promise；載入過一次就不用再載

// 動態加一個 <script src="...">，跟寫在 index.html 裡的效果一樣，只是時間晚一點
function 走勢載入檔案(檔名) {
  return new Promise((成功, 失敗) => {
    const 標籤 = document.createElement("script");
    標籤.src = 檔名;
    標籤.onload = 成功;
    標籤.onerror = () => { 標籤.remove(); 失敗(); };
    document.head.appendChild(標籤);
  });
}

function 走勢載入() {
  走勢載入中 ??= Promise.all([
    走勢載入檔案("data-chart.js"),
    走勢載入檔案("data-etf-chart.js").catch(() => {}),   // ETF 走勢載入失敗不影響個股
  ])
    .then(走勢併入ETF)
    .catch((錯誤) => { 走勢載入中 = null; throw 錯誤; });   // 失敗了下次可以再試
  return 走勢載入中;
}

// ETF 走勢的日期照個股的日期們對齊（同一天放同一格）；個股有、ETF 沒有的那天放 null
function 走勢併入ETF() {
  if (typeof ETF走勢資料 === "undefined") return;
  const 第幾天 = new Map(ETF走勢資料.日期們.map((日期, i) => [日期, i]));
  const 對應 = 走勢資料.日期們.map((日期) => 第幾天.get(日期));
  Object.entries(ETF走勢資料.全部).forEach(([代號, 數列們]) => {
    走勢資料.全部[代號] = 數列們.map((數列) => 對應.map((i) => (i === undefined ? null : 數列[i])));
  });
}

// ===== 2. 圖的尺寸（SVG 的座標，實際大小會跟著畫面縮放） =====
const 走勢尺寸 = {
  寬: 600,
  右邊留白: 64,      // 放最高、最低價的文字（手機上字比較大，要留寬一點）
  價上: 18, 價下: 150, // 折線區的上下（上面留一點空間，最高價的字才不會被切掉）
  條上: 168, 條下: 238, // 長條區的上下
  高: 258,           // 最下面放日期
};
// 下面長條圖可以切換的四種：從資料裡拿哪一條數列、長條怎麼畫
//   正負：以中線為 0，增加往上（紅）、減少往下（綠）
//   量：從底部往上長，顏色跟著那天股價漲跌（台股看盤軟體的習慣）
// 走勢資料.全部[代號] 的五條數列：[收盤們, 外資們, 投信們, 張數們, 融資餘額們]
const 走勢下方們 = {
  外資: { 種類: "正負", 取值: (數列) => 數列[1] },
  投信: { 種類: "正負", 取值: (數列) => 數列[2] },
  成交量: { 種類: "量", 取值: (數列) => 數列[3] || [] },
  // 資料存的是每天的融資餘額，跟前一天相減才是「增減」；前一天沒資料就算不出來
  融資: { 種類: "正負", 取值: (數列) => 走勢相減(數列[4] || []) },
};
// ETF 沒有抓融資，不顯示「融資」按鈕；之前選了融資，換到 ETF 時先顯示外資
const 走勢可選們 = (代號) => Object.keys(走勢下方們).filter((名) => !(名 === "融資" && 是ETF(代號)));
const 走勢顯示哪個 = (代號) => (走勢可選們(代號).includes(走勢目前下方) ? 走勢目前下方 : "外資");
function 走勢相減(餘額們) {
  return 餘額們.map((v, i) => (v != null && 餘額們[i - 1] != null ? v - 餘額們[i - 1] : null));
}
// 均線：顏色刻意不用紅綠（紅綠代表漲跌），5 日線黃色、20 日線紫色
const 走勢均線設定 = [
  { 天: 5, 名: "5日線", 類: "ma5" },
  { 天: 20, 名: "20日線", 類: "ma20" },
];

// 所屬族群的走勢：族群輪動.py 算的「族群指數」（第一天 = 100）
// 換算成跟個股同一個起點的價格，疊在收盤價上，一眼看出個股比族群強還是弱
//   例如個股第一天 50 元、族群指數從 100 漲到 110 → 族群線最後畫在 55 元的位置
// 兩邊最後一天要是同一天才畫（不然日期對不起來）；天數不同時從最後一天往前對齊
function 走勢族群線(代號, 收盤們, 日期們) {
  const 族群 = 個股族群[代號];
  const 指數們 = 族群?.長走勢;
  if (!指數們 || 族群資料.日期 !== 日期們.at(-1)) return null;
  const 少 = 日期們.length - 指數們.length;   // 族群少幾天（前面補 null）
  const 對齊 = 日期們.map((_, i) => (i - 少 >= 0 ? 指數們[i - 少] : null));
  // 起點：個股和族群都有資料的第一天
  const 起 = 收盤們.findIndex((v, i) => v != null && 對齊[i] != null);
  if (起 < 0) return null;
  return {
    名稱: 族群.名稱,
    指數們: 對齊,
    起,
    值們: 對齊.map((v, i) => (v != null && i >= 起 ? (收盤們[起] * v) / 對齊[起] : null)),
  };
}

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

// 折線圖的「滑過看數字」：個股走勢圖和首頁大盤（taiex.js）共用
//   滑鼠移過去（手機用手指拖）時，十字線和圓點跟著移到那一天，再呼叫 寫文字(第幾天) 讓各自的圖更新上面那行字
//   滑鼠離開時呼叫 寫文字(null)，十字線和圓點藏起來
// SVG 裡要有 .chart-cross（十字線）、.chart-dot（圓點）、.chart-touch（接收滑鼠的透明方塊）
// 設定：寬 = SVG 座標的寬度、天數、間隔 = 每天佔多寬、X / Y = 第幾天、數值 → 座標、值們 = 圓點要放在哪條線上
function 走勢滑過(svg, { 寬, 天數, 間隔, X, Y, 值們, 寫文字 }) {
  const 十字線 = svg.querySelector(".chart-cross");
  const 圓點 = svg.querySelector(".chart-dot");

  function 標出(i) {
    寫文字(i);
    const 值 = i == null ? null : 值們[i];
    十字線.setAttribute("visibility", i == null ? "hidden" : "visible");
    圓點.setAttribute("visibility", 值 == null ? "hidden" : "visible");   // 那天沒資料就不放圓點
    if (i != null) { 十字線.setAttribute("x1", X(i)); 十字線.setAttribute("x2", X(i)); }
    if (值 != null) { 圓點.setAttribute("cx", X(i)); 圓點.setAttribute("cy", Y(值)); }
  }

  // 把滑鼠（手指）的位置換算成第幾天：SVG 實際顯示的大小跟座標不一樣，要先換算成座標
  function 第幾天(事件) {
    const 框 = svg.getBoundingClientRect();
    const x = ((事件.clientX - 框.left) / 框.width) * 寬;
    return Math.min(天數 - 1, Math.max(0, Math.floor(x / 間隔)));
  }

  const 觸控區 = svg.querySelector(".chart-touch");
  觸控區.addEventListener("pointermove", (事件) => 標出(第幾天(事件)));
  觸控區.addEventListener("pointerdown", (事件) => 標出(第幾天(事件)));
  觸控區.addEventListener("pointerleave", () => 標出(null));
  觸控區.addEventListener("pointercancel", () => 標出(null));
  標出(null);   // 一開始：沒有滑過的樣子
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
let 走勢目前下方 = "外資";   // 下面長條圖目前顯示哪一種（記住使用者的選擇，換股票也一樣）

// 個股總覽裡先放一個空位，等資料載入後再畫進去
function 走勢區塊(代號) {
  return `
    <section class="ov-section chart-section" data-chart-code="${代號}">
      <div class="board-head">
        <h3>近期走勢</h3>
        <div class="mini-tabs chart-tabs">
          ${走勢可選們(代號).map((名) =>
            `<button data-chart-view="${名}" class="${名 === 走勢顯示哪個(代號) ? "active" : ""}">${名}</button>`).join("")}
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
    區.querySelector(".chart-box").innerHTML = `<p class="note">沒有這檔的走勢資料。</p>`;
    return;
  }

  const 收盤們 = 數列[0];
  const 下方名 = 走勢顯示哪個(代號);
  const 下方 = 走勢下方們[下方名];
  const 下方值 = 下方.取值(數列);
  const 融資餘額們 = 數列[4] || [];
  const 日期們 = 走勢資料.日期們;
  const 天數 = 日期們.length;
  const 尺 = 走勢尺寸;
  const 圖寬 = 尺.寬 - 尺.右邊留白;
  const 間隔 = 圖寬 / 天數;
  const X = (i) => 間隔 * (i + 0.5);   // 第 i 天在圖上的橫座標（放在那一格的正中間）

  // 均線：每一天的「最近 N 天收盤價平均」（5 日線、20 日線）
  const 均線們 = 走勢均線設定.map((設定) => ({ ...設定, 值們: 走勢算均線(收盤們, 設定.天) }));
  const 族群線 = 走勢族群線(代號, 收盤們, 日期們);

  // 價格：最高的在最上面、最低的在最下面
  // 上下範圍要把均線、族群線也算進去，不然可能超出圖外
  const 有價 = 收盤們.filter((v) => v != null);
  const 最高 = Math.max(...有價), 最低 = Math.min(...有價);   // 標在右邊的是收盤價的最高、最低
  const 全部值 = 有價.concat(...[...均線們, ...(族群線 ? [族群線] : [])].map((m) => m.值們.filter((v) => v != null)));
  const 軸高 = Math.max(...全部值), 軸低 = Math.min(...全部值);
  const 範圍 = 軸高 - 軸低 || 1;
  const 價Y = (v) => 尺.價下 - ((v - 軸低) / 範圍) * (尺.價下 - 尺.價上);

  const 線 = 走勢路徑(收盤們, X, 價Y);
  const 均線路徑 = 均線們
    .map((m) => `<path class="chart-ma ${m.類}" d="${走勢路徑(m.值們, X, 價Y)}"/>`)
    .join("");
  const 族群路徑 = 族群線 ? `<path class="chart-sector" d="${走勢路徑(族群線.值們, X, 價Y)}"/>` : "";
  // 折線下方淡淡的面積：把線的頭尾往下拉到底部，圍成一塊
  const 第一 = 收盤們.findIndex((v) => v != null);
  const 最後 = 收盤們.length - 1 - [...收盤們].reverse().findIndex((v) => v != null);
  const 面積 = `${線} L${X(最後).toFixed(1)},${尺.價下} L${X(第一).toFixed(1)},${尺.價下} Z`;

  // 每一天比前一個有資料的日子漲跌幾 %（成交量長條的顏色、滑過時的文字都會用到）
  const 當天漲們 = 收盤們.map((收, i) => {
    const 前 = 收盤們.slice(0, i).reverse().find((v) => v != null);
    return 收 != null && 前 ? ((收 - 前) / 前) * 100 : null;
  });

  // 長條
  //   正負（法人、融資）：以中線為 0，增加往上（紅）、減少往下（綠）
  //   量（成交量）：底線為 0，往上長；那天漲是紅、跌是綠、平盤灰
  const 是量 = 下方.種類 === "量";
  const 最大量 = Math.max(1, ...下方值.map((v) => Math.abs(v ?? 0)));
  const 中線 = 是量 ? 尺.條下 : (尺.條上 + 尺.條下) / 2;
  const 條寬 = Math.max(1, 間隔 * 0.62);
  const 長條們 = 下方值.map((v, i) => {
    if (!v) return "";
    const 長 = (Math.abs(v) / 最大量) * (中線 - 尺.條上);
    const 類 = 是量
      ? (當天漲們[i] > 0 ? "bar-up" : 當天漲們[i] < 0 ? "bar-down" : "bar-flat")
      : (v > 0 ? "bar-up" : "bar-down");
    return `<rect class="${類}" x="${(X(i) - 條寬 / 2).toFixed(1)}" y="${(v > 0 ? 中線 - 長 : 中線).toFixed(1)}" width="${條寬.toFixed(1)}" height="${Math.max(0.5, 長).toFixed(1)}"/>`;
  }).join("");

  // 日期：第一天、中間、最後一天
  const 日期標 = [0, Math.floor((天數 - 1) / 2), 天數 - 1]
    .map((i, k) => `<text class="chart-date" x="${X(i).toFixed(1)}" y="${尺.高 - 4}" text-anchor="${["start", "middle", "end"][k]}">${日期們[i].slice(5).replace("-", "/")}</text>`)
    .join("");

  區.querySelector(".chart-box").innerHTML = `
    <svg class="chart" viewBox="0 0 ${尺.寬} ${尺.高}" role="img" aria-label="近 ${天數} 日收盤價與${下方名}">
      <defs>
        <linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color: var(--accent)" stop-opacity="0.22"/>
          <stop offset="1" style="stop-color: var(--accent)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <line class="chart-grid" x1="0" x2="${圖寬}" y1="${價Y(最高)}" y2="${價Y(最高)}"/>
      <line class="chart-grid" x1="0" x2="${圖寬}" y1="${價Y(最低)}" y2="${價Y(最低)}"/>
      <text class="chart-label" x="${圖寬 + 6}" y="${價Y(最高) + 4}">${逗(最高)}</text>
      <text class="chart-label" x="${圖寬 + 6}" y="${價Y(最低) + 4}">${逗(最低)}</text>
      <path class="chart-area" d="${面積}"/>
      ${族群路徑}
      ${均線路徑}
      <path class="chart-line" d="${線}"/>
      <line class="chart-zero" x1="0" x2="${圖寬}" y1="${中線}" y2="${中線}"/>
      <text class="chart-label" x="${圖寬 + 6}" y="${尺.條上 + 8}">${下方名}</text>
      ${長條們}
      ${日期標}
      <line class="chart-cross" y1="${尺.價上}" y2="${尺.條下}" visibility="hidden"/>
      <circle class="chart-dot" r="4" visibility="hidden"/>
      <rect class="chart-touch" x="0" y="0" width="${圖寬}" height="${尺.高}"/>
    </svg>`;

  // 區間摘要：這段期間漲跌多少、下面長條那一種的重點
  const 漲跌 = ((收盤們[最後] - 收盤們[第一]) / 收盤們[第一]) * 100;
  // 最新收盤價在 20 日線之上還是之下、差幾 %
  const 月線 = 均線們.find((m) => m.天 === 20)?.值們[最後];
  const 離月線 = 月線 ? ((收盤們[最後] - 月線) / 月線) * 100 : null;
  const 月線文字 = 離月線 == null ? ""
    : `・收盤在 20 日線<b class="${色(離月線)}">${離月線 >= 0 ? "之上" : "之下"} ${號(離月線)}%</b>`;
  // 跟族群比：同一段期間（從兩邊都有資料的第一天算起）個股和族群各漲跌多少
  let 族群文字 = "";
  if (族群線 && 族群線.指數們[最後] != null) {
    const 個股段 = ((收盤們[最後] - 收盤們[族群線.起]) / 收盤們[族群線.起]) * 100;
    const 族群段 = (族群線.指數們[最後] / 族群線.指數們[族群線.起] - 1) * 100;
    const 差 = 個股段 - 族群段;
    const 同期 = 族群線.起 === 第一 ? "同期" : `${日期們[族群線.起].slice(5).replace("-", "/")} 起`;
    族群文字 = `<br>${同期}${族群線.名稱}族群 <b class="${色(族群段)}">${號(族群段)}%</b>，`
      + `個股<b class="${色(差)}">${差 >= 0 ? "強於" : "弱於"}族群 ${Math.abs(差).toFixed(2)} 個百分點</b>`;
  }
  區.querySelector(".chart-summary").innerHTML = `
    ${最後 - 第一 + 1} 日漲跌 <b class="${色(漲跌)}">${號(漲跌)}%</b>${月線文字}
    ・${走勢下方摘要(下方名, 下方值, 融資餘額們)}${族群文字}
    ${走勢缺資料說明(下方名, 下方值, 日期們)}`;

  // ===== 4. 滑過（手機用手指拖）時，顯示那一天的數字 =====
  //   沒有滑過時，上面那行顯示最新一天
  const 資訊 = 區.querySelector(".chart-info");

  function 顯示(i) {
    const 收 = 收盤們[i];
    const 當天漲 = 當天漲們[i];
    資訊.innerHTML = `
      <span class="chart-day">${日期們[i]}</span>
      <span>收盤 <b>${收 != null ? 逗(收) : "—"}</b>${當天漲 != null ? ` <b class="${色(當天漲)}">${號(當天漲)}%</b>` : ""}</span>
      <span>${走勢下方當天(下方名, 下方值[i], 融資餘額們[i])}</span>
      ${均線們.map((m) => `<span class="chart-legend"><i class="${m.類}"></i>${m.名} <b>${m.值們[i] != null ? 逗(Math.round(m.值們[i] * 100) / 100) : "—"}</b></span>`).join("")}
      ${族群線 ? `<span class="chart-legend"><i class="sector"></i>${族群線.名稱} <b class="${色(族群當天(i))}">${族群當天(i) != null ? `${號(族群當天(i))}%` : "—"}</b></span>` : ""}`;
  }

  // 族群那一天的漲跌 %（比前一天的族群指數）
  function 族群當天(i) {
    const 今 = 族群線?.指數們[i], 前 = 族群線?.指數們[i - 1];
    return 今 != null && 前 != null ? (今 / 前 - 1) * 100 : null;
  }

  走勢滑過(區.querySelector("svg"), {
    寬: 尺.寬, 天數, 間隔, X, Y: 價Y, 值們: 收盤們,
    寫文字: (i) => 顯示(i ?? 最後),
  });
}

// ===== 5. 下面長條圖的文字：摘要、滑過時那一天、缺資料的說明 =====

function 走勢下方摘要(名, 值們, 融資餘額們) {
  const 有值 = 值們.filter((v) => v != null);
  if (!有值.length) return `${名}<b>還沒有資料</b>`;
  if (名 === "成交量") {
    // 最新一天的量是近 20 日平均的幾倍
    const 最近 = 有值.slice(-20);
    const 均量 = 最近.reduce((a, b) => a + b, 0) / 最近.length;
    const 倍 = 有值.at(-1) / 均量;
    return `近 ${最近.length} 日均量 <b>${逗(Math.round(均量))} 張</b>，最新一天是 <b class="${倍 >= 2 ? "accent" : ""}">${倍.toFixed(1)} 倍</b>`;
  }
  const 累計 = 有值.reduce((a, b) => a + b, 0);
  const 文字 = `${名}${名 === "融資" ? "增減" : ""}累計 <b class="${色(累計)}">${號逗(累計)} 張</b>（${有值.length} 天）`;
  if (名 !== "融資") return 文字;
  const 餘額 = 融資餘額們.filter((v) => v != null).at(-1);
  return `${文字}，目前餘額 <b>${逗(餘額)} 張</b>`;
}

function 走勢下方當天(名, 值, 融資餘額) {
  if (值 == null) return `${名} <b>—</b>`;
  if (名 === "成交量") return `成交量 <b>${逗(值)} 張</b>`;
  if (名 === "融資") return `融資 <b class="${色(值)}">${號逗(值)} 張</b> <small>餘額 ${逗(融資餘額)}</small>`;
  return `${名} <b class="${色(值)}">${號逗(值)} 張</b>`;
}

// 資料不滿 60 天（剛開始累積）或最新一天還沒公布時，在摘要下面補一句說明
function 走勢缺資料說明(名, 值們, 日期們) {
  const 第一個 = 值們.findIndex((v) => v != null);
  if (第一個 < 0) return "";
  const 說明 = [];
  if (第一個 > 1) 說明.push(`${名}紀錄從 ${日期們[第一個]} 開始累積，之後會自動補滿。`);
  if (值們.at(-1) == null) {
    說明.push(名 === "融資" ? "融資資料晚上才公布，最新一天大約 22:30 後更新。" : `最新一天的${名}資料還沒有。`);
  }
  return 說明.length ? `<br><small>${說明.join("")}</small>` : "";
}

// 切換下面的長條圖：記住選擇，重畫目前這張圖
document.addEventListener("click", (事件) => {
  const 按鈕 = 事件.target.closest("[data-chart-view]");
  if (!按鈕) return;
  走勢目前下方 = 按鈕.dataset.chartView;
  const 區 = 按鈕.closest("[data-chart-code]");
  區.querySelectorAll("[data-chart-view]").forEach((b) => b.classList.toggle("active", b === 按鈕));
  走勢畫圖(區.dataset.chartCode);
});
