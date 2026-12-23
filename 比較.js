// 個股比較：2～4 檔放在一起看，走勢從同一天、同一個起點（0%）開始比，下面是各項數字
// 打開的地方：個股／ETF 總覽走勢圖旁邊的「⇄ 比較」、選股篩選結果和自選股的「⇄ 比較前 4 檔」
// 比較哪幾檔存在 localStorage 的「比較清單」（代號陣列）
// 用到 多線.js；健檢.js 的 健檢算、健檢市值；排雷.js、補充.js、etf.js、stock.js 的小工具
// 排在 健檢.js 後面；名字都用「比較」開頭

const 比較最多 = 4;
const 比較存檔名 = "比較清單";
const 比較視窗 = document.getElementById("compare-dialog");
const 比較內容 = document.getElementById("compare-detail");
const 比較範圍們 = { "1 個月": 20, "3 個月": 60, "6 個月": 120, "1 年": 250 };
let 比較範圍 = "3 個月";
let 比較第幾次 = 0;   // 下載走勢時又換了股票或範圍：舊的那次回來就不要畫

let 比較清單 = (() => {
  try {
    const 存的 = JSON.parse(讀設定(比較存檔名));
    return Array.isArray(存的) ? [...new Set(存的)].filter((c) => typeof c === "string" && 證券名稱(c)).slice(0, 比較最多) : [];
  } catch { return []; }
})();

function 比較設(代號們) {
  比較清單 = [...new Set(代號們)].filter((c) => 證券名稱(c)).slice(0, 比較最多);
  try { localStorage.setItem(比較存檔名, JSON.stringify(比較清單)); } catch {}
}

// 從個股總覽按「⇄ 比較」：加進去再打開；已經 4 檔就把最早加的那檔換掉
function 比較加入並打開(代號) {
  if (!比較清單.includes(代號)) 比較設([...比較清單, 代號].slice(-比較最多));
  比較打開();
}

function 比較打開() {
  比較畫();
  if (!比較視窗.open) 比較視窗.showModal();
  比較視窗.scrollTop = 0;
  比較畫圖();   // 要在打開後畫，才量得到寬度
}

// ===== 1. 數字表：每一列一個項目，取(代號) 回傳 HTML，沒有資料回傳 null =====
const 比較色數 = (n, 位 = 1, 尾 = "%") => (n == null ? null : `<b class="${色(n)}">${號(n, 位)}${尾}</b>`);
const 比較數 = (n, 位 = 1, 尾 = "") => (n == null ? null : `${n.toLocaleString("zh-TW", { minimumFractionDigits: 位, maximumFractionDigits: 位 })}${尾}`);
const 比較天 = (n) => (n == null ? null : n === 0 ? "—" : `<b class="${色(n)}">連${n > 0 ? "買" : "賣"} ${Math.abs(n)} 天</b>`);
// 年增率超過 999%（去年基期很低）寫成 >+999%，免得撐破版面
const 比較年增 = (n) => (n == null ? null : Math.abs(n) > 999 ? `<b class="${色(n)}">${n > 0 ? ">+999" : "<−999"}%</b>` : 比較色數(n, 1));
const 比較市值字 = (億) => (億 == null ? null : 億 >= 10000 ? `${(億 / 10000).toFixed(2)} 兆` : `${逗(Math.round(億))} 億`);
const 比較估 = (c) => 估值資料.全部[c] || [];
const 比較營 = (c) => 營收資料.全部[c] || [];
const 比較財 = (c) => (typeof 財報資料 !== "undefined" && 財報資料.全部[c]) || [];
const 比較補 = (c) => 補充籌碼(c) || [];
const 比較連 = (c) => 連續資料.全部[c] || [];

const 比較列們 = () => [
  ["股價", [
    ["收盤", (c) => { const x = 證券行情(c); return x && 逗(x.收盤); }],
    ["今日", (c) => 比較色數(證券行情(c)?.漲幅, 2)],
    ["類別", (c) => (是ETF(c) ? "ETF" : 個股族群[c]?.名稱)],
    ["市值", (c) => 比較市值字(健檢市值[c])],
  ]],
  ["健檢", [
    ["資料分數", (c) => (是ETF(c) ? null : typeof 走勢資料 === "undefined" ? "…" : `<b>${健檢算(c).資料分}</b>`)],
    ["嚴重警訊", (c) => {
      if (是ETF(c)) return null;
      const 嚴重 = 排雷警訊們(c).filter((x) => x.等級 === "嚴重");
      return 嚴重.length ? `<span class="compare-warn">${嚴重.map((x) => x.名稱).join("、")}</span>` : "沒有";
    }],
  ]],
  ["價值", [
    ["本益比", (c) => 比較數(比較估(c)[0], 1, " 倍")],
    ["殖利率", (c) => 比較數(比較估(c)[1], 2, "%")],
    ["股價淨值比", (c) => 比較數(比較估(c)[2], 2, " 倍")],
  ]],
  ["營收、獲利", [
    ["月營收年增", (c) => 比較年增(比較營(c)[3])],
    ["今年累計年增", (c) => 比較年增(比較營(c)[4])],
    ["毛利率", (c) => 比較數(比較財(c)[1], 1, "%")],
    ["營益率", (c) => 比較數(比較財(c)[2], 1, "%")],
    ["ROE", (c) => 比較數(比較財(c)[8], 1, "%")],
    ["負債比", (c) => 比較數(比較財(c)[5], 1, "%")],
  ]],
  ["籌碼", [
    ["外資", (c) => 比較天(比較連(c)[0])],
    ["投信", (c) => 比較天(比較連(c)[1])],
    ["外資持股", (c) => 比較數(比較補(c)[3], 1, "%")],
    ["外資 5 日變化", (c) => 比較色數(比較補(c)[4], 2, " 點")],
    ["當沖比", (c) => 比較數(比較補(c)[5], 1, "%")],
  ]],
];

function 比較表() {
  const 頭 = 比較清單.map((c, i) => `
    <th><button class="compare-name" data-code="${c}" style="border-color:${多線顏色們[i]}">${跳脫(證券名稱(c))}<small>${c}</small></button></th>`).join("");
  const 身 = 比較列們().map(([組, 列們]) => {
    const 有的 = 列們.map(([名, 取]) => [名, 比較清單.map((c) => 取(c) ?? null)]).filter(([, 值們]) => 值們.some((v) => v != null));
    if (!有的.length) return "";
    return `<tr class="compare-group-row"><th colspan="${比較清單.length + 1}">${組}</th></tr>` + 有的.map(([名, 值們]) =>
      `<tr><th>${名}</th>${值們.map((v) => `<td>${v ?? "—"}</td>`).join("")}</tr>`).join("");
  }).join("");
  return `<table class="compare-table"><thead><tr><th></th>${頭}</tr></thead><tbody>${身}</tbody></table>`;
}

// ===== 2. 畫面 =====
function 比較畫() {
  // 快速加入：自選股、持股裡還沒加的，最多 8 檔
  const 可加 = 比較清單.length < 比較最多
    ? [...new Set([...持股清單.map((x) => x.代號), ...自選清單()])].filter((c) => 證券名稱(c) && !比較清單.includes(c)).slice(0, 8) : [];
  比較內容.innerHTML = `
    <div class="dialog-head">
      <div>
        <div class="dialog-title">個股比較</div>
        <div class="tile-sub">最多 ${比較最多} 檔，股票、ETF 都可以</div>
      </div>
      <button class="dialog-close" aria-label="關閉">✕</button>
    </div>
    <div class="compare-chips">
      ${比較清單.map((c, i) => `<span class="compare-chip" style="border-color:${多線顏色們[i]}">${跳脫(證券名稱(c))}<button data-compare-remove="${c}" aria-label="拿掉 ${跳脫(證券名稱(c))}">✕</button></span>`).join("")}
      ${比較清單.length ? `<button class="ghost-btn" data-compare-clear>清空</button>` : ""}
    </div>
    ${比較清單.length < 比較最多 ? `
      <label class="compare-add"><input class="search" id="compare-code" placeholder="加一檔：代號或名稱，例如 2330、台積電" autocomplete="off" aria-label="加一檔來比較"></label>
      ${可加.length ? `<div class="compare-quick"><span>快速加入</span>${可加.map((c) => `<button class="ghost-btn" data-compare-add="${c}">${跳脫(證券名稱(c))}</button>`).join("")}</div>` : ""}`
    : `<p class="ov-hint">已經 ${比較最多} 檔了，拿掉一檔才能再加。</p>`}
    ${比較清單.length ? `
      <div class="compare-range etf-sub">${Object.keys(比較範圍們).map((名) => `<button data-compare-range="${名}" class="${名 === 比較範圍 ? "active" : ""}">${名}</button>`).join("")}</div>
      <div id="compare-chart" class="chart-box"><p class="note">載入走勢資料中…</p></div>
      <p class="ov-hint" id="compare-note"></p>
      ${比較表()}
      <p class="ov-hint">營收、財報是各公司最新一期（ROE 換算成全年）；金融業和 ETF 有些項目沒有資料。資料分數 50＝多空差不多。只是把數字放在一起看，不代表買賣建議。</p>`
    : `<p class="note">先加一檔股票。加到 2 檔以上，就能看誰漲得多、數字差在哪裡。</p>`}`;
  const 框 = document.getElementById("compare-code");
  if (框) 代號搜尋(框, (代號) => 比較改([...比較清單, 代號]));
}

function 比較改(代號們) {
  比較設(代號們);
  比較畫();
  比較畫圖();
}

async function 比較畫圖() {
  if (!比較清單.length) return;
  const 這次 = ++比較第幾次;
  const 代號們 = [...比較清單];
  let 資料;
  try { 資料 = await 多線抓收盤(代號們, 比較範圍們[比較範圍]); } catch {
    if (這次 === 比較第幾次) document.getElementById("compare-chart").innerHTML = `<p class="note">走勢資料載入失敗，關掉再打開一次試試。</p>`;
    return;
  }
  if (這次 !== 比較第幾次) return;
  // 走勢資料來了：健檢分數（要 52 週高點、年線）才算得完整，表格重畫一次
  const 表 = 比較內容.querySelector(".compare-table");
  if (表) 表.outerHTML = 比較表();
  const 區 = document.getElementById("compare-chart"), 註 = document.getElementById("compare-note");
  const { 日期們, 收們 } = 資料;
  // 同一個起點：每一檔都有資料的第一天（有剛上市的，就從它上市那天開始）
  const 有 = 代號們.filter((c) => 收們[c].some((v) => v != null));
  const 起 = Math.max(...有.map((c) => 收們[c].findIndex((v) => v != null)));
  if (!有.length || 日期們.length - 起 < 2) { 區.innerHTML = `<p class="note">這幾檔沒有足夠的走勢資料。</p>`; 註.textContent = ""; return; }
  多線圖(區, {
    日期們: 日期們.slice(起),
    線們: 有.map((c) => ({
      名: 證券名稱(c), 色: 多線顏色們[代號們.indexOf(c)],
      值們: 收們[c].slice(起).map((v) => {
        // 起點那天剛好沒交易的，用它起點之前最近的收盤當基準
        const 基 = 收們[c].slice(0, 起 + 1).findLast((x) => x != null);
        return v == null || !基 ? null : (v / 基 - 1) * 100;
      }),
    })),
    寫: (v) => `${號(v, 1)}%`, 零線: true, 說明: `${有.map(證券名稱).join("、")} 的漲跌幅比較`,
  });
  const 沒有 = 代號們.filter((c) => !有.includes(c));
  註.textContent = `從 ${短日期(日期們[起])} 收盤開始算漲跌幅，沒算配息。`
    + (起 > 0 ? "（有股票沒有更早的資料，所以從這天比起）" : "")
    + (沒有.length ? `${沒有.map(證券名稱).join("、")} 沒有走勢資料。` : "");
}

// ===== 3. 按鈕 =====
比較視窗.addEventListener("click", (事件) => {
  const 點 = 事件.target;
  if (點 === 比較視窗 || 點.closest(".dialog-close")) { 比較視窗.close(); return; }
  const 拿 = 點.closest("[data-compare-remove]"), 加 = 點.closest("[data-compare-add]"), 範 = 點.closest("[data-compare-range]");
  if (拿) 比較改(比較清單.filter((c) => c !== 拿.dataset.compareRemove));
  else if (加) 比較改([...比較清單, 加.dataset.compareAdd]);
  else if (點.closest("[data-compare-clear]")) 比較改([]);
  else if (範) {
    比較範圍 = 範.dataset.compareRange;
    比較視窗.querySelectorAll("[data-compare-range]").forEach((b) => b.classList.toggle("active", b === 範));
    比較畫圖();
  }
});
// 任何地方的 data-compare="代號"（空白＝直接打開）
document.addEventListener("click", (事件) => {
  const 鈕 = 事件.target.closest("[data-compare]");
  if (鈕) 比較加入並打開(鈕.dataset.compare);
});
// 個股總覽「所屬族群」的「⇄ 跟同族群比較」：這一檔＋同族群市值最大的 3 檔（不含自己）
document.addEventListener("click", (事件) => {
  const 鈕 = 事件.target.closest("[data-compare-peers]");
  if (!鈕) return;
  const 代號 = 鈕.dataset.comparePeers;
  const 同族 = (個股族群[代號]?.成分股 || []).filter((s) => s.代號 !== 代號 && s.市值億 != null)
    .sort((a, b) => b.市值億 - a.市值億).slice(0, 比較最多 - 1).map((s) => s.代號);
  比較設([代號, ...同族]);
  比較打開();
});
document.getElementById("filter-compare").onclick = () => {
  比較設([...document.querySelectorAll("#filter-table tr[data-code]")].slice(0, 比較最多).map((列) => 列.dataset.code));
  比較打開();
};
document.getElementById("watch-compare").onclick = () => {
  const 前面 = [...document.querySelectorAll("#watch-list [data-code]")].map((卡) => 卡.dataset.code);
  if (前面.length) 比較設(前面);
  比較打開();
};
