// 已實現損益：記下每一次賣出，算累計賺賠（我的持股分頁，持股清單下面 #hold-realized）
//   兩種記法：
//     1. 持股卡片上的「賣」：成本直接用持股的成本，記完自動從持股扣掉賣出的股數（賣光就拿掉）
//     2. 「＋ 補記一筆」：以前賣掉、沒在持股裡的，自己填代號、成本
//   存在 localStorage 的「已實現損益」＝[{代號, 日期 "2026-12-22", 股數, 賣價, 成本（每股）, 費用（手續費＋證交稅）}]
//   損益不存：每次用 實拿（股數×賣價－費用）－買進（股數×成本）算，規則改了舊紀錄也跟著對
// 用到 持股.js 的 持股清單、持股儲存、持股畫、持股計算、持股元、持股號元、持股價、持股像代號
// 這個檔案最上層的名字都用「已實現」開頭，避免跟其他檔案撞名

// ===== 1. 讀取、儲存 =====
const 已實現存檔名 = "已實現損益";
const 已實現合理 = (r) => 持股像代號(r?.代號) && /^\d{4}-\d{2}-\d{2}$/.test(r.日期)
  && r.股數 > 0 && r.賣價 > 0 && r.成本 > 0 && Number.isFinite(r.費用) && r.費用 >= 0;

function 已實現讀取() {
  try {
    const 存的 = JSON.parse(localStorage.getItem(已實現存檔名));
    if (Array.isArray(存的)) return 存的.filter(已實現合理);
  } catch {}
  return [];
}
let 已實現紀錄們 = 已實現讀取();
const 已實現儲存 = () => { try { localStorage.setItem(已實現存檔名, JSON.stringify(已實現紀錄們)); } catch {} };

// 一筆的損益：賣掉實拿（扣手續費、證交稅）－ 當初買進花的錢（成本均價已含買進手續費）
function 已實現算(r) {
  const 實拿 = r.股數 * r.賣價 - r.費用;
  const 買進 = r.股數 * r.成本;
  return { ...r, 實拿, 買進, 損益: 實拿 - 買進, 報酬率: ((實拿 - 買進) / 買進) * 100 };
}

// 今天（台灣時間 "2026-12-22"）：不用 量能資料.日期，不然白天賣的（資料傍晚才更新）選不到今天
const 已實現今天 = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
const 已實現日期字 = (日期) => 日期.replaceAll("-", "/");

// ===== 2. 畫面：累計、今年、清單 =====
const 已實現區 = document.getElementById("hold-realized");
let 已實現展開 = false;   // 紀錄超過 10 筆時，是不是全部顯示

function 已實現畫() {
  // 第幾＝在 已實現紀錄們 裡原本是第幾筆（排序後順序會變，刪除時要找回原本那筆）
  const 算好的 = 已實現紀錄們.map((r, 第幾) => ({ ...已實現算(r), 第幾 }))
    .sort((a, b) => (a.日期 === b.日期 ? 0 : a.日期 < b.日期 ? 1 : -1));   // 新的在上面
  const 補記鈕 = `<button class="ghost-btn realized-add" type="button" data-realized-add>＋ 補記一筆</button>`;
  if (!算好的.length) {
    已實現區.innerHTML = `
      <div class="board-head"><h2>已實現損益</h2>${補記鈕}</div>
      <p class="realized-empty">還沒有賣出紀錄。賣掉股票時，按持股卡片右上角的「賣」記一筆，會自動從持股扣掉股數；以前賣掉的可以按「＋ 補記一筆」。</p>`;
    return;
  }
  const 加總 = (清單) => 清單.reduce((s, x) => s + x.損益, 0);
  const 累計 = 加總(算好的);
  const 今年 = 已實現今天().slice(0, 4);
  const 今年的 = 算好的.filter((x) => x.日期.startsWith(今年));
  const 賺 = 算好的.filter((x) => x.損益 > 0).length, 賠 = 算好的.filter((x) => x.損益 < 0).length;
  // 目前持股的預估損益（持股.js 同一套算法，已扣賣出費用）
  const 持股損益 = 持股清單.map(持股計算).filter((x) => x.現價 != null).reduce((s, x) => s + x.損益, 0);
  const 總共 = 累計 + 持股損益;
  const 卡 = (標題, 主, 副, 數值) => `
    <div class="market-card ${數值 > 0 ? "market-up" : 數值 < 0 ? "market-down" : ""}">
      <div class="label">${標題}</div>
      <div class="market-main">${主}</div>
      <div class="market-sub">${副}</div>
    </div>`;
  const 列 = (x) => `
    <li class="realized-row">
      <div class="realized-main">
        <div><span class="name clickable" data-code="${x.代號}">${證券名稱(x.代號) || x.代號}</span><span class="code">${x.代號}</span></div>
        <div class="detail">${已實現日期字(x.日期)}・賣 ${股數字(x.股數)} @ ${持股價(x.賣價)}・成本 ${持股價(x.成本)}・費用 ${持股元(x.費用)}</div>
      </div>
      <div class="hold-pl"><b class="${色(x.損益)}">${持股號元(x.損益)}</b><span class="${色(x.報酬率)}">${號(x.報酬率)}%</span></div>
      <button class="watch-remove" type="button" data-realized-remove="${x.第幾}" aria-label="刪除這筆" title="刪除這筆">✕</button>
    </li>`;
  已實現區.innerHTML = `
    <div class="board-head"><h2>已實現損益</h2>${補記鈕}</div>
    <div class="market-cards">
      ${卡("累計已實現", `<b class="${色(累計)}">${持股號元(累計)}</b>`, `<span class="market-item">${算好的.length} 筆</span><span class="market-item">賺 ${賺}・賠 ${賠}</span>`, 累計)}
      ${卡(`${今年} 年`, `<b class="${色(加總(今年的))}">${持股號元(加總(今年的))}</b>`, `<span class="market-item">${今年的.length} 筆</span>`, 加總(今年的))}
      ${卡("加上目前持股", `<b class="${色(總共)}">${持股號元(總共)}</b>`, `<span class="market-item">已實現＋持股預估 ${持股號元(持股損益)}</span>`, 總共)}
    </div>
    <ol class="realized-list${已實現展開 ? "" : " folded"}">${算好的.map(列).join("")}</ol>
    ${算好的.length > 10 ? `<button class="fold-btn" type="button" data-realized-fold>${已實現展開 ? "收起 ▴" : `展開全部 ${算好的.length} 筆 ▾`}</button>` : ""}
    <p class="ov-hint">每筆損益＝賣出金額－手續費、證交稅－買進成本（股數 × 成本均價；券商的成本均價已含買進手續費）。費用預設照 6 折手續費估算，記的時候可以改成對帳單上的數字。只是自己的紀錄，不是報稅依據；資料只存在這個瀏覽器。</p>`;
}

// ===== 3. 記一筆賣出的視窗 =====
//   代號＝有：從持股卡片按「賣」（代號、成本固定，股數最多到持有的）；null：補記（全部自己填）
const 已實現視窗 = document.getElementById("realized-dialog");
let 已實現賣哪檔 = null;
let 已實現費用手改 = false;   // 使用者自己改過費用，就不再自動估算

function 已實現打開(代號 = null) {
  const 持有 = 代號 && 持股清單.find((x) => x.代號 === 代號);
  已實現賣哪檔 = 持有 ? 代號 : null;
  已實現費用手改 = false;
  const 行情 = 持有 && 證券行情(代號);
  const 今天 = 已實現今天();
  document.getElementById("realized-detail").innerHTML = `
    <div class="dialog-head">
      <div>
        <div class="dialog-title">${持有 ? `賣出 ${證券名稱(代號) || 代號} <span class="code">${代號}</span>` : "補記一筆賣出"}</div>
        <div class="tile-sub">${持有 ? `持有 ${股數字(持有.股數)}・成本 ${持股價(持有.成本)}` : "以前賣掉的股票，填當時的成本均價和賣出價"}</div>
      </div>
      <button class="dialog-close" type="button" aria-label="關閉">✕</button>
    </div>
    <form class="hold-form realized-form" id="realized-form" autocomplete="off">
      ${持有 ? "" : `<label><span>代號</span><input name="代號" maxlength="7" placeholder="例如 2330" required></label>`}
      <label><span>賣出日期</span><input name="日期" type="date" max="${今天}" value="${今天}" required></label>
      <label><span>賣出股數${持有 ? `（最多 ${逗(持有.股數)}）` : ""}</span><input name="股數" type="number" inputmode="numeric" min="1" ${持有 ? `max="${持有.股數}" value="${持有.股數}"` : `placeholder="1 張 = 1000"`} step="1" required></label>
      <label><span>每股賣出價</span><input name="賣價" type="number" inputmode="decimal" min="0" step="any" value="${行情 ? 行情.收盤 : ""}" required></label>
      ${持有 ? "" : `<label><span>每股成本（成本均價）</span><input name="成本" type="number" inputmode="decimal" min="0" step="any" required></label>`}
      <label><span>手續費＋證交稅（元）</span><input name="費用" type="number" inputmode="numeric" min="0" step="any"></label>
      <p class="realized-preview"></p>
      <p class="hold-hint bad realized-msg"></p>
      <div class="hold-buttons">
        <button class="hold-submit" type="submit">記錄賣出</button>
        <button class="ghost-btn" type="button" data-realized-cancel>取消</button>
      </div>
      ${持有 ? `<p class="ov-hint">記錄後會從持股扣掉這些股數，全部賣掉就從持股拿掉。賣出價預設是今天收盤價，請改成實際成交價。</p>` : ""}
    </form>`;
  已實現更新預覽();
  已實現視窗.showModal();
  const 第一格 = 已實現視窗.querySelector(持有 ? 'input[name="賣價"]' : 'input[name="代號"]');
  第一格?.focus();
}

// 讀表單：持股賣出的代號、成本用持股的；補記的看表單
function 已實現讀表單() {
  const 表單 = document.getElementById("realized-form");
  const 值 = (名) => 表單.elements[名]?.value.trim() ?? "";
  const 持有 = 已實現賣哪檔 && 持股清單.find((x) => x.代號 === 已實現賣哪檔);
  return {
    代號: 持有 ? 持有.代號 : 值("代號").toUpperCase(),
    日期: 值("日期"),
    股數: Math.round(Number(值("股數"))),
    賣價: Number(值("賣價")),
    成本: 持有 ? 持有.成本 : Number(值("成本")),
    費用: 值("費用") === "" ? null : Number(值("費用")),
    持有,
  };
}

// 費用自動估算（6 折手續費＋證交稅，工具.js 的 交易賣出費用），再算這筆大概賺賠多少
function 已實現更新預覽() {
  const 表單 = document.getElementById("realized-form");
  if (!表單) return;
  const r = 已實現讀表單();
  const 能算 = 證券名稱(r.代號) && r.股數 > 0 && r.賣價 > 0;
  if (!已實現費用手改) 表單.elements.費用.value = 能算 ? 交易賣出費用(r.代號, r.股數, r.賣價) : "";
  const 費用 = Number(表單.elements.費用.value);
  const 預覽 = 表單.querySelector(".realized-preview");
  if (!能算 || !(r.成本 > 0)) { 預覽.innerHTML = ""; return; }
  const x = 已實現算({ ...r, 費用: Number.isFinite(費用) ? 費用 : 0 });
  預覽.innerHTML = `實拿 <b>${持股元(x.實拿)}</b> 元・成本 ${持股元(x.買進)} 元・這筆 <b class="${色(x.損益)}">${持股號元(x.損益)} 元（${號(x.報酬率)}%）</b>`;
}

function 已實現檢查(r) {
  if (!證券名稱(r.代號)) return "找不到這個代號（上市、上櫃的個股和 ETF 才有）";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.日期) || r.日期 > 已實現今天()) return "賣出日期不能是以後的日子";
  if (!(r.股數 > 0)) return "賣出股數要大於 0";
  if (r.持有 && r.股數 > r.持有.股數) return `最多只能賣持有的 ${逗(r.持有.股數)} 股`;
  if (!(r.賣價 > 0)) return "賣出價要大於 0";
  if (!(r.成本 > 0)) return "成本要大於 0";
  if (!(r.費用 >= 0)) return "費用不能是負的（不知道就留空，會自動估算）";
  return "";
}

已實現視窗.addEventListener("input", (事件) => {
  if (事件.target.name === "費用") 已實現費用手改 = 事件.target.value !== "";   // 清空＝回到自動估算
  已實現更新預覽();
});

已實現視窗.addEventListener("submit", (事件) => {
  事件.preventDefault();
  const 表單 = 事件.target;
  if (表單.elements.費用.value === "") { 已實現費用手改 = false; 已實現更新預覽(); }
  const r = 已實現讀表單();
  const 錯 = 已實現檢查(r);
  if (錯) { 表單.querySelector(".realized-msg").textContent = 錯; return; }
  已實現紀錄們.push({ 代號: r.代號, 日期: r.日期, 股數: r.股數, 賣價: r.賣價, 成本: r.成本, 費用: r.費用 });
  已實現儲存();
  // 從持股扣掉賣出的股數；賣光就拿掉（成本均價不變：賣出不會改變剩下那些股票的成本）
  if (r.持有) {
    r.持有.股數 -= r.股數;
    if (r.持有.股數 <= 0) 持股清單 = 持股清單.filter((x) => x !== r.持有);
    持股儲存();
  }
  已實現視窗.close();
  持股畫();   // 會順便呼叫 已實現畫()
});

// 視窗：點背景、✕、取消都關掉
已實現視窗.addEventListener("click", (事件) => {
  if (事件.target === 已實現視窗 || 事件.target.closest(".dialog-close, [data-realized-cancel]")) 已實現視窗.close();
});

// 持股卡片上的「賣」：不要打開個股總覽（stopPropagation）
document.getElementById("hold-list").addEventListener("click", (事件) => {
  const 賣 = 事件.target.closest("[data-hold-sell]");
  if (!賣) return;
  事件.stopPropagation();
  已實現打開(賣.dataset.holdSell);
});

已實現區.addEventListener("click", (事件) => {
  if (事件.target.closest("[data-realized-add]")) { 已實現打開(); return; }
  if (事件.target.closest("[data-realized-fold]")) { 已實現展開 = !已實現展開; 已實現畫(); return; }
  const 刪 = 事件.target.closest("[data-realized-remove]");
  if (!刪) return;
  const r = 已實現紀錄們[Number(刪.dataset.realizedRemove)];
  if (!r) return;
  if (!confirm(`刪除「${已實現日期字(r.日期)} 賣 ${證券名稱(r.代號) || r.代號} ${股數字(r.股數)}」這筆紀錄？\n（只刪紀錄，持股不會加回去）`)) return;
  已實現紀錄們 = 已實現紀錄們.filter((x) => x !== r);
  已實現儲存();
  已實現畫();
});

// 在別的瀏覽器分頁記了賣出，這裡也跟著更新
window.addEventListener("storage", (事件) => {
  if (事件.key !== 已實現存檔名) return;
  已實現紀錄們 = 已實現讀取();
  已實現畫();
});

已實現畫();
