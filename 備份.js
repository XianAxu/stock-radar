// 備份／還原：把「只存在這個瀏覽器」的東西存成一個檔案，換手機、換電腦或清掉瀏覽器資料後可以放回來
// 備份：讀 localStorage → 下載 股市雷達備份_2026-12-22.json（檔案只在你的裝置，不會上傳）
// 還原：選備份檔 → 先比較「備份裡」和「現在」各有幾筆 → 按確定才取代 → 重新整理網頁
// 之後有新的東西存進 localStorage，要在下面「備份項目們」加一行，不然不會備份到
// 用到 工具.js 的：讀設定、跳脫、月日；這個檔案最上層的名字都用「備份」開頭

// 每一項：存在 localStorage 的名字；有「數」的會列在比較表裡（數＝算有幾筆）
const 備份長度 = (x) => (Array.isArray(x) ? x.length : 0);
const 備份項目們 = [
  { 名稱: "我的持股", 單位: "檔", 數: 備份長度 },
  { 名稱: "已實現損益", 單位: "筆", 數: 備份長度 },
  { 名稱: "定期定額", 單位: "個計畫", 數: 備份長度 },
  { 名稱: "自選分組", 顯示: "自選股", 單位: "檔",
    數: (x) => new Set((Array.isArray(x?.分組們) ? x.分組們 : []).flatMap((組) => (Array.isArray(組?.代號們) ? 組.代號們 : []))).size },
  { 名稱: "篩選組合", 顯示: "自己存的篩選組合", 單位: "組", 數: 備份長度 },
  { 名稱: "走勢畫線", 顯示: "走勢圖畫的線", 單位: "條",
    數: (x) => Object.values(x && typeof x === "object" ? x : {}).reduce((s, 線們) => s + 備份長度(線們), 0) },
  { 名稱: "資產紀錄", 顯示: "資產走勢的持股紀錄", 單位: "筆", 數: 備份長度 },
  { 名稱: "買賣筆記", 單位: "篇", 數: 備份長度 },
  // 下面是設定，一起備份但不列在比較表
  { 名稱: "持股對照" }, { 名稱: "篩選條件" }, { 名稱: "走勢放大" },
  { 名稱: "自選排序" }, { 名稱: "持股排序" }, { 名稱: "持股成本填法" },
  { 名稱: "策略本金" }, { 名稱: "策略檔數" }, { 名稱: "篩選排雷" }, { 名稱: "走勢圖型" },
  { 名稱: "比較清單" }, { 名稱: "篩選看過" }, { 名稱: "首頁版面" }, { 名稱: "總覽展開" },
];
const 備份程式名 = "AI股市雷達";
const 備份上次存檔名 = "上次備份";
const 備份視窗 = document.getElementById("backup-dialog");
const 備份內容 = document.getElementById("backup-detail");
let 備份待還原 = null;   // 選好、檢查過，等使用者按確定的備份

const 備份幾筆 = (項目, 文字) => {
  try { return 項目.數(JSON.parse(文字)); } catch { return 0; }
};

// ===== 1. 備份 =====
// 沒存過的記成 null：還原時才知道「備份的時候這項是空的」
function 備份整理() {
  const 資料 = {};
  備份項目們.forEach(({ 名稱 }) => { 資料[名稱] = 讀設定(名稱); });
  return { 程式: 備份程式名, 版本: 1, 時間: new Date().toISOString(), 資料 };
}

const 備份今天 = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);   // 台灣日期

function 備份下載() {
  const 網址 = URL.createObjectURL(new Blob([JSON.stringify(備份整理(), null, 1)], { type: "application/json" }));
  const 連結 = document.createElement("a");
  連結.href = 網址;
  連結.download = `股市雷達備份_${備份今天()}.json`;
  document.body.append(連結);
  連結.click();
  連結.remove();
  setTimeout(() => URL.revokeObjectURL(網址), 60000);   // 晚一點再收掉，有的手機要等一下才開始存
  try { localStorage.setItem(備份上次存檔名, 備份今天()); } catch {}
  備份畫("已經開始下載，請把檔案存到雲端硬碟或傳給自己，換裝置時才拿得到。");
}

// ===== 2. 還原 =====
// 檢查是不是這個網站的備份檔；不對就丟出看得懂的錯誤
function 備份檢查(文字) {
  let 檔;
  try { 檔 = JSON.parse(文字); } catch { throw new Error("這個檔案打不開，可能不是備份檔，或內容不完整。"); }
  if (檔?.程式 !== 備份程式名 || !檔.資料 || typeof 檔.資料 !== "object") throw new Error("這不是 AI 股市雷達的備份檔。");
  if (檔.版本 !== 1) throw new Error("這個備份檔是比較新的版本，請先重新整理網頁再試一次。");
  // 只拿認得的項目，而且一定要是文字或 null
  const 資料 = {};
  備份項目們.forEach(({ 名稱, 數 }) => {
    const 值 = 檔.資料[名稱];
    if (值 !== null && typeof 值 !== "string") return;   // 備份裡沒有這項：還原時不動它
    if (數 && 值 !== null) {
      try { JSON.parse(值); } catch { throw new Error(`備份檔裡的「${名稱}」壞掉了，沒有還原任何東西。`); }
    }
    資料[名稱] = 值;
  });
  if (!Object.keys(資料).length) throw new Error("備份檔裡沒有可以還原的資料。");
  return { 時間: typeof 檔.時間 === "string" ? 檔.時間 : "", 資料 };
}

function 備份寫入(資料) {
  Object.entries(資料).forEach(([名稱, 值]) => {
    if (值 === null) localStorage.removeItem(名稱);
    else localStorage.setItem(名稱, 值);
  });
}

function 備份還原() {
  const 原本 = 備份整理().資料;
  try {
    備份寫入(備份待還原.資料);
  } catch {
    // 寫到一半失敗（例如空間滿了）：放回原本的，不要變成一半新一半舊
    try { 備份寫入(原本); } catch {}
    備份待還原 = null;
    備份畫("還原失敗，瀏覽器不讓網站存資料，你原本的資料沒有改變。", true);
    return;
  }
  location.reload();   // 每個程式都是打開網頁時讀資料，重新整理最單純
}

// ===== 3. 畫面 =====
function 備份畫(訊息 = "", 是錯誤 = false) {
  const 現在 = 備份整理().資料;
  const 上次 = 讀設定(備份上次存檔名);
  const 待 = 備份待還原;
  const 列 = 備份項目們.filter((x) => x.數).map((x) => {
    const 現 = 備份幾筆(x, 現在[x.名稱]);
    const 備 = !待 ? "" : !(x.名稱 in 待.資料) ? "<td>不變</td>" : `<td><b>${備份幾筆(x, 待.資料[x.名稱])}</b> ${x.單位}</td>`;
    return `<tr><th>${x.顯示 || x.名稱}</th><td>${現} ${x.單位}</td>${備}</tr>`;
  }).join("");
  const 時間 = 待 && new Date(待.時間);
  備份內容.innerHTML = `
    <div class="dialog-head">
      <div class="dialog-title">${待 ? "確定要還原嗎？" : "備份／還原"}</div>
      <button class="dialog-close" aria-label="關閉">✕</button>
    </div>
    <p class="backup-text">${待
      ? `還原後，這個瀏覽器現在的資料會<b>整個換成備份裡的</b>，不會合併。${時間 && !Number.isNaN(時間.getTime()) ? `<br>備份時間：${時間.toLocaleString("zh-TW", { dateStyle: "medium", timeStyle: "short", hour12: false })}` : ""}`
      : "持股、賣出紀錄、定期定額、自選股只存在這個瀏覽器。清掉瀏覽器資料或換裝置就會不見，建議偶爾備份一次。"}</p>
    <table class="backup-table">
      <thead><tr><th></th><th>現在</th>${待 ? "<th>還原後</th>" : ""}</tr></thead>
      <tbody>${列}</tbody>
    </table>
    ${訊息 ? `<p class="backup-msg ${是錯誤 ? "bad" : ""}" role="status">${跳脫(訊息)}</p>` : ""}
    <div class="backup-buttons">
      ${待
        ? `<button class="hold-submit" type="button" data-backup-confirm>確定還原</button>
           <button class="ghost-btn" type="button" data-backup-cancel>取消</button>`
        : `<button class="hold-submit" type="button" data-backup-save>下載備份檔</button>
           <button class="ghost-btn" type="button" data-backup-pick>從備份檔還原</button>
           <input type="file" accept=".json,application/json" aria-label="選擇備份檔" hidden>`}
    </div>
    ${待 ? "" : `<p class="note">${上次 ? `上次備份：${跳脫(上次)}。` : "這個瀏覽器還沒有備份過。"}備份檔裡有你的股數和成本，請自己收好，不要公開。</p>`}`;
}

document.addEventListener("click", (事件) => {
  if (!事件.target.closest("[data-backup-open]")) return;
  備份待還原 = null;
  備份畫();
  備份視窗.showModal();
});

備份視窗.addEventListener("click", (事件) => {
  const t = 事件.target;
  if (t === 備份視窗 || t.closest(".dialog-close")) 備份視窗.close();
  else if (t.closest("[data-backup-save]")) 備份下載();
  else if (t.closest("[data-backup-pick]")) 備份內容.querySelector("input[type=file]").click();
  else if (t.closest("[data-backup-confirm]")) 備份還原();
  else if (t.closest("[data-backup-cancel]")) { 備份待還原 = null; 備份畫(); }
});
備份視窗.addEventListener("change", async (事件) => {
  const 檔案 = 事件.target.files?.[0];
  if (!檔案) return;
  try {
    備份待還原 = 備份檢查(await 檔案.text());
    備份畫();
  } catch (錯誤) {
    備份待還原 = null;
    備份畫(錯誤.message, true);
  }
});
