// 買賣筆記（我的持股分頁 #hold-notes）：買的時候寫下「為什麼買、什麼情況會賣」，賣掉後回來檢討
//   存在 localStorage 的「買賣筆記」＝[{代號, 日期（買進那天）, 理由, 賣出條件, 檢討, 照計畫: "是"|"否"|""}]
//   賺賠不存：還在持股裡的用今天收盤算；賣掉的從「已實現損益」找同一檔、買進日之後的賣出紀錄
// 打開的地方：任何元素加 data-note-code="代號"（持股卡片、賣出紀錄）；持股.js 的 持股畫() 會呼叫 筆記畫()
// 排在 已實現.js 後面；使用者打的字一律 跳脫；名字都用「筆記」開頭
const 筆記存檔名 = "買賣筆記";
const 筆記區 = document.getElementById("hold-notes");
const 筆記視窗 = document.getElementById("note-dialog");
const 筆記先顯示 = 5;
const 筆記常見理由 = ["營收成長", "股價創新高", "法人買超", "跌深想撿便宜", "領股息", "新聞題材", "別人推薦"];

function 筆記讀取() {
  try {
    const 存的 = JSON.parse(讀設定(筆記存檔名));
    return (Array.isArray(存的) ? 存的 : []).filter((x) => 持股像代號(x?.代號) && /^\d{4}-\d{2}-\d{2}$/.test(x.日期))
      .map((x) => ({ 代號: x.代號, 日期: x.日期, 理由: String(x.理由 ?? ""), 賣出條件: String(x.賣出條件 ?? ""), 檢討: String(x.檢討 ?? ""), 照計畫: ["是", "否"].includes(x.照計畫) ? x.照計畫 : "" }));
  } catch { return []; }
}
let 筆記們 = 筆記讀取();
let 筆記編輯 = null;     // 正在改第幾篇；null＝新的一篇
let 筆記代號 = "";       // 視窗裡是哪一檔；""＝要自己填。不能寫成表單的 data-code：全站點到 data-code 都會打開個股總覽
let 筆記改過 = false;    // 打了字還沒儲存
let 筆記全展開 = false;
function 筆記儲存() {
  try { localStorage.setItem(筆記存檔名, JSON.stringify(筆記們)); return true; } catch { return false; }
}

// 這篇筆記對應的賣出：同一檔、買進日之後，到同一檔的下一篇筆記之前
function 筆記賣出(x) {
  const 下一篇 = 筆記們.filter((y) => y.代號 === x.代號 && y.日期 > x.日期).map((y) => y.日期).sort()[0] || "9999";
  return 已實現紀錄們.filter((r) => r.代號 === x.代號 && r.日期 >= x.日期 && r.日期 < 下一篇).map(已實現算);
}
const 筆記是最新 = (x) => !筆記們.some((y) => y.代號 === x.代號 && y.日期 > x.日期);

function 筆記結果(x) {
  const 賣們 = 筆記賣出(x), 持有 = 筆記是最新(x) && 持股清單.find((y) => y.代號 === x.代號);
  const 字們 = [];
  if (持有) {
    const 算 = 持股計算(持有);
    字們.push(算.現價 == null ? "還持有" : `還持有，目前 <b class="${色(算.報酬率)}">${號(算.報酬率)}%</b>`);
  }
  if (賣們.length) {
    const 損益 = 賣們.reduce((s, r) => s + r.損益, 0), 買進 = 賣們.reduce((s, r) => s + r.買進, 0);
    字們.push(`${持有 ? "已賣一部分" : "已賣出"} <b class="${色(損益)}">${持股號元(損益)} 元（${號(損益 / 買進 * 100)}%）</b>`);
  }
  return { 字: 字們.join("・") || "沒有持股或賣出紀錄", 賣完: !!賣們.length && !持有, 損益: 賣們.reduce((s, r) => s + r.損益, 0) };
}

// ===== 1. 清單 =====
// 檢討過、已經賣完的，照計畫和沒照計畫各賺賠多少（都有 1 筆以上才列）
function 筆記統計(算好的) {
  const 組 = (答) => 算好的.filter(({ x, 果 }) => 果.賣完 && x.照計畫 === 答);
  const 是 = 組("是"), 否 = 組("否");
  if (!是.length || !否.length) return "";
  const 一組 = (名, 們) => { const 和 = 們.reduce((s, y) => s + y.果.損益, 0); return `${名} ${們.length} 筆，合計 <b class="${色(和)}">${持股號元(和)} 元</b>`; };
  return `<p class="market-text">${一組("照計畫賣的", 是)}；${一組("沒照計畫的", 否)}。${是.length + 否.length < 10 ? "筆數還少，先當參考。" : ""}</p>`;
}

function 筆記畫() {
  const 算好的 = 筆記們.map((x, 第幾) => ({ x, 第幾, 果: 筆記結果(x) })).sort((a, b) => b.x.日期.localeCompare(a.x.日期) || b.第幾 - a.第幾);
  const 段 = (名, 字) => (字 ? `<dt>${名}</dt><dd>${跳脫(字)}</dd>` : "");
  const 一篇 = ({ x, 第幾, 果 }) => `
    <li class="note-item">
      <div class="note-top">
        <div><span class="name clickable" data-code="${x.代號}">${跳脫(證券名稱(x.代號) || x.代號)}</span><span class="code">${x.代號}</span>
          <div class="detail">${已實現日期字(x.日期)} 買・${果.字}</div></div>
        <div class="note-tools"><button class="watch-remove" type="button" data-note-edit="${第幾}" aria-label="修改筆記" title="修改">✎</button><button class="watch-remove" type="button" data-note-remove="${第幾}" aria-label="刪除筆記" title="刪除">✕</button></div>
      </div>
      <dl>${段("為什麼買", x.理由)}${段("打算什麼時候賣", x.賣出條件)}${段("檢討", x.檢討)}${x.照計畫 ? `<dt>照計畫賣？</dt><dd>${x.照計畫 === "是" ? "有" : "沒有"}</dd>` : ""}</dl>
      ${果.賣完 && !x.檢討 ? `<button class="hold-stops-add" type="button" data-note-edit="${第幾}">已經賣掉了，寫下檢討</button>` : ""}
    </li>`;
  const 顯示 = 筆記全展開 ? 算好的 : 算好的.slice(0, 筆記先顯示);
  筆記區.innerHTML = `
    <div class="board-head"><h2>買賣筆記</h2><button class="ghost-btn" type="button" data-note-code="">＋ 寫一篇</button></div>
    ${筆記們.length ? `${筆記統計(算好的)}<ol class="note-list">${顯示.map(一篇).join("")}</ol>
      ${顯示.length < 算好的.length ? `<button class="fold-btn" type="button" data-note-all>展開全部 ${算好的.length} 篇</button>` : ""}`
    : `<p class="realized-empty">買進的時候，寫下為什麼買、什麼情況會賣。賣掉後回來對照，才看得出當時是看對了，還是運氣好。</p>`}
    <p class="ov-hint">筆記只存在這個瀏覽器，不會上傳。換裝置或清除瀏覽資料前，記得先備份。</p>`;
}

// ===== 2. 寫筆記的視窗 =====
// 從持股卡片打開：有還沒檢討的那篇就繼續寫，沒有就開新的一篇；從賣出紀錄打開（已經沒有持股）：最近一篇，檢討過的也能再看
function 筆記從代號打開(代號) {
  const 持有 = 持股清單.some((x) => x.代號 === 代號);
  const 最近 = 筆記們.map((x, i) => ({ x, i })).filter(({ x }) => x.代號 === 代號 && 筆記是最新(x) && (!持有 || !x.檢討)).at(-1);
  筆記打開(最近 ? 最近.i : null, 代號);
}

function 筆記打開(第幾, 代號 = "") {
  筆記編輯 = 第幾;
  // 補寫已經賣光的：買進日期留空自己填（填今天會比賣出日還晚，對不到那筆賣出）
  const 賣光 = 代號 && !持股清單.some((y) => y.代號 === 代號);
  const x = 第幾 == null ? { 代號, 日期: 賣光 ? "" : 已實現今天(), 理由: "", 賣出條件: "", 檢討: "", 照計畫: "" } : 筆記們[第幾];
  if (!x) return;
  const 固定 = !!x.代號;
  const 果 = 第幾 == null ? null : 筆記結果(x);
  const 選 = (值, 字) => `<option value="${值}" ${x.照計畫 === 值 ? "selected" : ""}>${字}</option>`;
  document.getElementById("note-detail").innerHTML = `
    <div class="dialog-head">
      <div><div class="dialog-title">${固定 ? `${跳脫(證券名稱(x.代號) || x.代號)} <span class="code">${x.代號}</span>` : "寫一篇買賣筆記"}</div>
        <div class="tile-sub">${果 ? 果.字 : "買之前先想好，賣的時候才不會慌"}</div></div>
      <button class="dialog-close" type="button" aria-label="關閉">✕</button>
    </div>
    <form class="hold-form note-form" id="note-form" autocomplete="off">
      ${固定 ? "" : `<label><span>代號或名稱</span><input name="代號" id="note-code" maxlength="20" placeholder="例如 2330、台積電" required></label>`}
      <label><span>買進日期</span><input name="日期" type="date" max="${已實現今天()}" value="${x.日期}" required></label>
      <label class="note-wide"><span>為什麼買？</span><textarea name="理由" rows="3" maxlength="1000" placeholder="例如：11 月營收年增 60%，股價剛創 52 週新高">${跳脫(x.理由)}</textarea></label>
      <div class="note-chips note-wide">${筆記常見理由.map((字) => `<button class="ghost-btn" type="button" data-note-reason="${字}">${字}</button>`).join("")}</div>
      <label class="note-wide"><span>什麼情況會賣？（賺到哪、跌到哪、什麼事發生）</span><textarea name="賣出條件" rows="2" maxlength="1000" placeholder="例如：跌破月線，或下個月營收年增掉到 20% 以下">${跳脫(x.賣出條件)}</textarea></label>
      <details class="note-wide ov-levels" ${x.檢討 || x.照計畫 || 果?.賣完 ? "open" : ""}><summary>賣掉後再填：檢討</summary>
        <label><span>有沒有照原本的計畫賣？</span><select name="照計畫">${選("", "還沒決定")}${選("是", "有")}${選("否", "沒有")}</select></label>
        <label><span>學到什麼？當時的理由對了嗎？</span><textarea name="檢討" rows="3" maxlength="1000">${跳脫(x.檢討)}</textarea></label>
      </details>
      <p class="hold-hint bad note-msg note-wide"></p>
      <div class="hold-buttons note-wide"><button class="hold-submit" type="submit">儲存</button><button class="ghost-btn" type="button" data-note-cancel>取消</button></div>
    </form>`;
  const 表單 = document.getElementById("note-form");
  筆記代號 = x.代號;
  筆記改過 = false;
  if (!固定) 代號搜尋(表單.elements.代號, () => {}, { 顯示名稱: true });
  if (!筆記視窗.open) 筆記視窗.showModal();
  筆記視窗.scrollTop = 0;
  (固定 ? 表單.elements.理由 : 表單.elements.代號).focus({ preventScroll: true });
}

const 筆記說 = (字) => { 筆記視窗.querySelector(".note-msg").textContent = 字; };
筆記視窗.addEventListener("input", () => { 筆記改過 = true; });
// 打到一半不小心點到視窗外面、按到 Esc：先不關，免得寫的字不見（要放棄就按 ✕ 或取消）
const 筆記先別關 = () => { if (筆記改過) 筆記說("還沒儲存。要保留就按「儲存」，不要了就按「取消」。"); return 筆記改過; };
筆記視窗.addEventListener("cancel", (事件) => { if (事件.target === 筆記視窗 && 筆記先別關()) 事件.preventDefault(); });
筆記視窗.addEventListener("submit", (事件) => {
  事件.preventDefault();
  const 欄 = 事件.target.elements;
  const 說 = 筆記說;
  const 代號 = 筆記代號 || 代號從字(欄.代號.value);
  const 新的 = { 代號, 日期: 欄.日期.value, 理由: 欄.理由.value.trim(), 賣出條件: 欄.賣出條件.value.trim(), 檢討: 欄.檢討.value.trim(), 照計畫: 欄.照計畫.value };
  if (!代號) return 說("找不到這個代號或名稱，可以從清單選一檔");
  if (!新的.日期 || 新的.日期 > 已實現今天()) return 說("買進日期不能是以後的日子");
  if (!新的.理由 && !新的.賣出條件 && !新的.檢討) return 說("至少寫一格");
  const 原本 = 筆記們;
  筆記們 = 筆記編輯 == null ? [...筆記們, 新的] : 筆記們.map((x, i) => (i === 筆記編輯 ? 新的 : x));
  if (!筆記儲存()) { 筆記們 = 原本; return 說("存不進去：瀏覽器的儲存空間滿了，或是用了無痕模式"); }
  筆記視窗.close();
  持股畫();   // 會順便呼叫 筆記畫()，卡片上的字也一起換
});
筆記視窗.addEventListener("click", (事件) => {
  const 理由 = 事件.target.closest("[data-note-reason]");
  if (理由) {
    const 框 = document.getElementById("note-form").elements.理由;
    if (!框.value.includes(理由.dataset.noteReason)) 框.value += (框.value.trim() ? "、" : "") + 理由.dataset.noteReason;
    筆記改過 = true;
    框.focus();
    return;
  }
  if (事件.target === 筆記視窗 && 筆記先別關()) return;
  if (事件.target === 筆記視窗 || 事件.target.closest(".dialog-close, [data-note-cancel]")) 筆記視窗.close();
});
筆記區.addEventListener("click", (事件) => {
  const 改 = 事件.target.closest("[data-note-edit]"), 刪 = 事件.target.closest("[data-note-remove]");
  if (改) return 筆記打開(Number(改.dataset.noteEdit));
  if (事件.target.closest("[data-note-all]")) { 筆記全展開 = true; return 筆記畫(); }
  if (!刪) return;
  const x = 筆記們[Number(刪.dataset.noteRemove)];
  if (!x || !confirm(`刪除「${證券名稱(x.代號) || x.代號} ${已實現日期字(x.日期)}」這篇筆記？刪掉就找不回來了。`)) return;
  筆記們 = 筆記們.filter((y) => y !== x);
  筆記儲存();
  持股畫();
});
// 捕獲（第三個參數 true）：比卡片自己的點擊先收到，才不會同時打開個股總覽
document.addEventListener("click", (事件) => {
  const 鈕 = 事件.target.closest("[data-note-code]");
  if (!鈕) return;
  事件.stopPropagation();
  if (鈕.dataset.noteCode) 筆記從代號打開(鈕.dataset.noteCode); else 筆記打開(null);
}, true);
window.addEventListener("storage", (事件) => {
  if (事件.key !== 筆記存檔名) return;
  筆記們 = 筆記讀取();
  持股畫();
});
持股畫();   // 卡片上的「筆記」按鈕要等這個檔案載入才知道有沒有寫過
