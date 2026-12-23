// 已實現損益：記下每一次賣出，算累計賺賠（我的持股分頁，持股清單下面 #hold-realized）
//   兩種記法：
//     1. 持股卡片上的「賣」：成本直接用持股的成本，記完自動從持股扣掉賣出的股數（賣光就拿掉）
//     2. 「＋ 補記一筆」：以前賣掉、沒在持股裡的，自己填代號（中文名稱也能搜尋）、總金額或每股價
//     3. 清單上的 ✎：修改那一筆（持股不會跟著變）
//   存在 localStorage 的「已實現損益」＝[{代號, 日期 "2026-12-22", 股數, 賣價, 成本（每股）, 費用（手續費＋證交稅）}]
//   損益不存：每次用 實拿（股數×賣價－費用）－買進（股數×成本）算，規則改了舊紀錄也跟著對
// 用到 持股.js 的 持股清單、持股儲存、持股畫、持股元、持股號元、持股價、持股像代號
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
// 紀錄依「月份」折疊：一個月一個 <details>，平常只打開最新的那個月；打開、收起過的記在這裡（重畫時保持）
let 已實現打開的月 = null;   // Set("2026-12", ...)；null＝還沒動過，預設只開最新一個月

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
        <div class="detail">${已實現日期字(x.日期)}・賣 ${股數字(x.股數)}（每股 ${持股價(+x.賣價.toFixed(2))}）</div>
        <div class="detail">賣出 ${持股元(x.股數 * x.賣價)}・成本 ${持股元(x.買進)}・費用 ${持股元(x.費用)}</div>
        <button class="note-link" type="button" data-note-code="${x.代號}">筆記・檢討</button>
      </div>
      <div class="hold-pl"><b class="${色(x.損益)}">${持股號元(x.損益)}</b><span class="${色(x.報酬率)}">${號(x.報酬率)}%</span></div>
      <div class="hold-tools">
        <button class="watch-remove" type="button" data-realized-edit="${x.第幾}" aria-label="修改這筆" title="修改這筆">✎</button>
        <button class="watch-remove" type="button" data-realized-remove="${x.第幾}" aria-label="刪除這筆" title="刪除這筆">✕</button>
      </div>
    </li>`;
  已實現區.innerHTML = `
    <div class="board-head"><h2>已實現損益</h2>${補記鈕}</div>
    <div class="market-cards">
      ${卡("累計已實現", `<b class="${色(累計)}">${持股號元(累計)}</b>`, `<span class="market-item">${算好的.length} 筆</span><span class="market-item">賺 ${賺}・賠 ${賠}</span>`, 累計)}
      ${卡(`${今年} 年`, `<b class="${色(加總(今年的))}">${持股號元(加總(今年的))}</b>`, `<span class="market-item">${今年的.length} 筆</span>`, 加總(今年的))}
    </div>
    ${已實現月份們(算好的, 列, 加總)}
    <p class="ov-hint">每筆損益＝賣出金額－手續費、證交稅－買進成本（股數 × 成本均價；券商的成本均價已含買進手續費）。費用預設照 6 折手續費估算，記的時候可以改成對帳單上的數字（清空就重新估算）；記錯了按 ✎ 修改。只是自己的紀錄，不是報稅依據；資料只存在這個瀏覽器。</p>`;
}

// 把紀錄分成每個月一組（算好的 已經是新到舊），每組一個可以折疊的 <details>
//   標題列寫：月份、幾筆、那個月合計賺賠；點標題打開看每一筆
function 已實現月份們(算好的, 列, 加總) {
  const 月們 = new Map();
  for (const x of 算好的) {
    const 月 = x.日期.slice(0, 7);
    if (!月們.has(月)) 月們.set(月, []);
    月們.get(月).push(x);
  }
  已實現打開的月 ??= new Set([算好的[0].日期.slice(0, 7)]);
  const 全開 = [...月們.keys()].every((月) => 已實現打開的月.has(月));
  const 開關鈕 = 月們.size > 1
    ? `<button class="ghost-btn realized-toggle-all" type="button" data-realized-all="${全開 ? "收" : "開"}">${全開 ? "全部收起 ▴" : "全部展開 ▾"}</button>` : "";
  return `
    <div class="realized-months-head"><span>賣出紀錄（依月份，點一下打開）</span>${開關鈕}</div>
    ${[...月們].map(([月, 這月]) => {
      const 合計 = 加總(這月);
      return `
      <details class="realized-month" data-month="${月}"${已實現打開的月.has(月) ? " open" : ""}>
        <summary>
          <span class="realized-month-name">${月.replace("-", "/")}</span>
          <span class="realized-month-n">${這月.length} 筆</span>
          <b class="${色(合計)}">${持股號元(合計)}</b>
        </summary>
        <ol class="realized-list">${這月.map(列).join("")}</ol>
      </details>`;
    }).join("")}`;
}

// ===== 3. 記一筆賣出（或修改一筆紀錄）的視窗 =====
//   三種模式：
//     賣：從持股卡片按「賣」，代號、成本用持股的，股數最多到持有的；記完從持股扣掉
//     補記：以前賣的，全部自己填
//     修改：紀錄清單的 ✎，改那一筆（持股不會跟著變）
//   金額兩種填法：「每股價」（賣出價、成本均價）或「總金額」（賣出金額、買進總成本，都是還沒扣手續費、稅的）
//     存的一律是每股（賣價、成本），總金額填的就除以股數
const 已實現視窗 = document.getElementById("realized-dialog");
let 已實現模式 = null;      // { 種類: "賣" | "補記" | "修改", 代號（賣）, 第幾（修改） }
let 已實現填法 = "每股";
let 已實現費用手改 = false; // 使用者自己改過費用，就不再自動估算

const 已實現持有 = () => (已實現模式?.種類 === "賣" ? 持股清單.find((x) => x.代號 === 已實現模式.代號) : null);
const 已實現數字字 = (n, 位) => (n > 0 ? String(Math.round(n * 10 ** 位) / 10 ** 位) : "");

function 已實現打開(模式) {
  已實現模式 = 模式;
  const 持有 = 已實現持有();
  if (模式.種類 === "賣" && !持有) return;
  const 舊 = 模式.種類 === "修改" ? 已實現紀錄們[模式.第幾] : null;
  if (模式.種類 === "修改" && !舊) return;
  // 賣持股預設填每股價（賣出價就是看盤看到的價格）；補記、修改預設填總金額（對帳單上看到的）
  const 要的填法 = 模式.種類 === "賣" ? "每股" : "總金額";
  已實現費用手改 = !!舊;   // 修改時費用照原本記的，不要被重新估算蓋掉
  const 今天 = 已實現今天();
  const 行情 = 持有 && 證券行情(持有.代號);
  const 標題 = 持有 ? `賣出 ${證券名稱(持有.代號) || 持有.代號} <span class="code">${持有.代號}</span>`
    : 舊 ? "修改賣出紀錄" : "補記一筆賣出";
  const 副標 = 持有 ? `持有 ${股數字(持有.股數)}・成本均價 ${持股價(持有.成本)}`
    : 舊 ? "只改這筆紀錄，持股不會跟著變"
    : "以前賣掉的股票：填股數、賣出金額和買進總成本（都是還沒扣手續費、稅的）";
  const 股數 = 持有 ? 持有.股數 : 舊 ? 舊.股數 : "";
  document.getElementById("realized-detail").innerHTML = `
    <div class="dialog-head">
      <div>
        <div class="dialog-title">${標題}</div>
        <div class="tile-sub">${副標}</div>
      </div>
      <button class="dialog-close" type="button" aria-label="關閉">✕</button>
    </div>
    <form class="hold-form realized-form" id="realized-form" autocomplete="off">
      ${持有 ? "" : `<label><span>代號或名稱</span><input name="代號" maxlength="20" placeholder="例如 2330、台積電" value="${舊 ? 舊.代號 : ""}" required></label>`}
      <label><span>賣出日期</span><input name="日期" type="date" max="${今天}" value="${舊 ? 舊.日期 : 今天}" required></label>
      <label><span>賣出股數${持有 ? `（最多 ${逗(持有.股數)}）` : ""}</span><input name="股數" type="number" inputmode="numeric" min="1" ${持有 ? `max="${持有.股數}"` : ""} step="1" value="${股數}" placeholder="1 張 = 1000" required></label>
      <div class="hold-cost-modes realized-modes" role="group" aria-label="金額的填法">
        <button type="button" data-realized-mode="每股">每股價</button><button type="button" data-realized-mode="總金額">總金額</button>
      </div>
      <label><span data-realized-label="賣"></span><input name="賣" type="number" inputmode="decimal" min="0" step="any" required></label>
      ${持有 ? "" : `<label><span data-realized-label="本"></span><input name="本" type="number" inputmode="decimal" min="0" step="any" required></label>`}
      <label><span>手續費＋證交稅（元）</span><input name="費用" type="number" inputmode="numeric" min="0" step="any" value="${舊 ? 舊.費用 : ""}"></label>
      <p class="realized-preview"></p>
      <p class="hold-hint bad realized-msg"></p>
      <div class="hold-buttons">
        <button class="hold-submit" type="submit">${舊 ? "儲存修改" : "記錄賣出"}</button>
        <button class="ghost-btn" type="button" data-realized-cancel>取消</button>
      </div>
      ${持有 ? `<p class="ov-hint">記錄後會從持股扣掉這些股數，全部賣掉就從持股拿掉。賣出價預設是今天收盤價，請改成實際成交價。</p>` : ""}
    </form>`;
  // 先用「每股」把數字填好，再換成這個模式的填法（換的時候會自動乘上股數）
  const 表單 = document.getElementById("realized-form");
  已實現填法 = "每股";
  表單.elements.賣.value = 已實現數字字(舊 ? 舊.賣價 : 行情 ? 行情.收盤 : 0, 4);
  if (表單.elements.本) 表單.elements.本.value = 已實現數字字(舊 ? 舊.成本 : 0, 4);
  已實現換填法(要的填法);
  if (!持有) 代號搜尋(表單.elements.代號, () => 已實現更新預覽(), { 顯示名稱: true });   // 打中文名稱也能找，下面寫出是哪一檔（stock.js）
  已實現視窗.showModal();
  (持有 ? 表單.elements.賣 : 表單.elements.代號).focus();
}

// 切換「每股價／總金額」：欄位名稱跟著換，已經填的數字幫忙換算（乘或除股數）
function 已實現換填法(新填法) {
  const 表單 = document.getElementById("realized-form");
  const 股數 = Number(表單.elements.股數.value);
  if (新填法 !== 已實現填法 && 股數 > 0) {
    for (const 名 of ["賣", "本"]) {
      const 框 = 表單.elements[名];
      const v = Number(框?.value);
      if (!框 || !(v > 0)) continue;
      框.value = 新填法 === "總金額" ? 已實現數字字(v * 股數, 0) : 已實現數字字(v / 股數, 4);
    }
  }
  已實現填法 = 新填法;
  表單.querySelectorAll("[data-realized-mode]").forEach((鈕) => 鈕.classList.toggle("active", 鈕.dataset.realizedMode === 新填法));
  const 總 = 新填法 === "總金額";
  表單.querySelector('[data-realized-label="賣"]').textContent = 總 ? "賣出金額（未扣費，元）" : "每股賣出價";
  const 本標 = 表單.querySelector('[data-realized-label="本"]');
  if (本標) 本標.textContent = 總 ? "買進總成本（元）" : "每股成本（成本均價）";
  已實現更新預覽();
}

// 讀表單：一律換成每股（賣價、成本）；賣持股的代號、成本用持股的
function 已實現讀表單() {
  const 表單 = document.getElementById("realized-form");
  const 值 = (名) => 表單.elements[名]?.value.trim() ?? "";
  const 持有 = 已實現持有();
  const 股數 = Math.round(Number(值("股數")));
  const 每股 = (名) => { const v = Number(值(名)); return 已實現填法 === "總金額" ? (股數 > 0 ? v / 股數 : NaN) : v; };
  return {
    代號: 持有 ? 持有.代號 : 代號從字(值("代號")),
    日期: 值("日期"),
    股數,
    賣價: 每股("賣"),
    成本: 持有 ? 持有.成本 : 每股("本"),
    費用: 值("費用") === "" ? null : Number(值("費用")),
    持有,
  };
}

// 費用自動估算（6 折手續費＋證交稅，工具.js 的 交易賣出費用），再算這筆大概賺賠多少
function 已實現更新預覽() {
  const 表單 = document.getElementById("realized-form");
  if (!表單) return;
  const r = 已實現讀表單();
  const 能算 = r.代號 && r.股數 > 0 && r.賣價 > 0;
  if (!已實現費用手改) 表單.elements.費用.value = 能算 ? 交易賣出費用(r.代號, r.股數, r.賣價) : "";
  const 費用 = Number(表單.elements.費用.value);
  const 預覽 = 表單.querySelector(".realized-preview");
  if (!能算 || !(r.成本 > 0)) { 預覽.innerHTML = ""; return; }
  const x = 已實現算({ ...r, 費用: Number.isFinite(費用) ? 費用 : 0 });
  const 名 = 表單.elements.代號 ? `${證券名稱(r.代號)}・` : "";
  預覽.innerHTML = `${名}實拿 <b>${持股元(x.實拿)}</b> 元・成本 ${持股元(x.買進)} 元・這筆 <b class="${色(x.損益)}">${持股號元(x.損益)} 元（${號(x.報酬率)}%）</b>`;
}

function 已實現檢查(r) {
  if (!r.代號) return "找不到這個代號或名稱（上市、上櫃的個股和 ETF 才有），可以從清單選一檔";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.日期) || r.日期 > 已實現今天()) return "賣出日期不能是以後的日子";
  if (!(r.股數 > 0)) return "賣出股數要大於 0";
  if (r.持有 && r.股數 > r.持有.股數) return `最多只能賣持有的 ${逗(r.持有.股數)} 股`;
  if (!(r.賣價 > 0)) return 已實現填法 === "總金額" ? "賣出金額要大於 0" : "賣出價要大於 0";
  if (!(r.成本 > 0)) return 已實現填法 === "總金額" ? "買進總成本要大於 0" : "成本要大於 0";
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
  const 紀錄 = { 代號: r.代號, 日期: r.日期, 股數: r.股數, 賣價: r.賣價, 成本: r.成本, 費用: r.費用 };
  if (已實現模式.種類 === "修改") 已實現紀錄們[已實現模式.第幾] = 紀錄;
  else 已實現紀錄們.push(紀錄);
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

// 視窗：點背景、✕、取消都關掉；點「每股價／總金額」切換填法
已實現視窗.addEventListener("click", (事件) => {
  const 填法鈕 = 事件.target.closest("[data-realized-mode]");
  if (填法鈕) { 已實現換填法(填法鈕.dataset.realizedMode); return; }
  if (事件.target === 已實現視窗 || 事件.target.closest(".dialog-close, [data-realized-cancel]")) 已實現視窗.close();
});

// 持股卡片上的「賣」：不要打開個股總覽（stopPropagation）
document.getElementById("hold-list").addEventListener("click", (事件) => {
  const 賣 = 事件.target.closest("[data-hold-sell]");
  if (!賣) return;
  事件.stopPropagation();
  已實現打開({ 種類: "賣", 代號: 賣.dataset.holdSell });
});

// 打開、收起某個月：記下來（之後新增、修改紀錄重畫時保持原樣），右上角「全部展開／收起」跟著換字
//   toggle 事件不會往上傳，所以用捕獲（第三個參數 true）在外框收
已實現區.addEventListener("toggle", (事件) => {
  const 月 = 事件.target.dataset?.month;
  if (!月 || !已實現打開的月) return;
  if (事件.target.open) 已實現打開的月.add(月); else 已實現打開的月.delete(月);
  const 鈕 = 已實現區.querySelector("[data-realized-all]");
  if (!鈕) return;
  const 全開 = [...已實現區.querySelectorAll("[data-month]")].every((x) => x.open);
  鈕.dataset.realizedAll = 全開 ? "收" : "開";
  鈕.textContent = 全開 ? "全部收起 ▴" : "全部展開 ▾";
}, true);

已實現區.addEventListener("click", (事件) => {
  if (事件.target.closest("[data-realized-add]")) { 已實現打開({ 種類: "補記" }); return; }
  const 改 = 事件.target.closest("[data-realized-edit]");
  if (改) { 已實現打開({ 種類: "修改", 第幾: Number(改.dataset.realizedEdit) }); return; }
  const 全部 = 事件.target.closest("[data-realized-all]");
  if (全部) {
    const 月們 = [...已實現區.querySelectorAll("[data-month]")].map((x) => x.dataset.month);
    已實現打開的月 = new Set(全部.dataset.realizedAll === "開" ? 月們 : []);
    已實現畫();
    return;
  }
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
