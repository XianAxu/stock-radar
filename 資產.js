// 我的資產走勢（我的持股分頁 #hold-asset）：持股整體的報酬率跟加權指數比，或看市值變多還是變少
//   持股有變動時，記下「從哪天開始，各持有幾股」；每天的報酬用那天的持股 × 收盤價算，
//   所以不用每天打開網站也算得出來，改成本也不會讓線跳一下
// 存在 localStorage 的「資產紀錄」＝[{日期, 股: {代號: 股數}}]，由舊到新（不存成本，成本跟走勢無關）
// 持股.js 的 持股畫() 會呼叫 資產記()；切到「我的持股」分頁才下載走勢、畫圖
// 用到 多線.js、持股.js、大盤資料；排在 持股.js 後面；名字都用「資產」開頭

const 資產存檔名 = "資產紀錄";
const 資產最多筆 = 400;
const 資產範圍們 = { "1 個月": 21, "3 個月": 60, "1 年": 250 };
const 資產區 = document.getElementById("hold-asset");
let 資產看法 = null;        // "實際"：照記下來的持股；"假設"：假設以前就抱著現在的持股。null＝還沒選，自動決定
let 資產範圍 = "3 個月";
let 資產單位 = "報酬";      // "報酬"（跟大盤比）或 "市值"
let 資產第幾次 = 0;

function 資產讀取() {
  try {
    const 存的 = JSON.parse(讀設定(資產存檔名));
    return (Array.isArray(存的) ? 存的 : []).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x?.日期) && x.股 && typeof x.股 === "object"
      && Object.entries(x.股).every(([c, 股]) => 持股像代號(c) && 持股正數(股))).sort((a, b) => a.日期.localeCompare(b.日期));
  } catch { return []; }
}

const 資產現在 = () => Object.fromEntries(持股清單.map((x) => [x.代號, x.股數]).sort(([a], [b]) => a.localeCompare(b)));
const 資產一樣 = (甲, 乙) => {
  const 名們 = Object.keys(甲);
  return 名們.length === Object.keys(乙).length && 名們.every((c) => 甲[c] === 乙[c]);
};

// 持股跟最後一筆不一樣才記；同一個交易日改好幾次，只留最後的樣子
function 資產記() {
  const 紀錄 = 資產讀取(), 現在 = 資產現在(), 今天 = 量能資料.日期;
  const 最後 = 紀錄.at(-1);
  if (最後 ? 資產一樣(最後.股, 現在) : !持股清單.length) return 資產畫();
  const 新的 = [...紀錄.filter((x) => x.日期 < 今天), { 日期: 今天, 股: 現在 }].slice(-資產最多筆);
  try { localStorage.setItem(資產存檔名, JSON.stringify(新的)); } catch {}
  資產畫();
}

// 每天的市值、累計報酬 %。快照們：由舊到新的 {日期, 股}
//   第 i 天的報酬＝用「前一天收盤時」持有的股數，看這一天值多少 ÷ 前一天值多少；一天一天乘起來
//   （買進、賣出只是換成別的東西，不會被算成賺或賠）
function 資產算({ 日期們, 收們, 原收們 }, 快照們, 用原價) {
  const 補滿 = (值們) => { let 前 = null; return 值們.map((v) => (前 = v ?? 前)); };   // 沒交易的那天用前一天的價
  const 還 = Object.fromEntries(Object.entries(收們).map(([c, v]) => [c, 補滿(v)]));
  const 原 = Object.fromEntries(Object.entries(原收們).map(([c, v]) => [c, 補滿(v)]));
  const 那天的 = (日) => 快照們.findLast((x) => x.日期 <= 日)?.股 || {};
  let 倍 = 1;
  const 報酬們 = [], 市值們 = [];
  日期們.forEach((日, i) => {
    if (i > 0) {
      let 前值 = 0, 後值 = 0;
      Object.entries(那天的(日期們[i - 1])).forEach(([c, 股]) => {
        const a = 還[c]?.[i - 1], b = 還[c]?.[i];
        if (a != null && b != null) { 前值 += 股 * a; 後值 += 股 * b; }
      });
      if (前值 > 0) 倍 *= 後值 / 前值;
    }
    報酬們.push((倍 - 1) * 100);
    市值們.push(Object.entries(那天的(日)).reduce((s, [c, 股]) => s + 股 * ((用原價 ? 原 : 還)[c]?.[i] ?? 0), 0));
  });
  return { 報酬們, 市值們 };
}

async function 資產畫() {
  if (document.getElementById("hold-section").hidden) return;   // 沒在看這一頁就先不下載
  const 這次 = ++資產第幾次;
  const 紀錄 = 資產讀取();
  資產區.hidden = !持股清單.length && !紀錄.length;
  if (資產區.hidden) return;
  const 記了幾天 = 紀錄.length ? 大盤資料.日期們.filter((日) => 日 >= 紀錄[0].日期).length : 0;
  const 看法 = 資產看法 || (記了幾天 >= 6 ? "實際" : "假設");
  const 按鈕 = (種類, 名, 選到, 字 = 名) => `<button data-asset-${種類}="${名}" class="${選到 ? "active" : ""}" aria-pressed="${選到}">${字}</button>`;
  if (!資產區.querySelector("#asset-chart")) 資產區.innerHTML = `
    <div class="board-head"><h2>我的資產走勢</h2></div>
    <div class="asset-tools" id="asset-tools"></div>
    <div class="asset-sum" id="asset-sum"></div>
    <div class="chart-box" id="asset-chart"><p class="note">載入走勢資料中…</p></div>
    <p class="ov-hint" id="asset-note"></p>`;
  document.getElementById("asset-tools").innerHTML = `
    <div class="etf-sub">${按鈕("view", "實際", 看法 === "實際", "實際紀錄")}${按鈕("view", "假設", 看法 === "假設", "假設一直抱著現在的持股")}</div>
    <div class="etf-sub">${按鈕("unit", "報酬", 資產單位 === "報酬", "報酬率")}${按鈕("unit", "市值", 資產單位 === "市值")}</div>
    <div class="etf-sub">${Object.keys(資產範圍們).map((名) => 按鈕("range", 名, 名 === 資產範圍)).join("")}</div>`;

  const 快照們 = 看法 === "實際" ? 紀錄 : [{ 日期: "0000-00-00", 股: 資產現在() }];
  const 圖 = document.getElementById("asset-chart"), 註 = document.getElementById("asset-note"), 摘 = document.getElementById("asset-sum");
  const 空的 = (字) => { 圖.innerHTML = `<p class="note">${字}</p>`; 摘.innerHTML = ""; 註.textContent = ""; };
  const 代號們 = [...new Set(快照們.flatMap((x) => Object.keys(x.股)))];
  if (!代號們.length) return 空的("現在沒有持股。");
  let 資料;
  try { 資料 = await 多線抓收盤(代號們, 資產範圍們[資產範圍]); } catch { if (這次 === 資產第幾次) 空的("走勢資料載入失敗，重新整理再試一次。"); return; }
  if (這次 !== 資產第幾次) return;

  // 實際紀錄：從記錄的第一天開始
  const 起 = 看法 === "實際" ? 資料.日期們.findIndex((日) => 日 >= 紀錄[0].日期) : 0;
  if (起 < 0 || 資料.日期們.length - 起 < 2) return 空的(`從 ${短日期(紀錄[0].日期)} 開始記錄你的持股，下一個交易日更新後就會有線。想先看看，可以按「假設一直抱著現在的持股」。`);
  const 切 = (物) => Object.fromEntries(Object.entries(物).map(([c, v]) => [c, v.slice(起)]));
  const 日期們 = 資料.日期們.slice(起);
  const { 報酬們, 市值們 } = 資產算({ 日期們, 收們: 切(資料.收們), 原收們: 切(資料.原收們) }, 快照們, 看法 === "實際");
  // 加權指數：同一段日子、同樣從 0% 開始
  const 指 = new Map(大盤資料.日期們.map((日, i) => [日, 大盤資料.加權[i]]));
  const 指值 = 日期們.map((日) => 指.get(日) ?? null), 指起 = 指值.find((v) => v != null);
  const 大盤們 = 指值.map((v) => (v == null ? null : (v / 指起 - 1) * 100));
  const 我 = 報酬們.at(-1), 盤 = 大盤們.findLast((v) => v != null) ?? null;
  const 差 = 盤 == null ? null : 我 - 盤;

  摘.innerHTML = `
    <span>${看法 === "實際" ? "你的持股" : "現在的持股"} <b class="${色(我)}">${號(我)}%</b></span>
    ${盤 == null ? "" : `<span>加權指數 <b class="${色(盤)}">${號(盤)}%</b></span><span>${差 >= 0 ? "贏" : "輸"}大盤 <b>${Math.abs(差).toFixed(2)}</b> 個百分點</span>`}`;
  if (資產單位 === "報酬") {
    多線圖(圖, { 日期們, 零線: true, 寫: (v) => `${號(v, 1)}%`, 說明: "持股和加權指數的報酬率走勢",
      線們: [{ 名: "你的持股", 值們: 報酬們, 色: "var(--accent)" }, { 名: "加權指數", 值們: 大盤們, 色: "var(--muted)", 虛線: true }] });
  } else {
    多線圖(圖, { 日期們, 寫: (v) => (v >= 1e4 ? `${逗(Math.round(v / 1000) / 10)} 萬` : 逗(Math.round(v))), 說明: "持股市值走勢",
      線們: [{ 名: "市值", 值們: 市值們, 色: "var(--accent)" }] });
  }
  註.textContent = 看法 === "實際"
    ? `從 ${短日期(紀錄[0].日期)} 開始記錄。買賣照你在網站上改持股的那天算；只看股價，沒算配息和手續費（加權指數也不含配息）。${資產單位 === "市值" ? "市值會因為你買進、賣出而跳動，不等於賺賠。" : ""}`
    : "這不是你真正的績效：假設這段時間一直抱著現在這些股票、股數都沒變。現在還留著的常常是漲得比較好的，所以通常會偏好看。沒算配息和手續費。";
}

資產區.addEventListener("click", (事件) => {
  const 鈕 = 事件.target.closest("[data-asset-view], [data-asset-unit], [data-asset-range]");
  if (!鈕) return;
  if (鈕.dataset.assetView) 資產看法 = 鈕.dataset.assetView;
  if (鈕.dataset.assetUnit) 資產單位 = 鈕.dataset.assetUnit;
  if (鈕.dataset.assetRange) 資產範圍 = 鈕.dataset.assetRange;
  資產畫();
});
// 切到「我的持股」分頁（不管是點分頁還是從別的地方跳過來）才畫
new MutationObserver(資產畫).observe(document.getElementById("hold-section"), { attributeFilter: ["hidden"] });
資產記();
