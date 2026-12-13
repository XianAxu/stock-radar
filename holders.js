// 大戶持股分頁：分類排行、查個股、點開看 15 級籌碼分布

const 有上週 = 大戶資料.上週日期 !== null;
const 顯示筆數 = 30;


// 排行分類：第一週還沒有變化資料，先看「現在的樣子」；之後改看「每週變化」
// 排序：用哪個值排；方向 1 = 大到小，-1 = 小到大；顯示：右邊的數字長怎樣
const 分類們 = 有上週
  ? {
      大戶增加: { 排序: (s) => s.千張變化, 方向: 1, 顯示: (s) => 變化標籤(s.千張變化, "百分點") },
      大戶減少: { 排序: (s) => s.千張變化, 方向: -1, 顯示: (s) => 變化標籤(s.千張變化, "百分點") },
      散戶減少: { 排序: (s) => s.散戶變化, 方向: -1, 顯示: (s) => 變化標籤(s.散戶變化, "百分點", true) },
      股東人數減少: { 排序: (s) => s.人數變化, 方向: -1, 顯示: (s) => 變化標籤(s.人數變化, "%", true) },
    }
  : {
      大戶最集中: { 排序: (s) => s.千張, 方向: 1, 顯示: (s) => 比例標籤(s.千張, "千張大戶") },
      散戶最多: { 排序: (s) => s.散戶, 方向: 1, 顯示: (s) => 比例標籤(s.散戶, "散戶") },
      股東最多: { 排序: (s) => s.人數, 方向: 1, 顯示: (s) => `<b>${逗(s.人數)}</b><small>股東人數</small>` },
    };
let 目前分類 = Object.keys(分類們)[0];

// 右邊數字：變化用紅綠色；「反過來」代表減少才是籌碼集中（散戶、股東人數）
function 變化標籤(值, 單位, 反過來 = false) {
  const 好 = 反過來 ? 值 < 0 : 值 > 0;
  const 色 = 值 === 0 ? "" : 好 ? "up" : "down";
  return `<b class="${色}">${號(值)}</b><small>${單位}</small>`;
}
function 比例標籤(值, 名稱) {
  return `<b>${值.toFixed(2)}%</b><small>${名稱}</small>`;
}

// 一條 100% 的堆疊長條：大戶／中實戶／散戶
// 每一段夠寬（10% 以上）就把百分比直接寫在條裡面，不用再對照下面的小字
function 結構條(s, 粗 = false) {
  const 段 = (類, 值) => `<span class="${類}" style="width:${值}%">${值 >= 10 ? `${Math.round(值)}%` : ""}</span>`;
  return `
    <div class="stack ${粗 ? "thick" : ""}" title="大戶 ${s.千張.toFixed(1)}%・中實戶 ${s.中實.toFixed(1)}%・散戶 ${s.散戶.toFixed(1)}%">
      ${段("big", s.千張)}${段("mid", s.中實)}${段("small", s.散戶)}
    </div>`;
}

// 股東不到 100 人的（例如快下市、全部被收購）比例會大跳動，不放進排行，免得佔走第一名；搜尋還是找得到
const 大戶最少股東 = 100;
// 大戶持股.py 會標「異常」（股東太少或一週人數變一半以上）；舊資料沒有這個欄位就看股東人數
const 大戶異常 = (s) => (s.異常 != null ? s.異常 === 1 : s.人數 < 大戶最少股東);

// 注意：不能取名叫「一列」，app.js 已經有同名的函式，後載入的會把前面的蓋掉
function 大戶一列(名次, s) {
  const 變化 = (值, 反過來) => {
    if (值 === undefined) return "";
    const 好 = 反過來 ? 值 < 0 : 值 > 0;
    return ` <span class="${值 === 0 ? "" : 好 ? "up" : "down"}">${號(值)}</span>`;
  };
  return `
    <li class="holder-row clickable" data-code="${s.代號}">
      <span class="rank">${名次}</span>
      <div class="holder-main">
        <div><span class="name">${s.名稱}</span><span class="code">${s.代號}</span>${大戶異常(s) ? `<span class="tag danger limit-tag" title="股東人數太少或一週變化太大，比例數字可能失真">資料異常</span>` : ""}</div>
        ${結構條(s)}
        <div class="detail">
          大戶 ${s.千張.toFixed(1)}%${變化(s.千張變化)}・散戶 ${s.散戶.toFixed(1)}%${變化(s.散戶變化, true)}・股東 ${逗(s.人數)} 人${s.人數變化 !== undefined ? 變化(s.人數變化, true) + "%" : ""}
        </div>
      </div>
      <span class="holder-value">${分類們[目前分類].顯示(s)}</span>
      <span class="chevron">›</span>
    </li>`;
}

function 畫清單() {
  const 關鍵字 = document.getElementById("holders-search").value.trim();
  let 清單, 標題;

  if (關鍵字) {
    清單 = 大戶資料.股票.filter((s) => s.代號.includes(關鍵字) || s.名稱.includes(關鍵字)).slice(0, 顯示筆數);
    標題 = 清單.length ? `「${關鍵字}」的搜尋結果` : `找不到「${關鍵字}」`;
  } else {
    const 設定 = 分類們[目前分類];
    清單 = 大戶資料.股票.filter((s) => !大戶異常(s)).sort((a, b) => (設定.排序(b) - 設定.排序(a)) * 設定.方向).slice(0, 顯示筆數);
    標題 = `${目前分類}　前 ${顯示筆數} 名`;
  }

  document.getElementById("holders-title").textContent = 標題;
  document.getElementById("holders-list").innerHTML = 清單.map((s, i) => 大戶一列(i + 1, s)).join("");
  document.querySelectorAll("#holders-tabs button").forEach((按鈕) => {
    按鈕.classList.toggle("active", !關鍵字 && 按鈕.textContent === 目前分類);
  });
}

// ===== 15 級籌碼分布圖（點開個股時，在「個股總覽」裡顯示） =====
const 級距名稱 = [
  "1 張以下", "1～5 張", "5～10 張", "10～15 張", "15～20 張", "20～30 張", "30～40 張", "40～50 張",
  "50～100 張", "100～200 張", "200～400 張", "400～600 張", "600～800 張", "800～1,000 張", "1,000 張以上",
];
const 級距群組 = (i) => (i === 14 ? "big" : i >= 8 ? "mid" : "small");   // 第 15 級大戶、9～14 級中實戶、其他散戶

function 分布圖(s) {
  const 最大級距 = Math.max(...s.級距, 0.01);
  const 分布列 = s.級距
    .map((比例, i) => `
      <div class="level-row">
        <span class="level-name">${級距名稱[i]}</span>
        <span class="level-track"><span class="level-fill ${級距群組(i)}" style="width:${(比例 / 最大級距) * 100}%"></span></span>
        <span class="level-value">${比例.toFixed(2)}%</span>
      </div>`)
    .reverse()   // 大戶放最上面
    .join("");
  return `<div class="levels">${分布列}</div>`;
}

// ===== 一開始的設定 =====
if (!有上週) {
  const 提示 = document.getElementById("holders-banner");
  提示.hidden = false;
  提示.textContent = "這是第一週的資料，還沒有上週可以比較。目前先依「現在的持股結構」排行；下週資料進來後，會自動改成「大戶增加、散戶減少」等每週變化排行。";
}
document.getElementById("holders-note").textContent =
  `資料來源：集保結算所股權分散表（${大戶資料.日期}），每週五更新。散戶和股東人數「減少」通常被解讀為籌碼往大戶集中，所以用紅色表示，但這只是一種觀察角度。股東不到 ${大戶最少股東} 人、或一週股東人數變一半以上的股票，數字容易失真，標成「資料異常」、不列入排行（搜尋還是找得到）。`;

Object.keys(分類們).forEach((名稱) => {
  const 按鈕 = document.createElement("button");
  按鈕.textContent = 名稱;
  按鈕.onclick = () => {
    目前分類 = 名稱;
    document.getElementById("holders-search").value = "";
    畫清單();
  };
  document.getElementById("holders-tabs").appendChild(按鈕);
});

// 點清單裡的股票會打開「個股總覽」，由 stock.js 統一處理
document.getElementById("holders-search").addEventListener("input", 畫清單);

畫清單();
