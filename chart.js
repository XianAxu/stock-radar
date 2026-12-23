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

// ----- 6 個月、1 年：另外下載那一檔的長資料（長走勢.py 每週產生 chart-long/{代號}.json） -----
// 3 個月就是 data-chart.js 本身（60 個交易日）；比較長的要接上 chart-long 的舊資料
const 走勢範圍們 = { "3個月": 60, "6個月": 120, "1年": 250 };
let 走勢目前範圍 = "3個月";   // 記住使用者的選擇，換股票也一樣
const 走勢長快取 = {};          // {代號: Promise}：同一檔看過一次就不用再下載
let 走勢長日期 = null;          // chart-long/dates.json（所有股票共用的日期們）

function 走勢抓json(網址) {
  return fetch(網址).then((回應) => {
    if (!回應.ok) throw new Error(網址);
    return 回應.json();
  });
}

function 走勢載入長(代號) {
  走勢長日期 ??= 走勢抓json("chart-long/dates.json").catch((錯誤) => { 走勢長日期 = null; throw 錯誤; });
  走勢長快取[代號] ??= Promise.all([走勢長日期, 走勢抓json(`chart-long/${代號}.json`)])
    .catch((錯誤) => { delete 走勢長快取[代號]; throw 錯誤; });   // 失敗了下次可以再試
  return 走勢長快取[代號];
}

// 把長資料（收盤、張數、外資、投信）接在 data-chart.js 的 60 天前面（要畫幾天，畫圖時再切）
//   長資料每週才更新，最近幾天以 data-chart.js 為準：只拿比 data-chart.js 第一天還早的日子
//   舊的那段沒有融資，放 null（圖上那段就空白）；外資、投信是長資料的第 5、6 條
function 走勢接長(數列, 近日期們, [長日期們, [長收盤們, 長張數們, , , , 長外資們, 長投信們]]) {   // 中間三條（開高低）給 走勢K們 用
  const 前段 = 長日期們.map((日期, i) => i).filter((i) => 長日期們[i] < 近日期們[0]);
  const 空白 = 前段.map(() => null);
  const 接 = (前, 後) => [...前, ...(後 || 近日期們.map(() => null))];
  return {
    日期們: [...前段.map((i) => 長日期們[i]), ...近日期們],
    數列: [
      接(前段.map((i) => 長收盤們[i]), 數列[0]),
      接(前段.map((i) => 長外資們?.[i] ?? null), 數列[1]),
      接(前段.map((i) => 長投信們?.[i] ?? null), 數列[2]),
      接(前段.map((i) => 長張數們[i]), 數列[3]),
      接(空白, 數列[4]),
    ],
  };
}

// ----- K 線：開盤、最高、最低（K線.py 的 data-kline.js，按了「K 線」才下載；收盤已經在 data-chart.js） -----
//   6 個月、1 年比較舊的日子，用 chart-long/{代號}.json 的第 3～5 條（長走勢.py 每週六更新）
//   記住使用者選折線還是 K 線（存在 localStorage 的「走勢圖型」），下次打開網頁也一樣
let 走勢目前圖型 = (() => { try { return localStorage.getItem("走勢圖型") === "K線" ? "K線" : "折線"; } catch { return "折線"; } })();
let 走勢K載入中 = null;
function 走勢載入K() {
  走勢K載入中 ??= 走勢載入檔案("data-kline.js").catch((錯誤) => { 走勢K載入中 = null; throw 錯誤; });
  return 走勢K載入中;
}
// 照「日期們」排好那一檔的 {開們, 高們, 低們}；最近 60 天用 data-kline.js，更早的用長資料（有的話）
//   那天沒有開高低（沒交易、很舊的紀錄）就是 null，圖上只畫收盤一條短橫線
function 走勢K們(代號, 日期們, 長) {
  const 查 = new Map();
  if (長) {
    const [長日期們, 長數列] = 長;
    長日期們.forEach((日期, i) => { if (長數列[2]?.[i] != null) 查.set(日期, [長數列[2][i], 長數列[3][i], 長數列[4][i]]); });
  }
  const 近 = typeof K線資料 !== "undefined" && K線資料.全部[代號];
  if (近) K線資料.日期們.forEach((日期, i) => { if (近[0][i] != null) 查.set(日期, [近[0][i], 近[1][i], 近[2][i]]); });
  const 當天 = 日期們.map((日期) => 查.get(日期) || null);
  return { 開們: 當天.map((x) => x && x[0]), 高們: 當天.map((x) => x && x[1]), 低們: 當天.map((x) => x && x[2]) };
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
// ETF 沒有抓融資，不顯示「融資」按鈕；之前選了融資，換到 ETF 時先顯示成交量
const 走勢可選們 = (代號) => Object.keys(走勢下方們).filter((名) => !(名 === "融資" && 是ETF(代號)));
const 走勢顯示哪個 = (代號) => (走勢可選們(代號).includes(走勢目前下方) ? 走勢目前下方 : "成交量");
function 走勢相減(餘額們) {
  return 餘額們.map((v, i) => (v != null && 餘額們[i - 1] != null ? v - 餘額們[i - 1] : null));
}
// 均線：顏色刻意不用紅綠（紅綠代表漲跌）
//   5 日線黃、10 日線藍、20 日線（月線）紫、60 日線（季線）橘、240 日線（年線）桃紅
//   3 個月全部都看；拉長到 6 個月、1 年時 5、10 日線太密，只看月線、季線、年線
//   年線要往前 240 天才算得出來：長資料（長走勢.py）存 300 天，所以最近約 60 天有年線，再早的就空白
const 走勢均線們 = {
  5: { 天: 5, 名: "5日線", 類: "ma5" },
  10: { 天: 10, 名: "10日線", 類: "ma10" },
  20: { 天: 20, 名: "月線", 類: "ma20" },
  60: { 天: 60, 名: "季線", 類: "ma60" },
  240: { 天: 240, 名: "年線", 類: "ma240" },
};
const 走勢均線設定 = (範圍) => (範圍 === "3個月" ? [5, 10, 20, 60, 240] : [20, 60, 240]).map((天) => 走勢均線們[天]);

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
function 走勢滑過(svg, { 寬, 天數, 間隔, X, Y, 值們, 寫文字, 線們 }) {
  const 十字線 = svg.querySelector(".chart-cross");
  const 圓點 = svg.querySelector(".chart-dot");
  const 線名 = 線們 ? 走勢線名(svg, 線們, X, 寬) : null;   // 滑到線上時寫出是哪條線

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
  function 移(事件) {
    const i = 第幾天(事件);
    標出(i);
    if (線名) {
      const 框 = svg.getBoundingClientRect();
      線名(i, ((事件.clientY - 框.top) / 框.height) * svg.viewBox.baseVal.height, 事件.pointerType === "touch");
    }
  }
  function 離開() { 標出(null); 線名?.(null); }

  const 觸控區 = svg.querySelector(".chart-touch");
  觸控區.addEventListener("pointermove", 移);
  觸控區.addEventListener("pointerdown", 移);
  觸控區.addEventListener("pointerleave", 離開);
  觸控區.addEventListener("pointercancel", 離開);
  標出(null);   // 一開始：沒有滑過的樣子
}

// 滑到線上時，在旁邊寫出「是哪條線、數字多少」（現在只有 走勢放大.js 用），那條線加粗（顏色不好分辨也看得出來）
//   線們：[{名, 值們（跟圖上第幾天對齊）, Y（數值 → 座標）, 字（數值 → 文字，選填）}]
//   線的 <path> 要加 data-line="名"，才找得到要加粗哪一條
//   回傳 標(第幾天, 滑鼠的 y 座標, 是不是手指)；第幾天給 null 就藏起來
//   SVG 有的會縮放（個股小圖），所以字的大小、離線多近才算「滑到」，都用螢幕像素換算
function 走勢線名(svg, 線們, X, 圖寬) {
  const 組 = document.createElementNS("http://www.w3.org/2000/svg", "g");
  組.setAttribute("class", "chart-linetip");
  組.setAttribute("visibility", "hidden");
  組.innerHTML = `<circle/><rect rx="4"/><text/>`;
  svg.querySelector(".chart-touch").before(組);   // 放在接滑鼠的透明方塊下面，才不會擋住滑鼠
  const [點, 底, 字] = 組.children;
  let 亮 = null;
  const 預設字 = (v) => 逗(Math.round(v * 100) / 100);

  return function 標(i, y, 手指) {
    const 框 = svg.getBoundingClientRect();
    const 比 = svg.viewBox.baseVal.height / (框.height || 1);   // 1 螢幕像素＝幾個 SVG 單位
    const 門檻 = (手指 ? 22 : 12) * 比;
    let 最近 = null;
    if (i != null && y != null) {
      for (const 線 of 線們) {
        const v = 線.值們[i];
        if (v == null) continue;
        const 距 = Math.abs(線.Y(v) - y);
        if (距 <= 門檻 && (!最近 || 距 < 最近.距)) 最近 = { 線, v, 距 };
      }
    }
    if (亮) { 亮.forEach((e) => e.classList.remove("chart-hot")); 亮 = null; }
    if (!最近) { 組.setAttribute("visibility", "hidden"); return; }
    const { 線, v } = 最近;
    亮 = svg.querySelectorAll(`[data-line="${線.名}"]`);
    亮.forEach((e) => e.classList.add("chart-hot"));
    const x = X(i), 線y = 線.Y(v);
    const 文字 = 線.字 === null ? 線.名 : `${線.名} ${(線.字 || 預設字)(v)}`;
    字.textContent = 文字;
    字.setAttribute("font-size", 13 * 比);
    const 寬 = 字.getComputedTextLength() + 14 * 比, 高 = 22 * 比;
    // 標籤放在點的右上方；太靠右就放左邊、太靠上就放下面
    let 左 = x + 10 * 比;
    if (左 + 寬 > 圖寬) 左 = x - 10 * 比 - 寬;
    let 上 = 線y - 10 * 比 - 高;
    if (上 < 0) 上 = 線y + 10 * 比;
    底.setAttribute("x", 左); 底.setAttribute("y", 上); 底.setAttribute("width", 寬); 底.setAttribute("height", 高);
    字.setAttribute("x", 左 + 7 * 比); 字.setAttribute("y", 上 + 高 / 2 + 4.5 * 比);
    點.setAttribute("cx", x); 點.setAttribute("cy", 線y); 點.setAttribute("r", 4 * 比);
    點.setAttribute("stroke-width", 1.5 * 比);
    組.setAttribute("visibility", "visible");
  };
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

// 每一天「前一個有數字的日子」的值（第一天、或前面都沒資料是 null）
//   一次往前走完，不用每天都回頭找（1 年 250 天，回頭找要好幾萬次）
function 走勢前值們(值們) {
  let 前 = null;
  return 值們.map((v) => { const 這個前 = 前; if (v != null) 前 = v; return 這個前; });
}

// K 棒：每天一根。收盤比開盤高＝紅（漲）、低＝綠（跌）、一樣＝灰；細線（影線）從最高畫到最低
//   那天沒有開高低：只在收盤價畫一條短橫線。個股小圖（chart.js）和放大圖（走勢放大.js）共用
//   最矮：實體最少畫多高（開盤＝收盤時才看得到一條線）
function 走勢K棒們(收們, 開們, 高們, 低們, X, 價Y, 燭寬, 最矮 = 0.8) {
  const 半 = 燭寬 / 2;
  return 收們.map((收, i) => {
    if (收 == null) return "";
    const x = X(i), 開 = 開們[i];
    if (開 == null) return `<line class="k-flat" x1="${(x - 半).toFixed(1)}" x2="${(x + 半).toFixed(1)}" y1="${價Y(收).toFixed(1)}" y2="${價Y(收).toFixed(1)}"/>`;
    const 類 = 收 > 開 ? "k-up" : 收 < 開 ? "k-down" : "k-flat";
    const 上緣 = 價Y(Math.max(開, 收)), 下緣 = 價Y(Math.min(開, 收));
    return `<line class="${類}" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${價Y(高們[i]).toFixed(1)}" y2="${價Y(低們[i]).toFixed(1)}"/>`
      + `<rect class="${類}" x="${(x - 半).toFixed(1)}" y="${上緣.toFixed(1)}" width="${燭寬.toFixed(1)}" height="${Math.max(最矮, 下緣 - 上緣).toFixed(1)}"/>`;
  }).join("");
}

// 圖上面那行數字（滑過看那天）不要讓圖上下跳：文字長短不一，有時一行、有時兩行，下面的圖就會跟著跳
//   先找出文字最多的那一天，顯示出來量它多高，把這一行的最小高度固定成那麼高
//   內容(第幾天) 回傳那天的 HTML；量完後畫面停在最長那天，呼叫的人自己再顯示要的那天
function 走勢固定高度(資訊, 內容, 天數) {
  const 字數 = (i) => 內容(i).replace(/<[^>]*>/g, "").replace(/\s+/g, "").length;
  let 最長 = 0;
  for (let i = 1; i < 天數; i++) if (字數(i) > 字數(最長)) 最長 = i;
  資訊.style.minHeight = "";
  資訊.innerHTML = 內容(最長);
  資訊.style.minHeight = `${資訊.offsetHeight}px`;
}

// ===== 指數的折線圖：首頁大盤卡片（taiex.js）、美股大圖（美股.js）共用 =====

// 指數第 i 天的文字：收盤、比前一個有數字的日子漲跌幾點、幾 %（某天沒資料就再往前找）
//   回傳 {日期, 收, 差, 幅, 漲跌（▲ 123.45 點（+1.23%） 的 HTML）}
function 走勢指數當天(日期們, 值們, i) {
  let j = i - 1;
  while (j >= 0 && 值們[j] == null) j--;
  const 收 = 值們[i], 前 = j >= 0 ? 值們[j] : null;
  const 差 = 收 != null && 前 != null ? 收 - 前 : null;
  const 幅 = 差 != null ? (差 / 前) * 100 : null;
  const 漲跌 = 差 == null ? ""
    : `<b class="${色(差)}">${差 > 0 ? "▲" : 差 < 0 ? "▼" : ""} ${兩位小數(Math.abs(差))} 點（${號(幅)}%）</b>`;
  return { 日期: 短日期(日期們[i]), 收: 收 != null ? 兩位小數(收) : "—", 差, 幅, 漲跌 };
}

// 畫最近 天數 天的折線＋淡淡的面積、最高最低格線、日期，回傳 {html, 綁(svg, 資訊)}
//   html 放進畫面後呼叫 綁()：接上滑過看數字（走勢滑過），資訊＝圖上面那行字的元素
//   類：CSS 的前綴（taiex → .taiex-chart、.taiex-area、#taiex-fill）
//   刻度數：底下標幾個日期；中間格線：最高、最低之間再加 2 條淡淡的虛線
function 走勢指數圖({ 名稱, 全部日期們, 全部值們, 天數, 尺, 類, 刻度數 = 3, 中間格線 = false }) {
  const 位移 = 全部值們.length - 天數;
  const 日期們 = 全部日期們.slice(-天數), 值們 = 全部值們.slice(-天數);
  const 有值 = 值們.filter((v) => v != null);
  const 區間幅 = 有值.length > 1 ? (有值.at(-1) / 有值[0] - 1) * 100 : null;   // 最後一天比第一天

  // 折線：最高在上、最低在下
  const 圖寬 = 尺.寬 - 尺.右邊留白;
  const 間隔 = 圖寬 / 天數;
  const X = (i) => 間隔 * (i + 0.5);
  const 最高 = Math.max(...有值), 最低 = Math.min(...有值);
  const 範圍 = 最高 - 最低 || 1;
  const Y = (v) => 尺.下 - ((v - 最低) / 範圍) * (尺.下 - 尺.上);
  const 線 = 走勢路徑(值們, X, Y);
  const 首 = 值們.findIndex((v) => v != null);
  const 面積 = `${線} L${X(天數 - 1).toFixed(1)},${尺.下} L${X(首).toFixed(1)},${尺.下} Z`;

  // 日期：平均挑幾個（頭、尾、中間），第一個靠左、最後一個靠右、中間置中；超過 70 天會跨年，寫「年/月」
  const 個數 = Math.min(刻度數, 天數);
  const 位置們 = [...new Set(Array.from({ length: 個數 }, (_, k) => Math.round((k * (天數 - 1)) / Math.max(1, 個數 - 1))))];
  const 日期標 = 位置們.map((i, k) => {
    const 靠 = k === 0 ? "start" : k === 位置們.length - 1 ? "end" : "middle";
    return `<text class="chart-date" x="${X(i).toFixed(1)}" y="${尺.高 - 2}" text-anchor="${靠}">${天數 > 70 ? 日期們[i].slice(0, 7).replace("-", "/") : 月日(日期們[i])}</text>`;
  }).join("");

  // 格線：最高、最低（右邊寫數字）；要的話中間再 2 條（1/3、2/3 的位置）
  const 格線 = (v, 類別 = "") => `<line class="chart-grid${類別}" x1="0" x2="${圖寬}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/>
    <text class="chart-label" x="${圖寬 + 6}" y="${(Y(v) + 4).toFixed(1)}">${逗(Math.round(v))}</text>`;
  const 格線們 = [格線(最高), 格線(最低), ...(中間格線 ? [最低 + 範圍 / 3, 最低 + (範圍 * 2) / 3].map((v) => 格線(v, ` ${類}-grid-mid`)) : [])].join("");

  const html = `
    <svg class="chart ${類}-chart" viewBox="0 0 ${尺.寬} ${尺.高}" role="img" aria-label="${名稱}近 ${天數} 個交易日走勢">
      <defs>
        <linearGradient id="${類}-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style="stop-color: var(--accent)" stop-opacity="0.22"/>
          <stop offset="1" style="stop-color: var(--accent)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${格線們}
      <path class="${類}-area" d="${面積}"/>
      <path class="chart-line" d="${線}"/>
      ${日期標}
      <line class="chart-cross" y1="${尺.上}" y2="${尺.下}" visibility="hidden"/>
      <circle class="chart-dot" r="4" visibility="hidden"/>
      <rect class="chart-touch" x="0" y="0" width="${圖寬}" height="${尺.高}"/>
    </svg>`;

  // 滑過（手機用手指拖）時，上面那行顯示那一天；離開時顯示區間漲跌、最高、最低
  const 綁 = (svg, 資訊) => 走勢滑過(svg, {
    寬: 尺.寬, 天數, 間隔, X, Y, 值們,
    寫文字: (i) => {
      if (i == null) {
        資訊.innerHTML = 區間幅 == null ? "" :
          `<span>近 ${天數} 個交易日 <b class="${色(區間幅)}">${號(區間幅)}%</b></span><span>最高 <b>${兩位小數(最高)}</b></span><span>最低 <b>${兩位小數(最低)}</b></span>`;
        return;
      }
      const 當天 = 走勢指數當天(全部日期們, 全部值們, i + 位移);
      資訊.innerHTML = `<span class="chart-day">${當天.日期}</span><span><b>${當天.收}</b></span><span>${當天.漲跌}</span>`;
    },
  });
  return { html, 綁 };
}

let 走勢目前下方 = "成交量";   // 下面長條圖目前顯示哪一種：預設成交量（一年都有資料）；記住使用者的選擇，換股票也一樣

// 個股總覽裡先放一個空位，等資料載入後再畫進去
function 走勢區塊(代號) {
  return `
    <section class="ov-section chart-section" data-chart-code="${代號}">
      <div class="board-head">
        <h3>近期走勢</h3>
        <button class="chart-zoom-btn" data-chart-zoom="${代號}" title="放大看、技術指標、畫線">⤢ 放大</button>
        <button class="chart-zoom-btn" data-compare="${代號}" title="跟別檔放在一起比">⇄ 比較</button>
        <div class="mini-tabs chart-tabs chart-type">
          ${["折線", "K線"].map((名) =>
            `<button data-chart-type="${名}" class="${名 === 走勢目前圖型 ? "active" : ""}">${名.replace("K線", "K 線")}</button>`).join("")}
        </div>
        <div class="mini-tabs chart-tabs chart-range">
          ${Object.keys(走勢範圍們).map((名) =>
            `<button data-chart-range="${名}" class="${名 === 走勢目前範圍 ? "active" : ""}">${名.replace("個月", " 個月").replace("1年", "1 年")}</button>`).join("")}
        </div>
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

// 依目前的範圍準備資料再畫：3 個月直接畫；6 個月、1 年要先下載長資料（個股、ETF 都有）
function 走勢畫圖(代號) {
  const 區 = document.querySelector(`[data-chart-code="${代號}"]`);
  if (!區) return;   // 資料載入期間使用者已經關掉或換了別檔股票
  const 數列 = 走勢資料.全部[代號];
  if (!數列) {
    區.querySelector(".chart-box").innerHTML = `<p class="note">沒有這檔的走勢資料。</p>`;
    return;
  }
  const 範圍 = 走勢目前範圍, 圖型 = 走勢目前圖型;
  const 要K = 圖型 === "K線";
  // 下載期間使用者又換了範圍、圖型（或關掉視窗）：這張就不畫了，以最後按的為準
  const 過時 = () => 走勢目前範圍 !== 範圍 || 走勢目前圖型 !== 圖型 || !區.isConnected;
  if (要K && typeof K線資料 === "undefined") 區.querySelector(".chart-box").innerHTML = `<p class="note">載入 K 線資料中…</p>`;
  // 3 個月也接長資料：data-chart.js 只有 60 天，季線、年線要再往前 60、240 天才算得出來
  //   3 個月載入失敗沒關係（季線前面空白而已），照樣畫
  Promise.all([
    範圍 === "3個月" ? 走勢載入長(代號).catch(() => null) : 走勢載入長(代號),
    要K ? 走勢載入K().then(() => true, () => false) : false,   // K 線資料載入失敗：改畫折線
  ])
    .then(([長, 有K]) => {
      if (過時()) return;
      const 接好 = 長 ? 走勢接長(數列, 走勢資料.日期們, 長) : { 日期們: 走勢資料.日期們, 數列 };
      const K = 有K ? 走勢K們(代號, 接好.日期們, 長) : null;
      走勢畫出(區, 代號, 接好.日期們, 接好.數列, 範圍, K);
      if (要K && !有K) 區.querySelector(".chart-summary").insertAdjacentHTML("beforeend", "<br><small>K 線資料載入失敗，先顯示折線。</small>");
    })
    .catch(() => {
      if (過時()) return;
      區.querySelector(".chart-box").innerHTML = `<p class="note">長期走勢載入失敗，請稍後再試，或先看 3 個月。</p>`;
    });
}

// 真正畫圖：全部日期們、數列們（可能比要畫的長），均線用全部資料算，再切出最後 N 天畫
//   先算再切：60 日線在圖的最左邊也有值，不會一開頭就空一大段
function 走勢畫出(區, 代號, 全部日期們, 全部數列, 範圍, 全部K = null) {
  const 天數 = Math.min(走勢範圍們[範圍], 全部日期們.length);
  const 切 = (值們) => 值們.slice(-天數);
  const 數列 = 全部數列.map((值們) => 切(值們 || []));
  const 收盤們 = 數列[0];
  const 下方名 = 走勢顯示哪個(代號);
  const 下方 = 走勢下方們[下方名];
  const 下方值 = 下方.取值(數列);
  const 融資餘額們 = 數列[4] || [];
  const 日期們 = 切(全部日期們);
  // K 線：開高低也切出最後 N 天；一天都沒有開高低就當成折線畫
  const K = 全部K && 全部K.開們.slice(-天數).some((v) => v != null)
    ? { 開們: 切(全部K.開們), 高們: 切(全部K.高們), 低們: 切(全部K.低們) } : null;
  const 尺 = 走勢尺寸;
  const 圖寬 = 尺.寬 - 尺.右邊留白;
  const 間隔 = 圖寬 / 天數;
  const X = (i) => 間隔 * (i + 0.5);   // 第 i 天在圖上的橫座標（放在那一格的正中間）

  // 均線：每一天的「最近 N 天收盤價平均」（5 日線、20 日線）
  const 均線們 = 走勢均線設定(範圍).map((設定) => ({ ...設定, 值們: 切(走勢算均線(全部數列[0], 設定.天)) }));
  const 族群線 = 走勢族群線(代號, 收盤們, 日期們);

  // 價格：最高的在最上面、最低的在最下面
  // 上下範圍要把均線、族群線也算進去，不然可能超出圖外
  const 有價 = 收盤們.filter((v) => v != null);
  // 標在右邊的是最高、最低：折線用收盤價，K 線用盤中最高、最低價
  const 最高 = Math.max(...有價, ...(K ? K.高們.filter((v) => v != null) : []));
  const 最低 = Math.min(...有價, ...(K ? K.低們.filter((v) => v != null) : []));
  const 全部值 = [最高, 最低].concat(...[...均線們, ...(族群線 ? [族群線] : [])].map((m) => m.值們.filter((v) => v != null)));
  const 軸高 = Math.max(...全部值), 軸低 = Math.min(...全部值);
  const 價距 = 軸高 - 軸低 || 1;
  const 價Y = (v) => 尺.價下 - ((v - 軸低) / 價距) * (尺.價下 - 尺.價上);

  const 線 = 走勢路徑(收盤們, X, 價Y);
  const 均線路徑 = 均線們
    .map((m) => `<path class="chart-ma ${m.類}" data-line="${m.名}" d="${走勢路徑(m.值們, X, 價Y)}"/>`)
    .join("");
  // K 線模式不畫族群虛線（K 棒已經很密，再疊一條會看不清楚）；上面那行、摘要照樣寫族群漲跌
  const 族群路徑 = 族群線 ? `<path class="chart-sector" data-line="${族群線.名稱}族群走勢" d="${走勢路徑(族群線.值們, X, 價Y)}"/>` : "";
  // 折線下方淡淡的面積：把線的頭尾往下拉到底部，圍成一塊
  const 第一 = 收盤們.findIndex((v) => v != null);
  const 最後 = 收盤們.length - 1 - [...收盤們].reverse().findIndex((v) => v != null);
  const 面積 = `${線} L${X(最後).toFixed(1)},${尺.價下} L${X(第一).toFixed(1)},${尺.價下} Z`;

  // K 線：每天一根（走勢K棒們）
  const K線們 = K ? 走勢K棒們(收盤們, K.開們, K.高們, K.低們, X, 價Y, Math.max(1, 間隔 * 0.62)) : "";

  // 每一天比前一個有資料的日子漲跌幾 %（成交量長條的顏色、滑過時的文字都會用到）
  const 前收們 = 走勢前值們(收盤們);
  const 當天漲們 = 收盤們.map((收, i) => (收 != null && 前收們[i] ? ((收 - 前收們[i]) / 前收們[i]) * 100 : null));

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
  //   3 個月寫「月/日」；6 個月、1 年會跨年，改寫「年/月」才分得出是哪一年
  const 日期字 = (日期) => (範圍 === "3個月" ? 月日(日期) : 日期.slice(0, 7).replace("-", "/"));
  const 日期標 = [0, Math.floor((天數 - 1) / 2), 天數 - 1]
    .map((i, k) => `<text class="chart-date" x="${X(i).toFixed(1)}" y="${尺.高 - 4}" text-anchor="${["start", "middle", "end"][k]}">${日期字(日期們[i])}</text>`)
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
      ${K ? K線們 : `<path class="chart-area" d="${面積}"/>`}
      ${K ? "" : 族群路徑}
      ${均線路徑}
      ${K ? "" : `<path class="chart-line" data-line="收盤" d="${線}"/>`}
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
    const 同期 = 族群線.起 === 第一 ? "同期" : `${月日(日期們[族群線.起])} 起`;
    族群文字 = `<br>${同期}${族群線.名稱}族群 <b class="${色(族群段)}">${號(族群段)}%</b>，`
      + `個股<b class="${色(差)}">${差 >= 0 ? "強於" : "弱於"}族群 ${Math.abs(差).toFixed(2)} 個百分點</b>`;
  }
  區.querySelector(".chart-summary").innerHTML = `
    ${最後 - 第一 + 1} 日漲跌 <b class="${色(漲跌)}">${號(漲跌)}%</b>${月線文字}
    ・${走勢下方摘要(下方名, 下方值, 融資餘額們)}${族群文字}
    ${走勢缺資料說明(下方名, 下方值, 日期們, 範圍)}`;

  // ===== 4. 滑過（手機用手指拖）時，顯示那一天的數字 =====
  //   沒有滑過時，上面那行顯示最新一天
  const 資訊 = 區.querySelector(".chart-info");

  function 內容(i) {
    const 收 = 收盤們[i];
    const 當天漲 = 當天漲們[i];
    return `
      <span class="chart-day">${日期們[i]}</span>
      ${K && K.開們[i] != null ? `<span>開 <b>${逗(K.開們[i])}</b> 高 <b>${逗(K.高們[i])}</b> 低 <b>${逗(K.低們[i])}</b></span>` : ""}
      <span>收盤 <b>${收 != null ? 逗(收) : "—"}</b>${當天漲 != null ? ` <b class="${色(當天漲)}">${號(當天漲)}%</b>` : ""}</span>
      <span>${走勢下方當天(下方名, 下方值[i], 融資餘額們[i])}</span>
      ${均線們.map((m) => `<span class="chart-legend"><i class="${m.類}"></i>${m.名} <b>${m.值們[i] != null ? 逗(Math.round(m.值們[i] * 100) / 100) : "—"}</b></span>`).join("")}
      ${族群線 ? `<span class="chart-legend"><i class="sector"></i>${族群線.名稱} <b class="${色(族群當天(i))}">${族群當天(i) != null ? `${號(族群當天(i))}%` : "—"}</b></span>` : ""}`;
  }
  const 顯示 = (i) => { 資訊.innerHTML = 內容(i); };

  // 防止圖跳動：用文字最長那天固定這一行的高度（走勢固定高度）
  走勢固定高度(資訊, 內容, 收盤們.length);

  // 族群那一天的漲跌 %（比前一天的族群指數）
  function 族群當天(i) {
    const 今 = 族群線?.指數們[i], 前 = 族群線?.指數們[i - 1];
    return 今 != null && 前 != null ? (今 / 前 - 1) * 100 : null;
  }

  走勢滑過(區.querySelector("svg"), {
    寬: 尺.寬, 天數, 間隔, X, Y: 價Y, 值們: 收盤們,
    寫文字: (i) => 顯示(i ?? 最後),
    // 小圖不標線名（使用者只要放大圖有）；要的話傳 線們: [{名, 值們, Y}]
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
//   6 個月、1 年：融資只有最近 60 天（長資料沒有存融資），前面空白是正常的
function 走勢缺資料說明(名, 值們, 日期們, 範圍) {
  const 第一個 = 值們.findIndex((v) => v != null);
  if (第一個 < 0) return "";
  const 說明 = [];
  if (第一個 > 1) {
    說明.push(範圍 !== "3個月"
      ? `${名}只有 ${日期們[第一個]} 起的資料。`
      : `${名}紀錄從 ${日期們[第一個]} 開始累積，之後會自動補滿。`);
  }
  if (值們.at(-1) == null) {
    說明.push(名 === "融資" ? "融資資料晚上才公布，最新一天大約 21:30 後更新。" : `最新一天的${名}資料還沒有。`);
  }
  return 說明.length ? `<br><small>${說明.join("")}</small>` : "";
}

// 切換折線／K 線：記住選擇（存在 localStorage），重畫目前這張圖
document.addEventListener("click", (事件) => {
  const 按鈕 = 事件.target.closest("[data-chart-type]");
  if (!按鈕) return;
  走勢目前圖型 = 按鈕.dataset.chartType;
  try { localStorage.setItem("走勢圖型", 走勢目前圖型); } catch {}
  const 區 = 按鈕.closest("[data-chart-code]");
  區.querySelectorAll("[data-chart-type]").forEach((b) => b.classList.toggle("active", b === 按鈕));
  走勢畫圖(區.dataset.chartCode);
});

// 切換範圍（3 個月／6 個月／1 年）：記住選擇，重畫目前這張圖
document.addEventListener("click", (事件) => {
  const 按鈕 = 事件.target.closest("[data-chart-range]");
  if (!按鈕) return;
  走勢目前範圍 = 按鈕.dataset.chartRange;
  const 區 = 按鈕.closest("[data-chart-code]");
  區.querySelectorAll("[data-chart-range]").forEach((b) => b.classList.toggle("active", b === 按鈕));
  走勢畫圖(區.dataset.chartCode);
});

// 切換下面的長條圖：記住選擇，重畫目前這張圖
document.addEventListener("click", (事件) => {
  const 按鈕 = 事件.target.closest("[data-chart-view]");
  if (!按鈕) return;
  走勢目前下方 = 按鈕.dataset.chartView;
  const 區 = 按鈕.closest("[data-chart-code]");
  區.querySelectorAll("[data-chart-view]").forEach((b) => b.classList.toggle("active", b === 按鈕));
  走勢畫圖(區.dataset.chartCode);
});
