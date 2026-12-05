// 自選股：在個股總覽按 ☆ 加入，在「自選股」分頁集中看
// 清單存在瀏覽器的 localStorage（只存在這台電腦、這個瀏覽器，不用登入）
// 用到 stock.js 的：個股名稱、個股族群、訊號們、號、色、逗
// 這個檔案最上層的名字都用「自選」開頭，避免跟其他檔案撞名

// ===== 1. 讀取、儲存清單 =====
const 自選存檔名 = "自選股";

function 自選讀取() {
  try {
    const 存的 = JSON.parse(localStorage.getItem(自選存檔名));
    // 只留下像股票代號的字串（數字、最後可能一個英文字母），避免怪東西被塞進網頁
    return Array.isArray(存的) ? 存的.filter((c) => typeof c === "string" && /^\d{4,6}[A-Z]?$/.test(c)) : [];
  } catch { return []; }   // 存的東西壞掉了就當作空的
}
let 自選清單 = 自選讀取();   // 代號的陣列，照加入的順序

function 自選儲存() {
  try { localStorage.setItem(自選存檔名, JSON.stringify(自選清單)); } catch {}
}

const 是自選 = (代號) => 自選清單.includes(代號);

// 加入或移除，然後把畫面上相關的地方都更新
function 自選切換(代號) {
  自選清單 = 是自選(代號) ? 自選清單.filter((c) => c !== 代號) : [...自選清單, 代號];
  自選儲存();
  自選更新星號(代號);
  自選畫();
}

// ===== 2. 個股總覽右上角的星號按鈕（stock.js 打開總覽時會呼叫） =====
function 自選按鈕(代號) {
  const 有 = 是自選(代號);
  return `<button class="star-btn ${有 ? "on" : ""}" data-star="${代號}"
            aria-label="${有 ? "移出自選股" : "加入自選股"}" title="${有 ? "移出自選股" : "加入自選股"}">${有 ? "★" : "☆"}</button>`;
}
function 自選更新星號(代號) {
  document.querySelectorAll(`[data-star="${代號}"]`).forEach((按鈕) => {
    按鈕.outerHTML = 自選按鈕(代號);
  });
}
// 用「事件委派」：點到任何 data-star 的按鈕都在這裡處理，不管它是什麼時候畫出來的
document.addEventListener("click", (事件) => {
  const 星 = 事件.target.closest("[data-star]");
  if (星) 自選切換(星.dataset.star);
});

// ===== 3. 自選股分頁 =====
const 自選排序們 = {
  加入順序: null,
  今日漲幅: (代號) => 量能資料.全部[代號]?.[2],
  法人合計: (代號) => 雷達資料.全部[代號]?.[3],
};
let 自選目前排序 = "加入順序";

// 一檔股票一張卡片：左邊色帶跟著漲跌變色
function 自選卡片(代號) {
  const 名稱 = 個股名稱[代號];
  const 移除 = `<button class="watch-remove" data-remove="${代號}" aria-label="移出自選股" title="移出自選股">✕</button>`;
  if (!名稱) {
    // 可能下市或改代號了：留著讓使用者自己決定要不要刪
    return `<li class="watch-card">
      <div class="watch-top"><div><span class="name">${代號}</span></div>${移除}</div>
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
    return `<span>${名} <b class="${色(值)}">${值 > 0 ? "+" : ""}${逗(值)}</b>${連續}</span>`;
  };
  const 法人行 = 法人
    ? `<div class="watch-inst">${一個法人("外資", 法人[0], 連?.[0] ?? 0)}${一個法人("投信", 法人[1], 連?.[1] ?? 0)}</div>`
    : `<div class="detail">今天沒有法人買賣資料</div>`;

  // 標籤最多顯示 3 個，避免太亂；完整的點開總覽看
  const 標籤 = 訊號們(代號).slice(0, 3)
    .map(([文字, 類]) => `<span class="tag ${類}">${文字}</span>`).join("");

  return `
    <li class="watch-card clickable watch-${色(漲跌) || "flat"}" data-code="${代號}">
      <div class="watch-top">
        <div>
          <span class="name">${名稱}</span><span class="code">${代號}</span>
          ${族群 ? `<div class="detail">${族群.名稱}</div>` : ""}
        </div>
        <span class="watch-spark" data-spark="${代號}"></span>
        <div class="watch-right">${價格}${移除}</div>
      </div>
      ${法人行}
      ${標籤 ? `<div class="tags">${標籤}</div>` : ""}
    </li>`;
}

function 自選畫() {
  // 大分頁按鈕上顯示檔數
  const 分頁按鈕 = document.querySelector('#sections [data-section="watch"]');
  if (分頁按鈕) 分頁按鈕.textContent = 自選清單.length ? `自選股 (${自選清單.length})` : "自選股";

  document.getElementById("watch-sort").hidden = 自選清單.length < 2;
  document.querySelectorAll("#watch-sort button").forEach((按鈕) => {
    按鈕.classList.toggle("active", 按鈕.dataset.sort === 自選目前排序);
  });

  const 清單 = document.getElementById("watch-list");
  if (!自選清單.length) {
    清單.innerHTML = `
      <li class="watch-empty">
        <b>還沒有自選股</b>
        <p>用上方的搜尋框找一檔股票，在個股總覽右上角按 <span class="star-demo">☆</span> 就會加進來。</p>
        <p class="detail">清單只存在這個瀏覽器裡，換電腦或清除瀏覽資料就會不見。</p>
      </li>`;
    return;
  }

  // 排序：複製一份再排，不動到原本「加入順序」的清單；沒資料的排最後
  const 取值 = 自選排序們[自選目前排序];
  const 順序 = 取值
    ? [...自選清單].sort((a, b) => {
        const x = 取值(a), y = 取值(b);
        if (x == null) return 1;
        if (y == null) return -1;
        return y - x;
      })
    : 自選清單;
  清單.innerHTML = 順序.map(自選卡片).join("");
  自選畫迷你();
}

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
    })
    .catch(() => {});   // 載入失敗就不顯示迷你圖，卡片其他內容照常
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

// 切到自選股分頁時才畫迷你圖（sector.js 用 onclick 切換分頁，會比這裡先執行，所以這時分頁已經顯示了）
document.querySelector('#sections [data-section="watch"]').addEventListener("click", 自選畫迷你);

// 卡片上的 ✕：移除後不要打開總覽
// stopPropagation 讓點擊事件不再往上傳，stock.js 在 document 上的監聽就收不到
document.getElementById("watch-list").addEventListener("click", (事件) => {
  const 移除 = 事件.target.closest("[data-remove]");
  if (!移除) return;
  事件.stopPropagation();
  自選切換(移除.dataset.remove);
});

document.querySelectorAll("#watch-sort button").forEach((按鈕) => {
  按鈕.onclick = () => {
    自選目前排序 = 按鈕.dataset.sort;
    自選畫();
  };
});

// 在別的分頁（例如另一個瀏覽器分頁）改了清單，這裡也跟著更新
window.addEventListener("storage", (事件) => {
  if (事件.key !== 自選存檔名) return;
  自選清單 = 自選讀取();
  自選畫();
});

自選畫();
