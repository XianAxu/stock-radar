// 自選股：在個股總覽按 ☆ 選分組加入，在「自選股」分頁集中看；可以分成好幾組（自選1、自選2…，可改名）
// 清單存在瀏覽器的 localStorage（只存在這台電腦、這個瀏覽器，不用登入）
// 用到 工具.js 的：號、色、逗、號逗；stock.js 的：個股名稱、個股族群、訊號們、是ETF、證券名稱、證券行情、ETF全部
// ETF 也能加進自選（卡片、異動用 data-etf.js 的資料，見 自選ETF卡片、自選ETF異動們）
// 這個檔案最上層的名字都用「自選」開頭，避免跟其他檔案撞名

// ===== 1. 讀取、儲存分組 =====
// 存的格式：{ 目前: 0, 分組們: [{ 名稱: "自選1", 代號們: ["2330", "0050"] }, ...] }
// 以前只有一組，存在「自選股」這個名字底下、格式是代號陣列；第一次讀到會自動搬進「自選1」
const 自選存檔名 = "自選分組";
const 自選舊存檔名 = "自選股";
const 自選最多組 = 10;
const 自選名稱長度 = 10;

// 只留下像股票代號的字串（數字、最後可能一個英文字母），避免怪東西被塞進網頁
const 自選像代號 = (c) => typeof c === "string" && /^\d{4,6}[A-Z]?$/.test(c);
const 自選乾淨代號們 = (陣列) => (Array.isArray(陣列) ? [...new Set(陣列.filter(自選像代號))] : []);

// 分組名稱是使用者自己打的字，放進網頁前要把 < > & " 換掉，避免被當成 HTML
const 自選跳脫 = 跳脫;   // 工具.js 的共用版本

function 自選讀取() {
  try {
    const 存的 = JSON.parse(localStorage.getItem(自選存檔名));
    if (存的 && Array.isArray(存的.分組們) && 存的.分組們.length) {
      const 分組們 = 存的.分組們.slice(0, 自選最多組).map((組, i) => ({
        名稱: (typeof 組?.名稱 === "string" && 組.名稱.trim().slice(0, 自選名稱長度)) || `自選${i + 1}`,
        代號們: 自選乾淨代號們(組?.代號們),
      }));
      const 目前 = Number.isInteger(存的.目前) && 存的.目前 < 分組們.length && 存的.目前 >= 0 ? 存的.目前 : 0;
      return { 目前, 分組們 };
    }
  } catch {}   // 存的東西壞掉了就往下走，當作沒有新格式
  // 舊格式搬家：舊的代號陣列變成「自選1」
  let 舊的 = [];
  try { 舊的 = 自選乾淨代號們(JSON.parse(localStorage.getItem(自選舊存檔名))); } catch {}
  return { 目前: 0, 分組們: [{ 名稱: "自選1", 代號們: 舊的 }] };
}
let 自選資料 = 自選讀取();

function 自選儲存() {
  try { localStorage.setItem(自選存檔名, JSON.stringify(自選資料)); } catch {}
}

// 目前分組的代號陣列（照加入的順序）；分頁上的卡片、今日異動、除權息都看這一組
const 自選清單 = () => 自選資料.分組們[自選資料.目前].代號們;
// 所有分組合起來（不重複）：星號亮不亮、大分頁按鈕上的檔數看這個
const 自選全部 = () => [...new Set(自選資料.分組們.flatMap((組) => 組.代號們))];
const 是自選 = (代號) => 自選資料.分組們.some((組) => 組.代號們.includes(代號));

// 在第幾組加入或移除一檔，然後把畫面上相關的地方都更新
function 自選切換(代號, 第幾組 = 自選資料.目前) {
  const 組 = 自選資料.分組們[第幾組];
  組.代號們 = 組.代號們.includes(代號) ? 組.代號們.filter((c) => c !== 代號) : [...組.代號們, 代號];
  自選儲存();
  自選更新星號(代號);
  自選畫();
}

// 新增一組，回傳它是第幾組；名稱沒打就叫「自選N」
function 自選新增分組(名稱) {
  if (自選資料.分組們.length >= 自選最多組) { alert(`最多 ${自選最多組} 個分組`); return -1; }
  const 名 = (名稱 || "").trim().slice(0, 自選名稱長度) || `自選${自選資料.分組們.length + 1}`;
  自選資料.分組們.push({ 名稱: 名, 代號們: [] });
  自選儲存();
  return 自選資料.分組們.length - 1;
}

// ===== 2. 個股總覽右上角的星號（stock.js 打開總覽時會呼叫） =====
// 按 ☆ 會跳出小選單，勾選要放進哪幾個分組；只要在任何一組裡，星星就是亮的 ★
function 自選按鈕(代號) {
  return `<span class="star-wrap">${自選星號(代號)}</span>`;
}
function 自選星號(代號) {
  const 有 = 是自選(代號);
  return `<button class="star-btn ${有 ? "on" : ""}" data-star="${代號}" aria-haspopup="true"
            aria-label="選擇自選分組" title="加入／移出自選股">${有 ? "★" : "☆"}</button>`;
}
function 自選更新星號(代號) {
  document.querySelectorAll(`[data-star="${代號}"]`).forEach((按鈕) => {
    按鈕.outerHTML = 自選星號(代號);
  });
}

// 小選單：每組一個勾選框，最下面可以直接新增分組
function 自選選單(代號) {
  const 列們 = 自選資料.分組們.map((組, i) => `
    <label class="star-menu-row">
      <input type="checkbox" data-star-group="${i}" ${組.代號們.includes(代號) ? "checked" : ""}>
      <span>${自選跳脫(組.名稱)}</span><small>${組.代號們.length}</small>
    </label>`).join("");
  return `
    <div class="star-menu" data-star-menu="${代號}">
      <div class="star-menu-title">加到自選分組</div>
      ${列們}
      ${自選資料.分組們.length < 自選最多組 ? `<button class="star-menu-new" data-star-new>＋ 新增分組</button>` : ""}
    </div>`;
}
function 自選關選單() {
  document.querySelectorAll(".star-menu").forEach((選單) => 選單.remove());
}
function 自選開選單(星) {
  const 外框 = 星.closest(".star-wrap");
  const 舊的 = 外框.querySelector(".star-menu");
  自選關選單();
  if (舊的) return;   // 本來就開著：再按一次＝關掉
  外框.insertAdjacentHTML("beforeend", 自選選單(星.dataset.star));
}
// 選單內容變了（勾選、新增）就重畫一次，保持開著
function 自選重畫選單(代號) {
  const 選單 = document.querySelector(`[data-star-menu="${代號}"]`);
  if (選單) 選單.outerHTML = 自選選單(代號);
}

// 用「事件委派」：點到任何 data-star 的按鈕都在這裡處理，不管它是什麼時候畫出來的
document.addEventListener("click", (事件) => {
  const 星 = 事件.target.closest("[data-star]");
  if (星) { 自選開選單(星); return; }
  const 新增 = 事件.target.closest("[data-star-new]");
  if (新增) {
    const 代號 = 新增.closest("[data-star-menu]").dataset.starMenu;
    const 名稱 = prompt("新分組的名稱（例如：半導體、存股）", `自選${自選資料.分組們.length + 1}`);
    if (名稱 === null) return;   // 按了取消
    const 第幾組 = 自選新增分組(名稱);
    if (第幾組 >= 0) 自選切換(代號, 第幾組);   // 新增的分組直接把這檔放進去
    自選重畫選單(代號);
    return;
  }
  // 點到選單以外的地方就關掉選單
  if (!事件.target.closest(".star-menu")) 自選關選單();
});
// 勾選框改變：用 change 事件，鍵盤操作（空白鍵）也有效
document.addEventListener("change", (事件) => {
  const 框 = 事件.target.closest("[data-star-group]");
  if (!框) return;
  const 代號 = 框.closest("[data-star-menu]").dataset.starMenu;
  自選切換(代號, Number(框.dataset.starGroup));
  自選重畫選單(代號);
});

// ===== 3. 自選股分頁 =====
// 排序：「我的順序」＝存起來的順序（可以拖動調整）；「族群」另外處理（分段加標題，見 自選族群分段）
const 自選排序們 = {
  我的順序: null,
  族群: null,
  今日漲幅: (代號) => 證券行情(代號)?.漲幅,
  法人合計: (代號) => 雷達資料.全部[代號]?.[3] ?? ETF全部[代號]?.[12],
};
// 選的排序也記起來，下次打開還是一樣
const 自選排序存檔名 = "自選排序";
let 自選目前排序 = (() => {
  try { const 存的 = localStorage.getItem(自選排序存檔名); if (存的 in 自選排序們) return 存的; } catch {}
  return "我的順序";
})();

// ETF 的卡片：跟個股一樣的版面，第二行寫類型，法人沒有連續天數
function 自選ETF卡片(代號) {
  const [名稱, 類型, , 收盤, , 漲幅, , , , 外資, 投信] = ETF全部[代號];
  const 一個法人 = (名, 值) => `<span>${名} <b class="${色(值)}">${號逗(值)}</b></span>`;
  return `
    <li class="watch-card clickable watch-${色(漲幅) || "flat"}" data-code="${代號}" data-order="${代號}">
      <div class="watch-top">
        ${自選把手()}
        <div>
          <span class="name">${名稱}</span><span class="code">${代號}</span>
          <div class="detail">ETF・${類型}型</div>
        </div>
        <span class="watch-spark" data-spark="${代號}"></span>
        <div class="watch-right">
          <div class="watch-price"><b class="${色(漲幅)}">${逗(收盤)}</b><span class="${色(漲幅)}">${號(漲幅)}%</span></div>
          <button class="watch-remove" data-remove="${代號}" aria-label="移出自選股" title="移出自選股">✕</button>
        </div>
      </div>
      <div class="watch-inst">${一個法人("外資", 外資)}${一個法人("投信", 投信)}</div>
    </li>`;
}

// 一檔股票一張卡片：左邊色帶跟著漲跌變色
function 自選卡片(代號) {
  if (是ETF(代號)) return 自選ETF卡片(代號);
  const 名稱 = 個股名稱[代號];
  const 移除 = `<button class="watch-remove" data-remove="${代號}" aria-label="移出自選股" title="移出自選股">✕</button>`;
  if (!名稱) {
    // 可能下市或改代號了：留著讓使用者自己決定要不要刪
    return `<li class="watch-card" data-order="${代號}">
      <div class="watch-top">${自選把手()}<div><span class="name">${代號}</span></div>${移除}</div>
      <div class="detail">今天沒有這檔股票的資料</div>
    </li>`;
  }
  const 量 = 量能資料.全部[代號];
  const 法人 = 雷達資料.全部[代號];
  const 連 = 連續資料.全部[代號];
  const 族群 = 個股族群[代號];
  const 漲跌 = 量 ? 量[2] : 0;

  const 價格 = 量
    ? `<div class="watch-price"><b class="${色(漲跌)}">${逗(量[0])}</b><span class="${色(漲跌)}">${號(漲跌)}%</span></div>`
    : "";

  // 第二行：外資、投信今天買賣超，加上連續天數
  const 一個法人 = (名, 值, 天數) => {
    if (值 === undefined) return "";
    const 連續 = Math.abs(天數) >= 2 ? `<small>連${天數 > 0 ? "買" : "賣"}${Math.abs(天數)}天</small>` : "";
    return `<span>${名} <b class="${色(值)}">${號逗(值)}</b>${連續}</span>`;
  };
  const 法人行 = 法人
    ? `<div class="watch-inst">${一個法人("外資", 法人[0], 連?.[0] ?? 0)}${一個法人("投信", 法人[1], 連?.[1] ?? 0)}</div>`
    : `<div class="detail">今天沒有法人買賣資料</div>`;

  // 標籤最多顯示 3 個，避免太亂；完整的點開總覽看
  // 嚴重警訊（排雷.js）排最前面，一定會顯示
  const 標籤 = 排雷卡片標籤(代號) + 訊號們(代號).slice(0, 3)
    .map(([文字, 類]) => `<span class="tag ${類}">${文字}</span>`).join("");
  // 資料健檢分數（健檢.js，排在這個檔案後面載入，第一次畫的時候還沒有）
  const 分數 = typeof 健檢卡片分數 === "function" ? 健檢卡片分數(代號) : "";

  return `
    <li class="watch-card clickable watch-${色(漲跌) || "flat"}" data-code="${代號}" data-order="${代號}">
      <div class="watch-top">
        ${自選把手()}
        <div>
          <span class="name">${名稱}</span><span class="code">${代號}</span>
          ${族群 ? `<div class="detail">${族群.名稱}</div>` : ""}
        </div>
        <span class="watch-spark" data-spark="${代號}"></span>
        <div class="watch-right">${價格}${移除}</div>
      </div>
      ${法人行}
      ${標籤 || 分數 ? `<div class="tags">${分數}${標籤}</div>` : ""}
    </li>`;
}

// ===== 3.5 今日異動：把自選股「今天發生的變化」集中成一張卡片 =====
// 跟卡片上的標籤不同：標籤是「現在的狀態」（例如族群前 3 強），這裡只挑「今天才發生、值得注意」的事
// 分數越高越重要，用來決定哪檔排前面、哪個異動先寫
// ETF 的異動比較少：ETF 漲跌通常比個股小，門檻用 3%；加上爆量、法人同步、除權息
function 自選ETF異動們(代號) {
  const 異動 = [];
  const 加 = (文字, 類, 分數) => 異動.push({ 文字, 類, 分數 });
  const [, , , , , 漲幅, 張數, , 倍數, 外資, 投信] = ETF全部[代號];
  if (Math.abs(漲幅) >= 3) 加(`${漲幅 > 0 ? "大漲" : "大跌"} ${Math.abs(漲幅).toFixed(1)}%`, 色(漲幅), 4);
  if (倍數 >= 2 && 張數 >= 1000) 加(`爆量 ${倍數.toFixed(1)} 倍`, "accent", 3);
  if (外資 >= 500 && 投信 >= 500) 加("外資投信同步買超", "up", 2);
  if (外資 <= -500 && 投信 <= -500) 加("外資投信同步賣超", "down", 2);
  個股除權息(代號).filter((筆) => 筆.天數 === 0 || 筆.天數 === 1)
    .forEach((筆) => 加(`${除權息倒數(筆.天數)}除${筆.類型}`, "neutral", 3));
  return 異動.sort((a, b) => b.分數 - a.分數);
}

function 自選異動們(代號) {
  if (是ETF(代號)) return 自選ETF異動們(代號);
  const 異動 = [];
  const 加 = (文字, 類, 分數) => 異動.push({ 文字, 類, 分數 });
  const 量 = 量能資料.全部[代號];
  const 法人 = 雷達資料.全部[代號];
  const 連 = 連續資料.全部[代號];
  const 均 = 均線資料.全部[代號];
  const 融 = 融資資料.全部[代號];
  const 大戶 = 個股大戶[代號];

  // 1. 價格：漲跌停附近、或單日漲跌超過 5%
  if (量) {
    const 漲跌 = 量[2];
    if (Math.abs(漲跌) >= 9.5) 加(漲跌 > 0 ? "漲停附近" : "跌停附近", 色(漲跌), 5);
    else if (Math.abs(漲跌) >= 5) 加(`${漲跌 > 0 ? "大漲" : "大跌"} ${Math.abs(漲跌).toFixed(1)}%`, 色(漲跌), 4);
  }
  // 2. 均線：今天剛站上、剛跌破 20 日線（第 3 個數字 1 / -1 代表今天才發生）
  if (均?.[2] === 1) 加("今天站上 20 日線", "up", 4);
  if (均?.[2] === -1) 加("今天跌破 20 日線", "down", 4);
  // 2.5 收在近 60 日新高、新低（stock.js 的 個股新高、個股新低）
  if (個股新高.has(代號)) 加(`創 ${均線資料.天數} 日新高`, "up", 4);
  if (個股新低.has(代號)) 加(`創 ${均線資料.天數} 日新低`, "down", 4);
  // 3. 成交量：量是 5 日均量的 2 倍以上，而且至少 500 張（太冷門的股票量本來就忽大忽小）
  if (量 && 量[5] >= 2 && 量[3] >= 500) 加(`爆量 ${量[5].toFixed(1)} 倍`, "accent", 3);
  // 4. 法人：今天買賣超排進全市場前 10 名
  法人名次.forEach(({ 欄, 名次 }) => {
    const r = 名次[代號];
    if (r && r.名 <= 10) 加(`${法人名稱[欄]}${r.方向}第 ${r.名} 名`, r.方向 === "買超" ? "up" : "down", 3);
  });
  // 5. 外資、投信「今天剛好連續滿 3 天」：已經連很多天的不算今天的新變化（卡片上本來就會寫「連買N天」）
  if (連) {
    [["外資", 連[0]], ["投信", 連[1]]].forEach(([名, 天數]) => {
      if (Math.abs(天數) === 3) 加(`${名}連${天數 > 0 ? "買" : "賣"}滿 3 天`, 天數 > 0 ? "up" : "down", 2);
    });
  }
  if (法人 && 法人[0] >= 100 && 法人[1] >= 100) 加("外資投信同步買超", "up", 2);
  if (法人 && 法人[0] <= -100 && 法人[1] <= -100) 加("外資投信同步賣超", "down", 2);
  // 6. 融資一天增減超過 5%（融資餘額至少 1,000 張）；黃色，因為融資只是籌碼變化、不代表漲跌
  //    融資資料比其他資料晚公布，日期不是今天就不算「今日」異動
  if (融 && 融資資料.日期 === 雷達資料.日期) {
    const 昨天 = 融[0] - 融[1];
    const 比 = 昨天 > 0 ? (融[1] / 昨天) * 100 : 0;
    if (昨天 >= 1000 && Math.abs(比) >= 5) 加(`融資一天${比 > 0 ? "增" : "減"} ${Math.abs(比).toFixed(0)}%`, "neutral", 2);
  }
  // 6.5 今天、明天要除權息（stock.js 的 個股除權息）
  個股除權息(代號).filter((筆) => 筆.天數 === 0 || 筆.天數 === 1)
    .forEach((筆) => 加(`${除權息倒數(筆.天數)}除${筆.類型}`, "neutral", 3));
  // 7. 大戶持股（每週）變化 0.5 個百分點以上
  if (大戶?.千張變化 >= 0.5) 加(`大戶本週 ${號(大戶.千張變化)}`, "up", 1);
  if (大戶?.千張變化 <= -0.5) 加(`大戶本週 ${號(大戶.千張變化)}`, "down", 1);

  return 異動.sort((a, b) => b.分數 - a.分數);
}

const 自選異動顯示 = 5;   // 先顯示最重要的 5 檔，其他的點開再看

function 自選異動一列({ 代號, 異動 }) {
  const 行情 = 證券行情(代號);
  // 左邊色帶：紅色異動多就紅、綠色多就綠，一樣多就灰
  const 多 = 異動.filter((x) => x.類 === "up").length - 異動.filter((x) => x.類 === "down").length;
  // 最重要的第一個標籤加強（strong：底色深一點、粗體），掃一眼就看到重點
  const 標籤 = 異動.slice(0, 4).map((x, i) => `<span class="tag ${x.類}${i === 0 ? " strong" : ""}">${x.文字}</span>`).join("");
  return `
    <li class="watch-alert-row clickable watch-alert-${色(多) || "flat"}" data-code="${代號}">
      <div class="watch-alert-name">
        <span class="name">${證券名稱(代號)}</span><span class="code">${代號}</span>
        ${行情 ? `<span class="watch-alert-change ${色(行情.漲幅)}">${號(行情.漲幅)}%</span>` : ""}
      </div>
      <div class="watch-alert-tags">${標籤}</div>
    </li>`;
}

function 自選畫異動() {
  const 區 = document.getElementById("watch-alert");
  const 有資料 = 自選清單().filter((c) => 證券名稱(c));
  if (!有資料.length) { 區.hidden = true; return; }

  // 有異動的才列出來，最重要的那個異動分數高的排前面；同分再比異動個數
  const 名單 = 有資料
    .map((代號) => ({ 代號, 異動: 自選異動們(代號) }))
    .filter((x) => x.異動.length)
    .sort((a, b) => b.異動[0].分數 - a.異動[0].分數 || b.異動.length - a.異動.length);

  const 句子 = 名單.length
    ? `你的 ${有資料.length} 檔自選股，今天有 <b>${名單.length}</b> 檔出現異動`
    : `你的 ${有資料.length} 檔自選股今天都沒有明顯異動`;
  const 前面 = 名單.slice(0, 自選異動顯示).map(自選異動一列).join("");
  const 後面 = 名單.slice(自選異動顯示);
  const 更多 = 後面.length
    ? `<details class="watch-alert-more">
         <summary>還有 ${後面.length} 檔有異動</summary>
         <ol class="watch-alert-list">${後面.map(自選異動一列).join("")}</ol>
       </details>`
    : "";

  區.innerHTML = `
    <div class="board-head">
      <h2>今日異動</h2>
      <span class="market-date">${雷達資料.日期}</span>
    </div>
    <p class="watch-alert-text">${句子}</p>
    ${前面 ? `<ol class="watch-alert-list">${前面}</ol>` : ""}
    ${更多}`;
  區.hidden = false;
}

// ===== 3.6 除權息行事曆 =====
// 上面列自選股的（過去 7 天到之後），下面「全市場」點開才看，避免太亂
function 自選除權息一列({ 代號, 筆 }) {
  const 過了 = 筆.天數 < 0;
  const 倒數 = 除權息倒數(筆.天數);
  return `
    <li class="dividend-row clickable ${過了 ? "past" : 筆.天數 <= 1 ? "soon" : ""}" data-code="${代號}">
      <div class="dividend-date"><b>${短日期(筆.日期)}</b><small>${倒數}</small></div>
      <div class="dividend-main">
        <span class="name">${證券名稱(代號) || 代號}</span><span class="code">${代號}</span>
        <span class="tag neutral">除${筆.類型}</span>
        <div class="detail">${除權息內容(筆, 代號)}</div>
      </div>
    </li>`;
}

// 把一串代號的除權息攤平成一筆一列，照日期排；要不要包含已經除過的由 含過去 決定
function 自選除權息清單(代號們, 含過去) {
  return 代號們
    .flatMap((代號) => 個股除權息(代號).map((筆) => ({ 代號, 筆 })))
    .filter(({ 筆 }) => 含過去 || 筆.天數 >= 0)
    .sort((a, b) => a.筆.日期.localeCompare(b.筆.日期));
}

function 自選畫除權息() {
  const 區 = document.getElementById("watch-dividend");
  const 這組 = 自選清單();
  const 我的 = 自選除權息清單(這組, true);
  const 全市場 = 自選除權息清單(Object.keys(除權息資料.全部), false).filter(({ 代號 }) => !這組.includes(代號));

  const 句子 = !這組.length
    ? "加入自選股後，這裡會列出它們接下來要除權息的日子。"
    : 我的.length
      ? `你的自選股有 <b>${我的.length}</b> 筆除權息（含最近 7 天剛除過的）`
      : "你的自選股最近沒有要除權息。";
  區.innerHTML = `
    <div class="board-head">
      <h2>除權息行事曆</h2>
      <span class="market-date">更新 ${除權息資料.日期}</span>
    </div>
    <p class="watch-alert-text">${句子}</p>
    ${我的.length ? `<ol class="dividend-list">${我的.map(自選除權息一列).join("")}</ol>` : ""}
    ${全市場.length ? `
      <details class="watch-alert-more">
        <summary>全市場接下來要除權息的還有 ${全市場.length} 筆</summary>
        <ol class="dividend-list">${全市場.map(自選除權息一列).join("")}</ol>
      </details>` : ""}
    <p class="ov-hint">除息＝發現金股利，那天股價會先扣掉股利；除權＝配股票或辦現金增資，股價也會依比例調整。預告表通常只公布接下來 1～3 週。</p>`;
}

function 自選畫() {
  const 這組 = 自選清單();
  自選畫分組();
  自選畫異動();
  自選畫除權息();
  if (typeof 總覽畫 === "function") 總覽畫();   // 總覽首頁的自選股異動、除權息
  // 大分頁按鈕上顯示檔數（所有分組合起來、不重複）
  const 分頁按鈕 = document.querySelector('#sections [data-section="watch"]');
  const 總數 = 自選全部().length;
  if (分頁按鈕) 分頁按鈕.textContent = 總數 ? `自選股 (${總數})` : "自選股";

  document.getElementById("watch-sort").hidden = 這組.length < 2;
  document.querySelectorAll("#watch-sort button").forEach((按鈕) => {
    按鈕.classList.toggle("active", 按鈕.dataset.sort === 自選目前排序);
  });

  const 清單 = document.getElementById("watch-list");
  if (!這組.length) {
    清單.innerHTML = `
      <li class="watch-empty">
        <b>「${自選跳脫(自選資料.分組們[自選資料.目前].名稱)}」還沒有股票</b>
        <p>用上方的搜尋框找一檔股票或 ETF，在總覽右上角按 <span class="star-demo">☆</span>，勾選這個分組就會加進來。</p>
        <p class="detail">清單只存在這個瀏覽器裡，換電腦或清除瀏覽資料就會不見。</p>
      </li>`;
    return;
  }

  自選畫排序提示();
  // 「我的順序」才能拖動：清單加上 can-drag，CSS 才顯示把手
  清單.classList.toggle("can-drag", 自選目前排序 === "我的順序" && 這組.length >= 2);

  if (自選目前排序 === "族群") {
    // 每個族群一段：標題（跨整排）＋那個族群的卡片
    清單.innerHTML = 自選族群分段(這組).map(({ 名稱, 代號們, 族群 }) => `
      <li class="watch-sector-head">
        <b>${自選跳脫(名稱)}</b><small>${代號們.length} 檔</small>
        ${族群 ? `<small>族群今日 <span class="${色(族群.今日漲幅)}">${號(族群.今日漲幅)}%</span></small>` : ""}
      </li>
      ${代號們.map(自選卡片).join("")}`).join("");
  } else {
    // 排序：複製一份再排，不動到存起來的「我的順序」；沒資料的排最後
    const 取值 = 自選排序們[自選目前排序];
    const 順序 = 取值
      ? [...這組].sort((a, b) => {
          const x = 取值(a), y = 取值(b);
          if (x == null) return 1;
          if (y == null) return -1;
          return y - x;
        })
      : 這組;
    清單.innerHTML = 順序.map(自選卡片).join("");
  }
  自選畫迷你();
}

// ===== 3.1 依族群整理 =====
// 把代號們分到各自的族群（族群輪動.py 的產業別）；ETF 一段、查不到族群的放「其他」
// 族群裡檔數多的排前面，一樣多就照族群今天的漲幅；段落裡保留「我的順序」的先後
function 自選族群分段(代號們) {
  const 段們 = new Map();
  代號們.forEach((代號) => {
    const 族群 = 是ETF(代號) ? null : 個股族群[代號];
    const 名稱 = 族群 ? 族群.名稱 : 是ETF(代號) ? "ETF" : "其他";
    if (!段們.has(名稱)) 段們.set(名稱, { 名稱, 族群, 代號們: [] });
    段們.get(名稱).代號們.push(代號);
  });
  const 放最後 = (段) => (段.名稱 === "其他" ? 2 : 段.名稱 === "ETF" ? 1 : 0);
  return [...段們.values()].sort((a, b) =>
    放最後(a) - 放最後(b)
    || b.代號們.length - a.代號們.length
    || (b.族群?.今日漲幅 ?? 0) - (a.族群?.今日漲幅 ?? 0));
}

// 排序按鈕旁邊的一句說明；「依族群」「今日漲幅」「法人合計」可以把現在看到的順序存成我的順序
function 自選畫排序提示() {
  const 區 = document.getElementById("watch-sort-hint");
  const 說明 = {
    我的順序: "按住卡片左邊的 <b>⋮⋮</b> 拖動，就能自己排順序",
    族群: "同一個族群的排在一起",
  }[自選目前排序] || "";
  const 存 = 自選目前排序 !== "我的順序"
    ? `<button class="ghost-btn" data-sort-save>存成我的順序</button>` : "";
  區.innerHTML = `${說明 ? `<span>${說明}</span>` : ""}${存}`;
}

// 把目前畫面上卡片的順序存回這一組（data-order 就是代號）
function 自選存畫面順序() {
  const 順序 = [...document.querySelectorAll("#watch-list [data-order]")].map((卡) => 卡.dataset.order);
  const 組 = 自選資料.分組們[自選資料.目前];
  // 保險：畫面上的跟存的檔數不一樣就不存，避免弄丟股票
  if (順序.length !== 組.代號們.length || !順序.every((c) => 組.代號們.includes(c))) return false;
  組.代號們 = 順序;
  自選儲存();
  return true;
}

document.getElementById("watch-sort-hint").addEventListener("click", (事件) => {
  if (!事件.target.closest("[data-sort-save]")) return;
  const 組 = 自選資料.分組們[自選資料.目前];
  if (!confirm(`把「${組.名稱}」的順序改成現在看到的樣子？之後在「我的順序」還是可以拖動微調。`)) return;
  if (!自選存畫面順序()) return;
  自選目前排序 = "我的順序";
  try { localStorage.setItem(自選排序存檔名, 自選目前排序); } catch {}
  自選畫();
});

// ===== 3.2 拖動排序（只在「我的順序」） =====
// 用 pointer 事件，滑鼠和手機手指都能用；只有按住「把手」才會拖，其他地方照常點開總覽、捲動畫面
// 做法：手指移到哪張卡片上，就把拖的那張插到它前面或後面（畫面直接跟著換位置），放開時存起來
function 自選把手() {
  return `<button class="watch-drag" data-drag aria-label="按住拖動排序" title="按住拖動排序">
    <svg viewBox="0 0 10 16" aria-hidden="true"><circle cx="2.5" cy="3" r="1.4"/><circle cx="7.5" cy="3" r="1.4"/>
    <circle cx="2.5" cy="8" r="1.4"/><circle cx="7.5" cy="8" r="1.4"/><circle cx="2.5" cy="13" r="1.4"/><circle cx="7.5" cy="13" r="1.4"/></svg>
  </button>`;
}

let 自選拖動 = null;   // { 卡片, 指標, 捲動計時, 最後Y }

function 自選拖動到(x, y) {
  const 卡片 = 自選拖動.卡片;
  const 目標 = document.elementFromPoint(x, y)?.closest("#watch-list [data-order]");
  if (!目標 || 目標 === 卡片) return;
  const 全部 = [...卡片.parentNode.children];
  // 目標在拖的這張後面：插到目標後面；在前面：插到目標前面（兩欄排版也適用）
  if (全部.indexOf(目標) > 全部.indexOf(卡片)) 目標.after(卡片);
  else 目標.before(卡片);
}

document.getElementById("watch-list").addEventListener("pointerdown", (事件) => {
  const 把手 = 事件.target.closest("[data-drag]");
  if (!把手 || 自選目前排序 !== "我的順序" || 事件.button > 0) return;
  事件.preventDefault();
  const 卡片 = 把手.closest("[data-order]");
  把手.setPointerCapture(事件.pointerId);   // 手指移出把手也繼續收到移動事件
  卡片.classList.add("dragging");
  自選拖動 = { 卡片, 指標: 事件.pointerId, 最後X: 事件.clientX, 最後Y: 事件.clientY };
  // 拖到畫面上下邊緣時自動捲動（手指不動也會繼續捲）
  自選拖動.捲動計時 = setInterval(() => {
    const { 最後X, 最後Y } = 自選拖動;
    const 邊 = 70;
    const 速度 = 最後Y < 邊 ? -12 : 最後Y > innerHeight - 邊 ? 12 : 0;
    if (!速度) return;
    scrollBy(0, 速度);
    自選拖動到(最後X, 最後Y);
  }, 30);
});

document.getElementById("watch-list").addEventListener("pointermove", (事件) => {
  if (!自選拖動 || 事件.pointerId !== 自選拖動.指標) return;
  自選拖動.最後X = 事件.clientX;
  自選拖動.最後Y = 事件.clientY;
  自選拖動到(事件.clientX, 事件.clientY);
});

function 自選結束拖動(事件) {
  if (!自選拖動 || 事件.pointerId !== 自選拖動.指標) return;
  clearInterval(自選拖動.捲動計時);
  自選拖動.卡片.classList.remove("dragging");
  自選拖動 = null;
  if (自選存畫面順序() && typeof 總覽畫 === "function") 總覽畫();   // 總覽首頁的自選異動也照新順序
}
document.getElementById("watch-list").addEventListener("pointerup", 自選結束拖動);
document.getElementById("watch-list").addEventListener("pointercancel", 自選結束拖動);

// ===== 3.7 分組切換列：自選1｜自選2｜＋，右邊是目前這組的「改名」「刪除」 =====
function 自選畫分組() {
  const 區 = document.getElementById("watch-groups");
  const 按鈕們 = 自選資料.分組們.map((組, i) => `
    <button class="watch-group-btn ${i === 自選資料.目前 ? "active" : ""}" data-group="${i}"
            aria-pressed="${i === 自選資料.目前}">${自選跳脫(組.名稱)}<small>${組.代號們.length}</small></button>`).join("");
  const 加 = 自選資料.分組們.length < 自選最多組
    ? `<button class="watch-group-btn watch-group-add" data-group-add aria-label="新增分組" title="新增分組">＋</button>`
    : "";
  區.innerHTML = `
    <div class="watch-group-tabs">${按鈕們}${加}</div>
    <div class="watch-group-tools">
      <button class="ghost-btn" data-group-rename>改名</button>
      ${自選資料.分組們.length > 1 ? `<button class="ghost-btn" data-group-delete>刪除</button>` : ""}
    </div>`;
}

document.getElementById("watch-groups").addEventListener("click", (事件) => {
  const 切 = 事件.target.closest("[data-group]");
  if (切) {
    自選資料.目前 = Number(切.dataset.group);
    自選儲存();
    自選畫();
    return;
  }
  if (事件.target.closest("[data-group-add]")) {
    const 名稱 = prompt("新分組的名稱（例如：半導體、存股）", `自選${自選資料.分組們.length + 1}`);
    if (名稱 === null) return;
    const 第幾組 = 自選新增分組(名稱);
    if (第幾組 >= 0) { 自選資料.目前 = 第幾組; 自選儲存(); 自選畫(); }
    return;
  }
  const 組 = 自選資料.分組們[自選資料.目前];
  if (事件.target.closest("[data-group-rename]")) {
    const 名稱 = prompt(`把「${組.名稱}」改成（最多 ${自選名稱長度} 個字）`, 組.名稱);
    if (名稱 === null || !名稱.trim()) return;
    組.名稱 = 名稱.trim().slice(0, 自選名稱長度);
    自選儲存();
    自選畫();
    return;
  }
  if (事件.target.closest("[data-group-delete]")) {
    const 問 = 組.代號們.length
      ? `確定刪除「${組.名稱}」？裡面的 ${組.代號們.length} 檔會從這個分組移除（其他分組不受影響）。`
      : `確定刪除「${組.名稱}」？`;
    if (!confirm(問)) return;
    const 被刪的 = 組.代號們;
    自選資料.分組們.splice(自選資料.目前, 1);
    自選資料.目前 = Math.max(0, 自選資料.目前 - 1);
    自選儲存();
    被刪的.forEach(自選更新星號);
    自選畫();
  }
});

// ===== 4. 卡片上的迷你走勢 =====
// 走勢資料比較大（chart.js 的 走勢載入 會在需要時才下載），所以只有「自選股分頁打開時」才去載入
const 自選迷你天數 = 20;

function 自選畫迷你() {
  if (document.getElementById("watch-section").hidden) return;   // 分頁沒打開就先不畫
  if (!document.querySelector("[data-spark]")) return;
  走勢載入()
    .then(() => {
      document.querySelectorAll("[data-spark]").forEach((格子) => {
        格子.innerHTML = 自選迷你圖(格子.dataset.spark);
      });
      自選補健檢分數();
    })
    .catch(() => {});   // 載入失敗就不顯示迷你圖，卡片其他內容照常
}

// 走勢資料載完：卡片上「健檢 …」換成真正的分數（52 週高點、年線算得到了）
function 自選補健檢分數() {
  if (typeof 健檢卡片分數 !== "function") return;
  document.querySelectorAll("#watch-list .watch-card[data-code]").forEach((卡片) => {
    const 舊 = 卡片.querySelector(".watch-score");
    if (舊) 舊.outerHTML = 健檢卡片分數(卡片.dataset.code);
  });
}

// 把最近 20 天的收盤價畫成一條小折線：寬 100、高 32 的座標，實際大小由 CSS 決定
function 自選迷你圖(代號) {
  const 收盤們 = (走勢資料.全部[代號]?.[0] || []).filter((v) => v != null).slice(-自選迷你天數);
  if (收盤們.length < 2) return "";
  const 最高 = Math.max(...收盤們), 最低 = Math.min(...收盤們);
  const 範圍 = 最高 - 最低 || 1;
  const 點們 = 收盤們.map((v, i) => {
    const x = (i / (收盤們.length - 1)) * 100;
    const y = 30 - ((v - 最低) / 範圍) * 28;   // 上下各留 1～2 的空間，線才不會貼邊
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const 漲跌 = (收盤們.at(-1) / 收盤們[0] - 1) * 100;
  const 顏色 = 漲跌 > 0 ? "up" : 漲跌 < 0 ? "down" : "flat";
  const 說明 = `近 ${收盤們.length} 日 ${號(漲跌)}%`;
  // preserveAspectRatio="none"：讓圖可以被拉成任何寬高；non-scaling-stroke：拉伸時線條粗細不變
  return `
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" role="img" aria-label="${說明}">
      <title>${說明}</title>
      <polyline class="spark-${顏色}" points="${點們.join(" ")}" vector-effect="non-scaling-stroke"/>
    </svg>
    <span class="spark-label ${色(漲跌)}">${說明.replace("近 ", "").replace(" 日 ", "日 ")}</span>`;
}

// 切到自選股分頁時才畫迷你圖（分頁.js 比這裡先掛上點擊事件，會先執行，所以這時分頁已經顯示了）
document.querySelector('#sections [data-section="watch"]').addEventListener("click", 自選畫迷你);

// 卡片上的 ✕：移除後不要打開總覽
// stopPropagation 讓點擊事件不再往上傳，stock.js 在 document 上的監聽就收不到
document.getElementById("watch-list").addEventListener("click", (事件) => {
  // 按把手（拖動）也不要打開總覽
  if (事件.target.closest("[data-drag]")) { 事件.stopPropagation(); return; }
  const 移除 = 事件.target.closest("[data-remove]");
  if (!移除) return;
  事件.stopPropagation();
  // 先確認，避免手滑誤刪
  const 代號 = 移除.dataset.remove;
  const 名稱 = 證券名稱(代號) || 代號;
  if (!confirm(`把「${名稱}」移出「${自選資料.分組們[自選資料.目前].名稱}」？`)) return;
  自選切換(代號);
});

document.querySelectorAll("#watch-sort button").forEach((按鈕) => {
  按鈕.onclick = () => {
    自選目前排序 = 按鈕.dataset.sort;
    try { localStorage.setItem(自選排序存檔名, 自選目前排序); } catch {}
    自選畫();
  };
});

// 在別的分頁（例如另一個瀏覽器分頁）改了清單，這裡也跟著更新
window.addEventListener("storage", (事件) => {
  if (事件.key !== 自選存檔名) return;
  自選資料 = 自選讀取();
  自選畫();
});

自選畫();
