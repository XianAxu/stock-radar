// 個股總覽：把法人、量能、族群、大戶四份資料，用股票代號串在一起

// ===== 1. 建立索引：用代號就能找到每份資料 =====
const 個股名稱 = {};   // 代號 → 名稱
const 個股族群 = {};   // 代號 → 族群資料
族群資料.族群.forEach((g) => {
  g.成分股.forEach((s) => {
    個股名稱[s.代號] = s.名稱;
    個股族群[s.代號] = g;
  });
});
大戶資料.股票.forEach((s) => (個股名稱[s.代號] ??= s.名稱));
const 個股大戶 = Object.fromEntries(大戶資料.股票.map((s) => [s.代號, s]));
// 哪些是上櫃股（量能排行.py 存的清單）；Set 查「有沒有在裡面」很快
const 個股上櫃 = new Set(量能資料.上櫃 || []);
const 個股市場 = (代號) => (個股上櫃.has(代號) ? "上櫃" : "上市");
// 今天收在近 60 日新高、新低的股票（走勢圖.py 存在 data-ma.js；舊資料沒有這兩欄就當作空的）
const 個股新高 = new Set(均線資料.新高 || []);
const 個股新低 = new Set(均線資料.新低 || []);

// ETF（data-etf.js，ETF.py 每天更新）：不在個股的排行裡，但搜尋、自選股、除權息都會用到
// 下面三個小工具「個股或 ETF 都能查」，其他檔案要同時處理兩種時用這些（ETF 總覽在 etf.js）
const ETF全部 = typeof ETF資料 !== "undefined" ? ETF資料.全部 : {};   // 檔案沒載入就當作沒有 ETF
const 是ETF = (代號) => Object.hasOwn(ETF全部, 代號);
// 月營收「基期低」：去年同月營收很小、年增率暴衝（月營收.py 標的第 8 格；舊資料沒有就看年增 ≥ 300%）
const 營收基期低 = (營) => !!營 && (營[7] != null ? 營[7] === 1 : 營[3] != null && 營[3] >= 300);
const 證券名稱 = (代號) => 個股名稱[代號] || ETF全部[代號]?.[0];
// 收盤、漲跌、漲幅（%）、張數：個股看量能資料，ETF 看 ETF資料
function 證券行情(代號) {
  const 量 = 量能資料.全部[代號];
  if (量) return { 收盤: 量[0], 漲跌: 量[1], 漲幅: 量[2], 張數: 量[3] };
  const e = ETF全部[代號];
  return e ? { 收盤: e[3], 漲跌: e[4], 漲幅: e[5], 張數: e[6] } : null;
}

// 族群今日漲跌的名次（1 = 最強）
const 族群名次 = Object.fromEntries(
  [...族群資料.族群].sort((a, b) => b.今日漲幅 - a.今日漲幅).map((g, i) => [g.名稱, i + 1])
);

// 法人買超、賣超名次：[外資, 投信, 自營商, 合計] 的第幾個欄位
const 法人名稱 = ["外資", "投信", "自營商", "合計"];
function 算名次(欄) {
  const 全部 = Object.entries(雷達資料.全部);
  const 買 = 全部.filter(([, v]) => v[欄] > 0).sort((a, b) => b[1][欄] - a[1][欄]);
  const 賣 = 全部.filter(([, v]) => v[欄] < 0).sort((a, b) => a[1][欄] - b[1][欄]);
  const 名次 = {};
  買.forEach(([代號], i) => (名次[代號] = { 方向: "買超", 名: i + 1 }));
  賣.forEach(([代號], i) => (名次[代號] = { 方向: "賣超", 名: i + 1 }));
  return 名次;
}
const 法人名次 = [0, 1, 3].map((欄) => ({ 欄, 名次: 算名次(欄) }));

// ===== 2. 小工具：號、色、逗 等都在 工具.js =====

// ===== 2.5 除權息（data-dividend.js，除權息.py 每天更新）：自選股行事曆、標籤都用這裡的 =====
// 今天的台灣日期 "2026-12-06"（加 8 小時再讀 UTC，不受電腦時區影響）；網址加 ?now=2026-12-10T20:00 可以假裝是那天
const 除權息今天 = (() => {
  const 測試 = new URLSearchParams(location.search).get("now");
  const 時間 = 測試 ? new Date(測試 + "+08:00") : new Date();
  return new Date(時間.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
})();
// 兩個日期差幾天："2026-12-10" 比 "2026-12-06" 多 4 天
const 除權息差幾天 = (日期) => Math.round((new Date(日期) - new Date(除權息今天)) / 86400000);

// 一檔股票的除權息：[{日期, 類型, 現金, 股票, 現增, 認購價, 天數}]，天數＝離今天幾天（負數＝已經除過）
function 個股除權息(代號) {
  return (除權息資料.全部[代號] || []).map(([日期, 類型, 現金, 股票, 現增, 認購價]) =>
    ({ 日期, 類型, 現金, 股票, 現增, 認購價, 天數: 除權息差幾天(日期) }));
}

// 一筆除權息的白話說明，例如「現金 7 元（約 0.31%）」「每千股配 100 股」
function 除權息內容(筆, 代號) {
  const 部分 = [];
  if (筆.現金) {
    const 收盤 = 證券行情(代號)?.收盤;
    const 比 = 收盤 ? `（約 ${((筆.現金 / 收盤) * 100).toFixed(2)}%）` : "";
    部分.push(`現金 ${+筆.現金.toFixed(4)} 元${比}`);
  } else if (筆.類型.includes("息")) {
    部分.push("現金股利待公告");
  }
  if (筆.股票) 部分.push(`每千股配 ${+(筆.股票 * 1000).toFixed(2)} 股`);
  if (筆.現增) 部分.push(`現金增資：每千股可認購 ${+(筆.現增 * 1000).toFixed(2)} 股${筆.認購價 ? `，認購價 ${筆.認購價} 元` : ""}`);
  return 部分.join("・");
}

// 離除權息日還有幾天的文字
const 除權息倒數 = (天數) => (天數 === 0 ? "今天" : 天數 === 1 ? "明天" : 天數 > 0 ? `還有 ${天數} 天` : "已除");

// ===== 3. 自動產生「訊號標籤」：只陳述資料，不做買賣建議 =====
function 訊號們(代號) {
  const 標籤 = [];
  const 法人 = 雷達資料.全部[代號];
  const 量 = 量能資料.全部[代號];
  const 族群 = 個股族群[代號];
  const 大戶 = 個股大戶[代號];

  法人名次.forEach(({ 欄, 名次 }) => {
    const r = 名次[代號];
    if (r && r.名 <= 20) 標籤.push([`${法人名稱[欄]}${r.方向}第 ${r.名} 名`, r.方向 === "買超" ? "up" : "down"]);
  });
  // 連續買賣超 3 天以上才標示
  const 連 = 連續資料.全部[代號];
  if (連) {
    [["外資", 連[0]], ["投信", 連[1]]].forEach(([名, 天數]) => {
      if (Math.abs(天數) >= 3) 標籤.push([`${名}連${天數 > 0 ? "買" : "賣"} ${Math.abs(天數)} 天`, 天數 > 0 ? "up" : "down"]);
    });
  }
  if (法人 && Math.abs(法人[0]) >= 100 && Math.abs(法人[1]) >= 100) {
    if (法人[0] > 0 && 法人[1] > 0) 標籤.push(["外資投信同步買超", "up"]);
    else if (法人[0] < 0 && 法人[1] < 0) 標籤.push(["外資投信同步賣超", "down"]);
    else 標籤.push(["外資投信看法分歧", "neutral"]);
  }
  // 融資 5 日變化超過 10%、券資比超過 20%：用黃色標籤，因為這些只是籌碼變化，不代表漲跌方向
  const 融 = 融資資料.全部[代號];
  if (融) {
    const 五日比 = 融資幾日比(融);
    if (融[0] >= 1000 && Math.abs(五日比) >= 10) 標籤.push([`融資${融資資料.幾日}日${五日比 > 0 ? "增" : "減"} ${Math.abs(五日比).toFixed(0)}%`, "neutral"]);
    if (融[3] >= 500 && 融[6] >= 20) 標籤.push([`券資比 ${融[6].toFixed(0)}%`, "neutral"]);
  }
  // 今天剛站上（跌破）20 日線：均線資料的第 3 個數字是連續天數，1 代表今天才發生
  const 均 = 均線資料.全部[代號];
  if (均 && 均[2] === 1) 標籤.push(["今天站上 20 日線", "up"]);
  if (均 && 均[2] === -1) 標籤.push(["今天跌破 20 日線", "down"]);
  if (個股新高.has(代號)) 標籤.push([`創 ${均線資料.天數} 日新高`, "up"]);
  if (個股新低.has(代號)) 標籤.push([`創 ${均線資料.天數} 日新低`, "down"]);
  if (量 && 量[5] >= 2 && 量[3] >= 500) 標籤.push([`量增 ${量[5].toFixed(1)} 倍`, "accent"]);
  if (量 && 量[2] >= 9.5) 標籤.push(["漲停附近", "up"]);
  if (量 && 量[2] <= -9.5) 標籤.push(["跌停附近", "down"]);
  if (族群) {
    const 名 = 族群名次[族群.名稱];
    const 總 = 族群資料.族群.length;
    if (名 <= 3) 標籤.push([`${族群.名稱}族群今日前 3 強`, "up"]);
    if (名 > 總 - 3) 標籤.push([`${族群.名稱}族群今日後 3 弱`, "down"]);
  }
  if (大戶 && 大戶.千張變化 !== undefined) {
    if (大戶.千張變化 >= 0.5) 標籤.push([`大戶本週 ${號(大戶.千張變化)}`, "up"]);
    if (大戶.千張變化 <= -0.5) 標籤.push([`大戶本週 ${號(大戶.千張變化)}`, "down"]);
  }
  // 月營收：比前面 6 個月以上都高才標示（12 = 一年新高，資料只回看 13 個月）
  const 營 = 營收資料.全部[代號];
  if (營 && 營[5] >= 6) 標籤.push([營[5] >= 12 ? "營收創一年新高" : `營收創 ${營[5]} 個月新高`, "up"]);
  // 殖利率 6% 以上：黃色，因為高殖利率不代表漲跌（也可能是股價跌很多）
  const 估 = 估值資料.全部[代號];
  if (估 && 估[1] >= 6) 標籤.push([`殖利率 ${估[1].toFixed(1)}%`, "neutral"]);
  // 接下來 14 天內要除權息：黃色（不代表漲跌）
  個股除權息(代號).filter((筆) => 筆.天數 >= 0 && 筆.天數 <= 14).forEach((筆) => {
    const 金額 = 筆.現金 ? ` ${+筆.現金.toFixed(4)} 元` : "";
    標籤.push([`${短日期(筆.日期).slice(0, 5)} 除${筆.類型}${金額}`, "neutral"]);
  });
  return 標籤;
}

// ===== 4. 各區塊的 HTML =====
function 區塊量能(量) {
  if (!量) return "";
  const [, , , 張數, 均量, 倍數] = 量;
  return `
    <section class="ov-section">
      <h3>成交量能</h3>
      <div class="ov-cells">
        <div><span>成交量</span><b>${逗(張數)} 張</b></div>
        <div><span>5 日均量</span><b>${逗(均量)} 張</b></div>
        <div><span>量增倍數</span><b class="${倍數 >= 2 ? "accent" : ""}">${倍數.toFixed(2)} 倍</b></div>
      </div>
    </section>`;
}

// 52 週高低、年線：在 data-chart.js（走勢資料 的第 6 個：[52 週最高收盤, 52 週最低收盤, 年線]，已還原減資跳空），
// 要等 走勢載入() 才有，所以先畫一個空的區塊，載好再由 一年補畫() 填進去
// 「離 52 週高」跟策略（營收爆發、營收連續成長、高殖利率＋強勢）排名用的是同一種算法：今天收盤 ÷ 近一年最高收盤
function 區塊一年(代號) {
  return `
    <section class="ov-section" id="ov-year" data-year="${代號}">
      <h3>52 週高低</h3>
      <p class="detail">載入中…</p>
    </section>`;
}

function 一年補畫(代號) {
  走勢載入().then(() => {
    const 區 = document.querySelector(`#ov-year[data-year="${代號}"]`);
    if (!區) return;   // 已經換看別檔了
    const 一年 = 走勢資料.全部[代號]?.[5];
    const 收 = 量能資料.全部[代號]?.[0];
    if (!一年 || 一年[0] == null || !收) {
      區.innerHTML = `<h3>52 週高低</h3><p class="detail">上市不到一年，還沒有 52 週高低。</p>`;
      return;
    }
    const [高, 低, 年線] = 一年;
    const 距 = (v) => (v ? (收 / v - 1) * 100 : null);
    const 格 = (名, v) => `<div><span>${名}</span><b>${v == null ? "—" : 兩位小數(v)}</b>${v ? `<small>${號(距(v), 1)}%</small>` : ""}</div>`;
    const 位置 = 高 > 低 ? Math.min(100, Math.max(0, ((收 - 低) / (高 - 低)) * 100)) : 100;
    const 句 = 距(高) >= -0.5 ? "收在 52 週新高附近"
      : 距(高) >= -5 ? `離 52 週高點只差 ${Math.abs(距(高)).toFixed(1)}%`
      : `比 52 週高點低 ${Math.abs(距(高)).toFixed(1)}%`;
    區.innerHTML = `
      <h3>52 週高低</h3>
      <div class="ov-cells">${格("52 週高", 高)}${格("52 週低", 低)}${格("年線", 年線)}</div>
      <div class="year-range" aria-label="今天收盤在一年區間的 ${位置.toFixed(0)}% 位置">
        <span>低 ${兩位小數(低)}</span>
        <div class="year-bar"><i style="left:${位置.toFixed(1)}%"></i></div>
        <span>高 ${兩位小數(高)}</span>
      </div>
      <p class="detail">今天收盤 ${兩位小數(收)}，${句}，在一年區間的 ${位置.toFixed(0)}% 位置。小字是今天收盤比它高（＋）或低（－）幾 %。</p>
      <p class="ov-hint">用近一年（250 個交易日）的收盤價，減資、分割的跳空已還原。回測裡「離 52 週新高近」的股票表現比較好，網站的營收策略就是照這個排名。</p>`;
  }).catch(() => {});
}

// 營收（千元）換成好讀的文字：1 億以上用「億」，以下用「萬」
const 營收文字 = (千元) => (千元 >= 1e5 ? `${(千元 / 1e5).toFixed(2)} 億` : `${逗(Math.round(千元 / 10))} 萬`);

// 基本面：本益比、殖利率、淨值比（每天）＋最新月營收和近 13 個月長條圖（每月）
function 區塊基本面(代號) {
  const 估 = 估值資料.全部[代號];
  const 營 = 營收資料.全部[代號];
  if (!估 && !營) return "";
  const 增減 = (n) => (n == null ? "<b>—</b>" : `<b class="${色(n)}">${號(n)}%</b>`);

  const 估值格 = 估
    ? `<div class="ov-cells">
         <div><span>本益比</span><b>${估[0] ? 估[0].toFixed(2) + " 倍" : "虧損"}</b></div>
         <div><span>殖利率</span><b>${估[1].toFixed(2)}%</b></div>
         <div><span>股價淨值比</span><b>${估[2] ? 估[2].toFixed(2) + " 倍" : "—"}</b></div>
       </div>`
    : "";

  let 營收區 = "";
  if (營) {
    const [月份, 當月, 月增, 年增, 累計年增, 新高, 營收們] = 營;
    const [年, 月] = 月份.split("-").map(Number);
    // 每根長條是哪個月：最後一根是 月份，往前一根少一個月
    const 月們 = 營收們.map((_, i) => {
      const 總 = 年 * 12 + (月 - 1) - (營收們.length - 1 - i);
      return { 年: Math.floor(總 / 12), 月: (總 % 12) + 1 };
    });
    const 最大 = Math.max(1, ...營收們.filter((v) => v != null));
    const 長條們 = 營收們.map((v, i) => {
      const { 年: y, 月: m } = 月們[i];
      const 說明 = `${y}/${String(m).padStart(2, "0")}：${v == null ? "沒有資料" : 營收文字(v)}`;
      const 高 = v == null ? 0 : Math.max(2, (v / 最大) * 100);
      const 類 = i === 營收們.length - 1 ? "now" : i === 0 ? "last-year" : "";
      return `<div class="rev-bar ${類}" title="${說明}"><span style="height:${高}%"></span><small>${m}</small></div>`;
    }).join("");
    const 新高字 = 新高 >= 12 ? "創一年新高" : 新高 >= 3 ? `創 ${新高} 個月新高` : "";
    營收區 = `
      <div class="rev-head">
        <span>${年} 年 ${月} 月營收 <b>${營收文字(當月)}</b></span>
        ${新高字 ? `<span class="tag up">${新高字}</span>` : ""}
      </div>
      <div class="ov-cells">
        <div><span>月增</span>${增減(月增)}</div>
        <div><span>年增</span>${增減(年增)}${營收基期低(營) ? `<small class="tag neutral base-low" title="去年同月營收很小，年增率看起來特別大">基期低</small>` : ""}</div>
        <div><span>今年累計年增</span>${增減(累計年增)}</div>
      </div>
      <div class="rev-bars" role="img" aria-label="近 ${營收們.length} 個月營收">${長條們}</div>
      <p class="ov-hint">長條是近 ${營收們.length} 個月營收，最右邊是最新一個月（藍綠色），最左邊是去年同月（框線）。年增＝跟去年同月比。</p>`;
  }

  return `
    <section class="ov-section">
      <h3>基本面 <small>${估 ? 估值資料.日期 : ""}</small></h3>
      ${估值格}
      ${營收區}
    </section>`;
}

// 財務體質（data-finance.js，財報.py 每天更新）：最新一季的獲利能力、負債、董監質押
// 超過排雷門檻的格子用黃色（排雷.js 的 排雷門檻），讓人一眼看到哪裡要注意
function 區塊財報(代號) {
  const 財 = typeof 財報資料 !== "undefined" ? 財報資料.全部[代號] : null;
  if (!財) return "";
  const [季, 毛利, 營益, 純益, EPS, 負債, 流動, 淨值, ROE, 質押] = 財;
  const 百 = (n, 警) => (n == null ? "<b>—</b>" : `<b class="${警 ? "ov-warn" : 色(n) === "down" ? "down" : ""}">${n.toFixed(1)}%</b>`);
  const 門 = 排雷門檻;
  return `
    <section class="ov-section">
      <h3>財務體質 <small>${排雷季字(季)}（獲利是今年累計）${財報資料.質押月份 ? `・質押是 ${Number(財報資料.質押月份.slice(5))} 月` : ""}</small></h3>
      <div class="ov-cells">
        <div><span>毛利率</span>${百(毛利)}</div>
        <div><span>營業利益率</span>${百(營益)}</div>
        <div><span>稅後純益率</span>${百(純益)}</div>
        <div><span>每股盈餘（累計）</span><b class="${EPS < 0 ? "down" : ""}">${EPS == null ? "—" : EPS.toFixed(2) + " 元"}</b></div>
        <div><span>ROE（換算全年）</span>${百(ROE)}</div>
        <div><span>每股淨值</span><b class="${淨值 != null && 淨值 < 門.最低淨值 ? "ov-danger" : ""}">${淨值 == null ? "—" : 淨值.toFixed(2) + " 元"}</b></div>
        <div><span>負債比</span>${百(負債, 負債 > 門.負債比)}</div>
        <div><span>流動比</span>${百(流動, 流動 != null && 流動 < 門.流動比)}</div>
        <div><span>董監質押</span>${百(質押, 質押 >= 門.董監質押)}</div>
      </div>
      <p class="ov-hint">毛利率＝賣東西賺的差價；營業利益率＝扣掉營運開銷後本業賺多少；ROE＝用股東的錢一年能賺幾 %。負債比＝負債 ÷ 資產；流動比＝一年內能變現的資產 ÷ 一年內要還的負債。黃色＝超過排雷的注意門檻。</p>
    </section>`;
}

function 區塊法人(法人, 法人代號) {
  if (!法人) return `<section class="ov-section"><h3>三大法人</h3><p class="note">今天沒有法人買賣資料。</p></section>`;
  const 最大 = Math.max(1, ...法人.map(Math.abs));
  const 列 = 法人
    .map((值, i) => {
      const 長 = (Math.abs(值) / 最大) * 50;
      const 位 = 值 >= 0 ? `left:50%; width:${長}%` : `right:50%; width:${長}%`;
      return `
        <div class="ov-inst ${i === 3 ? "total" : ""}">
          <span>${法人名稱[i]}</span>
          <span class="track"><span class="fill ${色(值)}" style="${位}"></span></span>
          <b class="${色(值)}">${號逗(值)} 張</b>
        </div>`;
    })
    .join("");
  return `<section class="ov-section"><h3>三大法人買賣超</h3>${列}${連續說明(法人代號)}</section>`;
}

// 外資、投信連續買賣超的一行說明
function 連續說明(代號) {
  const 連 = 連續資料.全部[代號];
  if (!連) return "";
  const 一個 = (名, 天數, 累計) => {
    if (天數 === 0) return `${名}今日無買賣`;
    const 天 = Math.abs(天數) >= 連續資料.回看天數 ? `${Math.abs(天數)}+` : Math.abs(天數);
    const 方向 = 天數 > 0 ? "買" : "賣";
    return `${名}<b class="${天數 > 0 ? "up" : "down"}">連${方向} ${天} 天</b>（累計 ${號逗(累計)} 張）`;
  };
  return `<div class="ov-streak">${一個("外資", 連[0], 連[2])}・${一個("投信", 連[1], 連[3])}</div>`;
}

// 融資幾日增減佔原本餘額的百分比：增減 ÷（現在餘額 − 增減）
function 融資幾日比(融) {
  const 原本 = 融[0] - 融[2];
  return 原本 > 0 ? (融[2] / 原本) * 100 : 0;
}

function 區塊融資(融) {
  if (!融) return "";
  const [資餘, 資增, 資幾日, 券餘, 券增, 券幾日, 券資比, 使用率] = 融;
  const 增減 = (n) => `<b class="${色(n)}">${號逗(n)} 張</b>`;
  const 幾 = 融資資料.幾日;
  return `
    <section class="ov-section">
      <h3>融資融券 <small>${融資資料.日期}</small></h3>
      <div class="ov-cells">
        <div><span>融資餘額</span><b>${逗(資餘)} 張</b></div>
        <div><span>融資今日增減</span>${增減(資增)}</div>
        <div><span>融資 ${幾} 日增減</span>${增減(資幾日)}</div>
        <div><span>融券餘額</span><b>${逗(券餘)} 張</b></div>
        <div><span>融券今日增減</span>${增減(券增)}</div>
        <div><span>融券 ${幾} 日增減</span>${增減(券幾日)}</div>
      </div>
      <div class="ov-streak">券資比 <b>${券資比.toFixed(2)}%</b>・融資使用率 <b>${使用率.toFixed(2)}%</b></div>
      <p class="ov-hint">融資＝借錢買股（多半是散戶）；融券＝借股票來賣。券資比高時，空方回補可能推升股價。</p>
    </section>`;
}

function 區塊族群(族群, 代號) {
  if (!族群) return "";
  return `
    <section class="ov-section">
      <h3>所屬族群</h3>
      <button class="chart-zoom-btn ov-peers" data-compare-peers="${代號}" title="挑同族群市值最大的 3 檔放在一起比">⇄ 跟同族群比較</button>
      <button class="ov-sector" data-open-sector="${族群.名稱}">
        <span class="ov-sector-name">${族群.名稱}<small>今日第 ${族群名次[族群.名稱]} / ${族群資料.族群.length} 名</small></span>
        <span>今日 <b class="${色(族群.今日漲幅)}">${號(族群.今日漲幅)}%</b></span>
        <span>5日 <b class="${色(族群.五日漲幅)}">${號(族群.五日漲幅)}%</b></span>
        <span>資金 <b class="${色(族群.比重變化)}">${號(族群.比重變化)}</b></span>
        <span class="chevron">›</span>
      </button>
    </section>`;
}

function 區塊大戶(大戶) {
  if (!大戶) return "";
  const 變 = (值, 反) => (值 === undefined ? "" : `<em class="${值 === 0 ? "" : (反 ? 值 < 0 : 值 > 0) ? "up" : "down"}">${號(值)} 週變化</em>`);
  return `
    <section class="ov-section">
      <h3>大戶持股 <small>${大戶資料.日期}</small></h3>
      ${結構條(大戶, true)}
      <div class="holder-stats">
        <div class="big"><span>千張大戶</span><b>${大戶.千張.toFixed(2)}%</b>${變(大戶.千張變化)}</div>
        <div class="mid"><span>中實戶</span><b>${大戶.中實.toFixed(2)}%</b></div>
        <div class="small"><span>散戶</span><b>${大戶.散戶.toFixed(2)}%</b>${變(大戶.散戶變化, true)}</div>
        <div><span>股東人數</span><b>${逗(大戶.人數)}</b>${變(大戶.人數變化, true)}</div>
      </div>
      <details class="ov-levels">
        <summary>查看 15 級持股分布</summary>
        ${分布圖(大戶)}
      </details>
    </section>`;
}

// 資料還在背景下載（延後.js）：先放一格「載入中」，下載完 延後補總覽() 會換掉
const 區塊載入中 = (id, 標題, 代號) => `
    <section class="ov-section" id="${id}" data-for="${代號}"><h3>${標題}</h3><p class="note">載入中…</p></section>`;

// 近期重大訊息（data-news.js，重大訊息.py 每天更新）：最近 30 天公司在公開資訊觀測站公布的消息
// 先顯示最新 3 則，其他的點開才看；全文要到公開資訊觀測站看（這裡只有主旨）
function 區塊重大訊息(代號) {
  if (typeof 重大訊息資料 === "undefined") return 延後好了 ? "" : 區塊載入中("ov-news", "近期重大訊息", 代號);
  const 訊息們 = 重大訊息資料.訊息[代號] || [];
  const 一則 = ([日期, 時間, 主旨]) => `
    <li><span class="news-time">${短日期(日期)} ${時間}</span><span class="news-text">${跳脫(主旨)}</span></li>`;
  const 前面 = 訊息們.slice(0, 3).map(一則).join("");
  const 其他 = 訊息們.slice(3);
  // 公開資訊觀測站的「歷史重大訊息」頁面，用民國年查這家公司今年的全部訊息
  const 民國年 = Number(重大訊息資料.日期.slice(0, 4)) - 1911;
  const 網址 = `https://mopsov.twse.com.tw/mops/web/t05st01?step=1&firstin=1&co_id=${代號}&year=${民國年}&TYPEK=all`;
  return `
    <section class="ov-section">
      <h3>近期重大訊息 <small>最近 30 天・${訊息們.length} 則</small></h3>
      ${訊息們.length
        ? `<ul class="news-list">${前面}</ul>
           ${其他.length ? `<details class="ov-levels"><summary>再看 ${其他.length} 則</summary><ul class="news-list">${其他.map(一則).join("")}</ul></details>` : ""}`
        : `<p class="note">最近 30 天沒有重大訊息。</p>`}
      <a class="news-link" href="${網址}" target="_blank" rel="noopener">到公開資訊觀測站看全文 ↗</a>
    </section>`;
}

// ===== 5. 打開個股總覽 =====
// 個股、ETF 共用 #stock-dialog：已經開著就先關（重新 showModal 才會疊到最上面）
function 總覽先關掉() {
  const 視窗 = document.getElementById("stock-dialog");
  if (視窗.open) 視窗.close();
}

// 總覽很長：上面放一排「跳到」按鈕，往下捲也黏在頂端（畫面裡每一段開頭放一個 總覽段落）
const 總覽段落們 = ["健檢", "走勢", "消息", "籌碼", "基本面", "族群"];
const 總覽段落 = (名) => `<div class="ov-anchor" data-anchor="${名}"></div>`;
const 總覽跳到列 = `<nav class="ov-jump" aria-label="跳到">${總覽段落們.map((名) => `<button type="button" data-jump="${名}">${名}</button>`).join("")}</nav>`;

// 目前看到哪一段：最後一個已經捲到頂端的段落；捲到最底就是最後一段
function 總覽標目前() {
  const 視窗 = document.getElementById("stock-dialog");
  const 列 = 視窗.querySelector(".ov-jump");
  if (!列) return;   // ETF 總覽很短，沒有這排按鈕
  const 線 = 列.getBoundingClientRect().bottom + 24;
  const 段們 = [...視窗.querySelectorAll(".ov-anchor")];
  const 到底 = 視窗.scrollTop > 0 && 視窗.scrollTop + 視窗.clientHeight >= 視窗.scrollHeight - 2;
  const 目前 = 到底 ? 段們.at(-1) : 段們.filter((x) => x.getBoundingClientRect().top <= 線).at(-1) || 段們[0];
  列.querySelectorAll("button").forEach((鈕) => 鈕.classList.toggle("active", 鈕.dataset.jump === 目前.dataset.anchor));
}
document.getElementById("stock-dialog").addEventListener("scroll", 總覽標目前, { passive: true });

function 打開總覽(代號) {
  if (是ETF(代號)) return ETF打開總覽(代號);   // ETF 的總覽長得不一樣（etf.js）
  const 名稱 = 個股名稱[代號];
  if (!名稱) return;
  const 量 = 量能資料.全部[代號];
  const 族群 = 個股族群[代號];

  // 只關掉總覽自己（從一檔換看另一檔）；從族群、策略這些視窗點進來的，
  // 底下那個視窗留著，總覽疊在上面，按 ✕ 關掉總覽就回到原本的視窗
  總覽先關掉();

  const 標籤 = 訊號們(代號)
    .map(([文字, 類]) => `<span class="tag ${類}">${文字}</span>`)
    .join("");

  const 價格 = 量
    ? `<div class="ov-price">
         <b class="${色(量[2])}">${逗(量[0])}</b>
         <span class="${色(量[2])}">${號(量[1])}（${號(量[2])}%）</span>
       </div>`
    : "";

  const 摺 = (名, 內容) => 摺疊(名, 代號, 內容);   // 走勢圖以下先收成一列重點，點了才展開（摺疊.js）
  document.getElementById("stock-detail").innerHTML = `
    <div class="dialog-head">
      <div>
        <div class="dialog-title">${名稱} <span class="code">${代號}</span></div>
        <div class="tile-sub">${個股市場(代號)}・${族群 ? 族群.名稱 + "・" : ""}<span class="nowrap">資料日期 ${量能資料.日期}</span></div>
      </div>
      <div class="ov-head-right">
        ${價格}
        ${自選按鈕(代號)}
        <button class="dialog-close" aria-label="關閉">✕</button>
      </div>
    </div>
    ${標籤 ? `<div class="tags">${標籤}</div>` : ""}
    ${總覽跳到列}
    ${總覽段落("健檢")}
    ${排雷區塊(代號)}
    ${typeof 健檢總覽區塊 === "function" ? 健檢總覽區塊(代號) : ""}
    ${總覽段落("走勢")}
    ${走勢區塊(代號)}
    ${摺疊工具列}
    ${摺("52 週高低", 區塊一年(代號))}
    ${摺("支撐壓力", 支撐區塊(代號))}
    ${總覽段落("消息")}
    ${摺("AI 消息面", typeof 消息區塊 === "function" ? 消息區塊(代號) : "")}
    ${摺("近期重大訊息", 區塊重大訊息(代號))}
    ${摺("公司活動", typeof 補充區塊活動 === "function" ? 補充區塊活動(代號) : "")}
    ${總覽段落("籌碼")}
    ${摺("三大法人", 區塊法人(雷達資料.全部[代號], 代號))}
    ${摺("成交量能", 區塊量能(量))}
    ${摺("融資融券", 區塊融資(融資資料.全部[代號]))}
    ${摺("更多籌碼", typeof 補充區塊籌碼 === "function" ? 補充區塊籌碼(代號) : "")}
    ${摺("大戶持股", 區塊大戶(個股大戶[代號]))}
    ${總覽段落("基本面")}
    ${摺("營收和估值", 區塊基本面(代號))}
    ${摺("財務體質", 區塊財報(代號))}
    ${摺("財報季度趨勢", typeof 補充區塊趨勢 === "function" ? 補充區塊趨勢(代號) : "")}
    ${總覽段落("族群")}
    ${區塊族群(族群, 代號)}
    <p class="note">標籤由資料自動產生，只描述當天的數字，不代表買賣建議。</p>`;

  const 視窗 = document.getElementById("stock-dialog");
  視窗.showModal();
  視窗.scrollTop = 0;   // 從一檔換看另一檔時，從最上面開始看
  總覽標目前();
  摺疊標按鈕();
  走勢載入().then(摺疊補重點).catch(() => {});   // 52 週高低、支撐壓力的那一行重點
  走勢畫(代號);   // 走勢圖要等資料載入，所以視窗打開後再畫（chart.js）
  支撐畫(代號);   // 支撐壓力也用走勢資料（支撐.js）
  一年補畫(代號);   // 52 週高低也在走勢資料裡
  if (typeof 健檢總覽補畫 === "function") 健檢總覽補畫(代號);   // 資料健檢的 52 週高點、年線（健檢.js）
  視窗.querySelector(".dialog-close").onclick = () => 視窗.close();
  const 族群按鈕 = 視窗.querySelector("[data-open-sector]");
  if (族群按鈕) 族群按鈕.onclick = () => { 視窗.close(); 打開族群(族群按鈕.dataset.openSector); };
}

// 整個網站任何有 data-code 的地方（排行的每一列、成分股表格），點了都打開總覽
document.addEventListener("click", (事件) => {
  const 目標 = 事件.target.closest("[data-code]");
  if (目標) 打開總覽(目標.dataset.code);
});
document.getElementById("stock-dialog").addEventListener("click", (事件) => {
  if (事件.target.id === "stock-dialog") 事件.target.close();
  const 跳 = 事件.target.closest("[data-jump]");
  if (跳) {
    const 錨點 = 事件.currentTarget.querySelector(`[data-anchor="${跳.dataset.jump}"]`);
    摺疊打開段落(錨點);
    錨點.scrollIntoView({ block: "start" });
  }
});

// ===== 6. 標題列的全站搜尋 =====
const 搜尋框 = document.getElementById("global-search");
const 建議 = document.getElementById("suggest");
// 個股在前、ETF 在後；打 00 開頭的代號或「高股息」這種名稱就會找到 ETF
const 所有代號 = [...Object.keys(個股名稱), ...Object.keys(ETF全部)];

// 打代號開頭或名稱裡的字（中文也可以）找股票：全站搜尋、持股新增、已實現補記共用
//   全部列出來（打一個字最多約 380 檔），清單自己可以往下捲（style.css 的 .suggest）
function 搜尋代號們(字) {
  字 = 字.trim().toUpperCase();   // ETF 代號的英文字母是大寫（00631L），打小寫也找得到
  if (!字) return [];
  // 排序：打完整的（按 Enter 就是它）→ 名稱開頭就是這些字（打「鴻」先出鴻海）→ 名稱中間有這些字
  const 名次 = (c) => {
    const 名 = 證券名稱(c).toUpperCase();
    return c === 字 || 名 === 字 ? 0 : c.startsWith(字) || 名.startsWith(字) ? 1 : 2;
  };
  return 所有代號
    .filter((c) => c.startsWith(字) || 證券名稱(c).toUpperCase().includes(字))
    .sort((a, b) => 名次(a) - 名次(b));   // 名次一樣的照原本順序（個股在前、ETF 在後）
}
// 欄位裡的字換成代號：本來就是代號，或剛好是某一檔的完整名稱（例如「台積電」）；都不是回傳 ""
function 代號從字(字) {
  字 = 字.trim().toUpperCase();
  if (證券名稱(字)) return 字;
  return 所有代號.find((c) => 證券名稱(c).toUpperCase() === 字) || "";
}
// 建議清單的一列（屬性＝按鈕上放什麼：全站搜尋用 data-code 打開總覽，代號欄用 data-pick 填進去）
function 搜尋建議列(c, 屬性 = "data-code") {
  const 行情 = 證券行情(c);
  const 漲 = 行情 ? `<span class="${色(行情.漲幅)}">${號(行情.漲幅)}%</span>` : "";
  const 標 = 是ETF(c) ? `<span class="market-tag">ETF</span>` : 個股上櫃.has(c) ? `<span class="market-tag">櫃</span>` : "";
  return `<button type="button" ${屬性}="${c}"><span><b>${證券名稱(c)}</b> <span class="code">${c}</span>${標}</span>${漲}</button>`;
}

// 整份建議清單；超過 8 檔時最上面寫共有幾檔，才知道下面還有
function 搜尋清單(結果, 字, 屬性) {
  if (!結果.length) return `<div class="suggest-empty">找不到「${跳脫(字)}」</div>`;
  return (結果.length > 8 ? `<div class="suggest-count">共 ${結果.length} 檔，可以往下捲</div>` : "")
    + 結果.map((c) => 搜尋建議列(c, 屬性)).join("");
}

function 更新建議() {
  const 字 = 搜尋框.value.trim();
  if (!字) { 建議.hidden = true; return; }
  建議.innerHTML = 搜尋清單(搜尋代號們(字), 字);
  建議.hidden = false;
  建議.scrollTop = 0;   // 改了字，從第一筆開始看
}
搜尋框.addEventListener("input", 更新建議);
搜尋框.addEventListener("focus", 更新建議);
搜尋框.addEventListener("keydown", (事件) => {
  if (事件.key === "Enter") {
    // 擋掉 Enter 原本的作用：不然視窗打開後，這個 Enter 會順便「按下」視窗裡的第一顆按鈕（☆）
    事件.preventDefault();
    const 第一個 = 建議.querySelector("[data-code]");
    if (第一個) 第一個.click();
  }
  if (事件.key === "Escape") 建議.hidden = true;
});
建議.addEventListener("click", (事件) => {
  if (!事件.target.closest("[data-code]")) return;   // 點到「共幾檔」那行、捲軸：不要關
  建議.hidden = true; 搜尋框.value = ""; 搜尋框.blur();
});
document.addEventListener("click", (事件) => {
  if (!事件.target.closest(".global-search")) 建議.hidden = true;
});

// 表單裡的「代號」欄也能打中文搜尋：打字時下面跳出建議，點一下（或按 Enter 選第一個）就把代號填進去
//   輸入框要放在 <label> 裡（建議清單接在 label 最後、絕對定位在輸入框下面）
//   選了以後呼叫 選了(代號)：讓各自的表單更新提示、預覽
//   顯示名稱：輸入框下面寫出這是哪一檔（例如「✓ 台積電・收盤 2,195」），確認有沒有打錯；表單自己有提示的就不用
function 代號搜尋(輸入框, 選了 = () => {}, { 顯示名稱 = false } = {}) {
  const 外框 = 輸入框.closest("label");
  外框.classList.add("code-pick");
  const 清單 = document.createElement("div");
  清單.className = "suggest code-suggest";
  清單.hidden = true;
  const 名稱列 = document.createElement("small");
  名稱列.className = "code-name";
  if (顯示名稱) 外框.append(名稱列);
  外框.append(清單);
  const 寫名稱 = () => {
    const 字 = 輸入框.value.trim(), 代號 = 代號從字(字), 行情 = 代號 && 證券行情(代號);
    名稱列.textContent = 代號 ? `✓ ${證券名稱(代號)} ${代號}${行情 ? `・收盤 ${逗(行情.收盤)}` : ""}`
      : 字 && !搜尋代號們(字).length ? "找不到這個代號或名稱" : "";
    名稱列.classList.toggle("bad", !代號);
  };
  寫名稱();   // 修改紀錄時，代號一開始就填好了
  const 關 = () => { 清單.hidden = true; };
  const 選 = (代號) => { 輸入框.value = 代號; 關(); 寫名稱(); 選了(代號); };
  輸入框.addEventListener("input", () => {
    const 字 = 輸入框.value.trim();
    const 結果 = 搜尋代號們(字);
    寫名稱();
    // 已經是完整的代號、而且只找到它自己：不用再跳清單
    if (!字 || (結果.length === 1 && 結果[0] === 字.toUpperCase())) { 關(); return; }
    清單.innerHTML = 搜尋清單(結果, 字, "data-pick");
    清單.hidden = false;
    清單.scrollTop = 0;
  });
  輸入框.addEventListener("keydown", (事件) => {
    if (清單.hidden) return;
    if (事件.key === "Escape") { 事件.preventDefault(); 事件.stopPropagation(); 關(); }   // 只關清單，不要連視窗一起關
    if (事件.key === "Enter") {
      const 第一個 = 清單.querySelector("[data-pick]");
      if (第一個) { 事件.preventDefault(); 選(第一個.dataset.pick); }   // 先選股票，不要直接送出表單
    }
  });
  // 按下時擋掉「輸入框失去焦點」（不然清單會先關掉），放開才選；手機手指滑動清單時就不會誤選
  清單.addEventListener("mousedown", (事件) => 事件.preventDefault());
  清單.addEventListener("click", (事件) => {
    事件.preventDefault();   // 清單在 <label> 裡面，不要讓點擊又跑去點輸入框
    const 列 = 事件.target.closest("[data-pick]");
    if (列) 選(列.dataset.pick);
  });
  輸入框.addEventListener("blur", () => setTimeout(關, 150));
}
