// 選股篩選器：組合多個條件，找出同時符合的股票
// 用 stock.js 建好的索引（個股名稱、個股族群、族群名次、個股大戶）

// ===== 1. 可以篩選的欄位 =====
// 取值：從一檔股票的資料拿出數字；單位：顯示用；位數：小數點後幾位
const 欄位們 = {
  今日漲幅: { 取值: (r) => r.量?.[2], 單位: "%", 位數: 2, 群組: "價格量能" },
  收盤價: { 取值: (r) => r.量?.[0], 單位: "元", 位數: 2, 群組: "價格量能" },
  成交量: { 取值: (r) => r.量?.[3], 單位: "張", 位數: 0, 群組: "價格量能" },
  量增倍數: { 取值: (r) => r.量?.[5], 單位: "倍", 位數: 2, 群組: "價格量能" },
  外資買賣超: { 取值: (r) => r.法人?.[0], 單位: "張", 位數: 0, 群組: "法人" },
  投信買賣超: { 取值: (r) => r.法人?.[1], 單位: "張", 位數: 0, 群組: "法人" },
  自營商買賣超: { 取值: (r) => r.法人?.[2], 單位: "張", 位數: 0, 群組: "法人" },
  三大法人合計: { 取值: (r) => r.法人?.[3], 單位: "張", 位數: 0, 群組: "法人" },
  外資連續天數: { 取值: (r) => r.連?.[0], 單位: "天", 位數: 0, 群組: "法人", 說明: "正數＝連買、負數＝連賣" },
  投信連續天數: { 取值: (r) => r.連?.[1], 單位: "天", 位數: 0, 群組: "法人", 說明: "正數＝連買、負數＝連賣" },
  距5日線: { 取值: (r) => r.均?.[0], 單位: "%", 位數: 2, 群組: "均線", 說明: "收盤比 5 日均線高（低）幾 %；正數＝在均線之上" },
  距20日線: { 取值: (r) => r.均?.[1], 單位: "%", 位數: 2, 群組: "均線", 說明: "收盤比 20 日均線高（低）幾 %；正數＝在均線之上" },
  站上20日線天數: { 取值: (r) => r.均?.[2], 單位: "天", 位數: 0, 群組: "均線", 說明: "連續站上 20 日線幾天；負數＝連續跌破幾天" },
  "60日價格位置": { 取值: (r) => r.均?.[3], 單位: "%", 位數: 1, 群組: "價格位置", 說明: "收盤落在近 60 日最低～最高的哪裡：0＝最低點、100＝最高點（創新高）" },
  距60日高點: { 取值: (r) => r.均?.[4], 單位: "%", 位數: 2, 群組: "價格位置", 說明: "收盤比近 60 日最高收盤低幾 %；0＝就在高點，例如 ≥ -3 是離高點 3% 以內" },
  距60日低點: { 取值: (r) => r.均?.[5], 單位: "%", 位數: 2, 群組: "價格位置", 說明: "收盤比近 60 日最低收盤高幾 %；0＝就在低點，例如 ≤ 5 是離低點 5% 以內" },
  融資餘額: { 取值: (r) => r.融?.[0], 單位: "張", 位數: 0, 群組: "融資融券" },
  融資今日增減: { 取值: (r) => r.融?.[1], 單位: "張", 位數: 0, 群組: "融資融券" },
  融資5日增減: { 取值: (r) => r.融?.[2], 單位: "張", 位數: 0, 群組: "融資融券" },
  融資5日增減比例: { 取值: (r) => (r.融 ? 融資幾日比(r.融) : undefined), 單位: "%", 位數: 2, 群組: "融資融券", 說明: "5 日增減 ÷ 5 日前的餘額" },
  融券餘額: { 取值: (r) => r.融?.[3], 單位: "張", 位數: 0, 群組: "融資融券" },
  融券今日增減: { 取值: (r) => r.融?.[4], 單位: "張", 位數: 0, 群組: "融資融券" },
  券資比: { 取值: (r) => r.融?.[6], 單位: "%", 位數: 2, 群組: "融資融券", 說明: "融券餘額 ÷ 融資餘額" },
  融資使用率: { 取值: (r) => r.融?.[7], 單位: "%", 位數: 2, 群組: "融資融券" },
  族群今日漲幅: { 取值: (r) => r.族群?.今日漲幅, 單位: "%", 位數: 2, 群組: "族群" },
  族群5日漲幅: { 取值: (r) => r.族群?.五日漲幅, 單位: "%", 位數: 2, 群組: "族群" },
  族群資金比重變化: { 取值: (r) => r.族群?.比重變化, 單位: "", 位數: 2, 群組: "族群" },
  族群今日名次: { 取值: (r) => (r.族群 ? 族群名次[r.族群.名稱] : undefined), 單位: "名", 位數: 0, 群組: "族群", 說明: "1 = 最強", 小的好: true },
  千張大戶比例: { 取值: (r) => r.大戶?.千張, 單位: "%", 位數: 2, 群組: "大戶" },
  散戶比例: { 取值: (r) => r.大戶?.散戶, 單位: "%", 位數: 2, 群組: "大戶" },
  股東人數: { 取值: (r) => r.大戶?.人數, 單位: "人", 位數: 0, 群組: "大戶" },
  千張大戶週變化: { 取值: (r) => r.大戶?.千張變化, 單位: "", 位數: 2, 群組: "大戶", 說明: "第二週起才有資料" },
  本益比: { 取值: (r) => r.估?.[0], 單位: "倍", 位數: 2, 群組: "基本面", 說明: "股價 ÷ 近四季每股盈餘；虧損的公司沒有本益比，不會被篩到", 小的好: true },
  殖利率: { 取值: (r) => r.估?.[1], 單位: "%", 位數: 2, 群組: "基本面", 說明: "最近一年現金股利 ÷ 股價" },
  股價淨值比: { 取值: (r) => r.估?.[2], 單位: "倍", 位數: 2, 群組: "基本面", 說明: "股價 ÷ 每股淨值；小於 1 代表股價比帳面價值還低", 小的好: true },
  營收月增率: { 取值: (r) => r.營?.[2], 單位: "%", 位數: 2, 群組: "基本面", 說明: "最新一個月營收比上個月多幾 %" },
  營收年增率: { 取值: (r) => r.營?.[3], 單位: "%", 位數: 2, 群組: "基本面", 說明: "最新一個月營收比去年同月多幾 %" },
  累計營收年增率: { 取值: (r) => r.營?.[4], 單位: "%", 位數: 2, 群組: "基本面", 說明: "今年累計營收比去年同期多幾 %" },
  營收創新高月數: { 取值: (r) => r.營?.[5], 單位: "個月", 位數: 0, 群組: "基本面", 說明: "最新月營收比前面幾個月都高；12＝創一年新高" },
  嚴重警訊數: { 取值: (r) => 排雷嚴重數(r.代號), 單位: "項", 位數: 0, 群組: "排雷", 說明: "全額交割、處置股、近四季虧損、成交量太少、營收大衰退；要篩到有嚴重警訊的，記得關掉上面的「排除」", 小的好: true },
  注意警訊數: { 取值: (r) => 排雷注意數(r.代號), 單位: "項", 位數: 0, 群組: "排雷", 說明: "注意股、營收衰退、趨勢往下、法人連賣、融資暴增、大戶減少、低價股；例如 ≤ 0 只留完全沒警訊的", 小的好: true },
};

// ===== 2. 常用組合 =====
// 原本有 13 組太多了，留下 7 組類型不重複的：籌碼、量價、均線、新高、低檔、價值、營收各一組
// 想加回來或自己新增，照同樣的格式加一行就好：「名稱」: [[欄位, ">=" 或 "<=", 數字], ...]
const 常用組合 = {
  "投信連買＋量增": [["投信連續天數", ">=", 3], ["量增倍數", ">=", 1.5]],
  "爆量上漲": [["量增倍數", ">=", 2], ["今日漲幅", ">=", 3], ["成交量", ">=", 1000]],
  "剛站上月線": [["站上20日線天數", ">=", 1], ["站上20日線天數", "<=", 3], ["成交量", ">=", 500]],
  "創 60 日新高＋量增": [["60日價格位置", ">=", 100], ["量增倍數", ">=", 1.5], ["成交量", ">=", 500]],
  "低檔＋投信買": [["60日價格位置", "<=", 20], ["投信買賣超", ">=", 50]],
  "高殖利率＋低本益比": [["殖利率", ">=", 5], ["本益比", "<=", 15]],
  "營收創一年新高＋年增": [["營收年增率", ">=", 20], ["營收創新高月數", ">=", 12]],
};

// ===== 3. 把每檔股票的四份資料併成一筆 =====
const 全部股票 = Object.keys(個股名稱).map((代號) => ({
  代號,
  名稱: 個股名稱[代號],
  量: 量能資料.全部[代號],
  法人: 雷達資料.全部[代號],
  連: 連續資料.全部[代號],
  融: 融資資料.全部[代號],
  均: 均線資料.全部[代號],
  族群: 個股族群[代號],
  大戶: 個股大戶[代號],
  估: 估值資料.全部[代號],
  營: 營收資料.全部[代號],
}));

// ===== 4. 條件的狀態（記在瀏覽器裡，下次打開還在） =====
let 條件們 = 讀取條件() || [...常用組合["投信連買＋量增"]].map((c) => [...c]);
let 排序欄 = null;
let 排序方向 = -1;
// 排雷開關：沒存過就是打開（只有存了 "否" 才是關的）
let 排除地雷 = localStorage.getItem("篩選排雷") !== "否";

function 讀取條件() {
  try {
    const 存的 = JSON.parse(localStorage.getItem("篩選條件"));
    return Array.isArray(存的) && 存的.every((c) => 欄位們[c[0]]) ? 存的 : null;
  } catch { return null; }
}
function 儲存條件() {
  try { localStorage.setItem("篩選條件", JSON.stringify(條件們)); } catch {}
}

// ===== 5. 畫條件清單 =====
function 欄位選單(目前) {
  const 群組們 = {};
  for (const [名稱, 設定] of Object.entries(欄位們)) (群組們[設定.群組] ??= []).push(名稱);
  return Object.entries(群組們)
    .map(([群組, 名稱們]) => `<optgroup label="${群組}">${名稱們
      .map((n) => `<option ${n === 目前 ? "selected" : ""}>${n}</option>`).join("")}</optgroup>`)
    .join("");
}

function 畫條件() {
  document.getElementById("filter-rules").innerHTML = 條件們.length
    ? 條件們.map(([欄, 比較, 值], i) => {
        const 設定 = 欄位們[欄];
        return `
          <div class="rule" data-index="${i}">
            <select class="rule-field">${欄位選單(欄)}</select>
            <select class="rule-op">
              <option value=">=" ${比較 === ">=" ? "selected" : ""}>≥ 大於等於</option>
              <option value="<=" ${比較 === "<=" ? "selected" : ""}>≤ 小於等於</option>
            </select>
            <input class="rule-value" type="number" step="any" value="${值}">
            <span class="rule-unit">${設定.單位}</span>
            <button class="rule-remove" aria-label="刪除這個條件">✕</button>
            ${設定.說明 ? `<span class="rule-hint">${設定.說明}</span>` : ""}
          </div>`;
      }).join("")
    : `<p class="note">還沒有條件，按「新增條件」或選一個常用組合開始。</p>`;
}

// ===== 6. 篩選並畫結果 =====
function 符合(股票) {
  return 條件們.every(([欄, 比較, 值]) => {
    const 數 = 欄位們[欄].取值(股票);
    if (數 === undefined || 數 === null || Number.isNaN(Number(值))) return false;
    return 比較 === ">=" ? 數 >= Number(值) : 數 <= Number(值);
  });
}

function 格式化值(欄, 數) {
  if (數 === undefined || 數 === null) return "—";
  const 設定 = 欄位們[欄];
  const 文字 = 數.toLocaleString("zh-TW", { minimumFractionDigits: 設定.位數, maximumFractionDigits: 設定.位數 });
  const 有正負 = /漲幅|買賣超|合計|連續|變化|增減|增率|距|站上/.test(欄);
  const 顏色 = 有正負 ? 色(數) : "";
  return `<span class="${顏色}">${有正負 && 數 > 0 ? "+" : ""}${文字}</span>`;
}

function 畫結果() {
  const 全部符合 = 全部股票.filter(符合);
  // 打開排雷開關時，再拿掉有嚴重警訊的（排雷.js）
  const 結果 = 排除地雷 ? 全部符合.filter((s) => 排雷嚴重數(s.代號) === 0) : 全部符合;
  const 排掉 = 全部符合.length - 結果.length;

  // 表格欄位：基本的收盤、漲幅，再加上條件用到的欄位（不重複）
  const 欄們 = [...new Set(["收盤價", "今日漲幅", ...條件們.map((c) => c[0])])];
  if (!排序欄 || !欄們.includes(排序欄)) {
    排序欄 = 條件們[0]?.[0] || "今日漲幅";
    排序方向 = 欄位們[排序欄].小的好 ? 1 : -1;   // 名次這種越小越好的，預設由小到大
  }
  const 取 = 欄位們[排序欄].取值;
  // 排序方向 -1 = 由大到小、1 = 由小到大；沒有資料的永遠排最後
  結果.sort((a, b) => {
    const x = 取(a), y = 取(b);
    if (x == null) return 1;
    if (y == null) return -1;
    return (x - y) * 排序方向;
  });

  const 顯示 = 結果.slice(0, 100);
  document.getElementById("filter-count").innerHTML = 條件們.length
    ? `符合 ${結果.length} 檔${結果.length > 100 ? "（顯示前 100 檔）" : ""}${排掉 ? `<small class="mine-removed">另外 ${排掉} 檔有嚴重警訊，已排除</small>` : ""}`
    : "篩選結果";

  const 表頭 = 欄們
    .map((欄) => `<th data-sort="${欄}" class="sortable ${欄 === 排序欄 ? "sorted" : ""}">${欄}${欄 === 排序欄 ? (排序方向 < 0 ? " ▼" : " ▲") : ""}</th>`)
    .join("");
  const 列 = 顯示
    .map((s) => `
      <tr class="clickable" data-code="${s.代號}">
        <td><span class="name">${s.名稱}</span><span class="code">${s.代號}</span></td>
        ${欄們.map((欄) => `<td>${格式化值(欄, 欄位們[欄].取值(s))}</td>`).join("")}
        <td>${警訊格(s.代號)}</td>
      </tr>`)
    .join("");

  document.getElementById("filter-table").innerHTML = 條件們.length
    ? `<thead><tr><th>股票</th>${表頭}<th>警訊</th></tr></thead><tbody>${列 || `<tr><td colspan="${欄們.length + 2}" class="empty">沒有股票符合全部條件，試著放寬一點。</td></tr>`}</tbody>`
    : "";
}

// 結果表格最右邊的「警訊」欄：有幾項嚴重、幾項注意；滑鼠移上去看是哪些
function 警訊格(代號) {
  const 警訊們 = 排雷警訊們(代號);
  if (!警訊們.length) return `<span class="mine-none">—</span>`;
  const 嚴重 = 警訊們.filter((x) => x.等級 === "嚴重").length;
  const 注意 = 警訊們.length - 嚴重;
  const 提示 = 警訊們.map((x) => `${x.等級}：${x.名稱}`).join("\n");
  return `<span class="mine-count" title="${提示}">${嚴重 ? `<b class="mine-c-severe">嚴重 ${嚴重}</b>` : ""}${注意 ? `<b class="mine-c-warn">注意 ${注意}</b>` : ""}</span>`;
}

function 更新() {
  儲存條件();
  畫條件();
  畫結果();
  document.querySelectorAll("#filter-presets button").forEach((按鈕) => {
    按鈕.classList.toggle("active", JSON.stringify(常用組合[按鈕.textContent]) === JSON.stringify(條件們));
  });
}

// ===== 7. 按鈕和輸入 =====
Object.keys(常用組合).forEach((名稱) => {
  const 按鈕 = document.createElement("button");
  按鈕.textContent = 名稱;
  按鈕.onclick = () => {
    條件們 = 常用組合[名稱].map((c) => [...c]);
    排序欄 = null;
    更新();
  };
  document.getElementById("filter-presets").appendChild(按鈕);
});

const 排雷開關 = document.getElementById("filter-mine");
排雷開關.checked = 排除地雷;
排雷開關.onchange = () => {
  排除地雷 = 排雷開關.checked;
  try { localStorage.setItem("篩選排雷", 排除地雷 ? "是" : "否"); } catch {}
  畫結果();
};

document.getElementById("filter-add").onclick = () => {
  條件們.push(["今日漲幅", ">=", 0]);
  更新();
};
document.getElementById("filter-clear").onclick = () => {
  條件們 = [];
  更新();
};

// 條件有變動時：改欄位要重畫條件（單位會變），改數字只要重畫結果，避免輸入框失去焦點
const 條件區 = document.getElementById("filter-rules");
條件區.addEventListener("change", (事件) => {
  const 列 = 事件.target.closest(".rule");
  if (!列) return;
  const i = Number(列.dataset.index);
  if (事件.target.classList.contains("rule-field")) 條件們[i][0] = 事件.target.value;
  if (事件.target.classList.contains("rule-op")) 條件們[i][1] = 事件.target.value;
  更新();
});
條件區.addEventListener("input", (事件) => {
  if (!事件.target.classList.contains("rule-value")) return;
  const i = Number(事件.target.closest(".rule").dataset.index);
  條件們[i][2] = 事件.target.value === "" ? "" : Number(事件.target.value);
  儲存條件();
  畫結果();
});
條件區.addEventListener("click", (事件) => {
  if (!事件.target.classList.contains("rule-remove")) return;
  條件們.splice(Number(事件.target.closest(".rule").dataset.index), 1);
  更新();
});

// 點表頭排序：點同一欄就反過來
document.getElementById("filter-table").addEventListener("click", (事件) => {
  const 表頭 = 事件.target.closest("[data-sort]");
  if (!表頭) return;
  排序方向 = 排序欄 === 表頭.dataset.sort ? -排序方向 : 欄位們[表頭.dataset.sort].小的好 ? 1 : -1;
  排序欄 = 表頭.dataset.sort;
  畫結果();
});

更新();
