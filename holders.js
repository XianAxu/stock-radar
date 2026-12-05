// 大戶持股分頁：分類排行、查個股、點開看 15 級籌碼分布

const 有上週 = 大戶資料.上週日期 !== null;
const 顯示筆數 = 30;

function 加號(數字, 位數 = 2) {
  return (數字 > 0 ? "+" : "") + 數字.toFixed(位數);
}
const 千分位 = (數字) => 數字.toLocaleString("zh-TW");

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
      股東最多: { 排序: (s) => s.人數, 方向: 1, 顯示: (s) => `<b>${千分位(s.人數)}</b><small>股東人數</small>` },
    };
let 目前分類 = Object.keys(分類們)[0];

// 右邊數字：變化用紅綠色；「反過來」代表減少才是籌碼集中（散戶、股東人數）
function 變化標籤(值, 單位, 反過來 = false) {
  const 好 = 反過來 ? 值 < 0 : 值 > 0;
  const 色 = 值 === 0 ? "" : 好 ? "up" : "down";
  return `<b class="${色}">${加號(值)}</b><small>${單位}</small>`;
}
function 比例標籤(值, 名稱) {
  return `<b>${值.toFixed(2)}%</b><small>${名稱}</small>`;
}

// 一條 100% 的堆疊長條：大戶／中實戶／散戶
function 結構條(s, 粗 = false) {
  return `
    <div class="stack ${粗 ? "thick" : ""}">
      <span class="big" style="width:${s.千張}%"></span>
      <span class="mid" style="width:${s.中實}%"></span>
      <span class="small" style="width:${s.散戶}%"></span>
    </div>`;
}

function 一列(名次, s) {
  const 變化 = (值, 反過來) => {
    if (值 === undefined) return "";
    const 好 = 反過來 ? 值 < 0 : 值 > 0;
    return ` <span class="${值 === 0 ? "" : 好 ? "up" : "down"}">${加號(值)}</span>`;
  };
  return `
    <li class="holder-row clickable" data-code="${s.代號}">
      <span class="rank">${名次}</span>
      <div class="holder-main">
        <div><span class="name">${s.名稱}</span><span class="code">${s.代號}</span></div>
        ${結構條(s)}
        <div class="detail">
          大戶 ${s.千張.toFixed(1)}%${變化(s.千張變化)}・散戶 ${s.散戶.toFixed(1)}%${變化(s.散戶變化, true)}・股東 ${千分位(s.人數)} 人${s.人數變化 !== undefined ? 變化(s.人數變化, true) + "%" : ""}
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
    清單 = [...大戶資料.股票].sort((a, b) => (設定.排序(b) - 設定.排序(a)) * 設定.方向).slice(0, 顯示筆數);
    標題 = `${目前分類}　前 ${顯示筆數} 名`;
  }

  document.getElementById("holders-title").textContent = 標題;
  document.getElementById("holders-list").innerHTML = 清單.map((s, i) => 一列(i + 1, s)).join("");
  document.querySelectorAll("#holders-tabs button").forEach((按鈕) => {
    按鈕.classList.toggle("active", !關鍵字 && 按鈕.textContent === 目前分類);
  });
}

// ===== 點開個股：15 級籌碼分布 =====
const 級距名稱 = [
  "1 張以下", "1～5 張", "5～10 張", "10～15 張", "15～20 張", "20～30 張", "30～40 張", "40～50 張",
  "50～100 張", "100～200 張", "200～400 張", "400～600 張", "600～800 張", "800～1,000 張", "1,000 張以上",
];
const 級距群組 = (i) => (i === 14 ? "big" : i >= 8 ? "mid" : "small");   // 第 15 級大戶、9～14 級中實戶、其他散戶

function 打開個股(代號) {
  const s = 大戶資料.股票.find((x) => x.代號 === 代號);
  if (!s) return;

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

  const 格 = (名稱, 值, 變化, 反過來, 類別) => `
    <div class="${類別}">
      <span>${名稱}</span>
      <b>${值}</b>
      ${變化 !== undefined ? `<em class="${變化 === 0 ? "" : (反過來 ? 變化 < 0 : 變化 > 0) ? "up" : "down"}">${加號(變化)} 週變化</em>` : ""}
    </div>`;

  document.getElementById("holders-detail").innerHTML = `
    <div class="dialog-head">
      <div>
        <div class="dialog-title">${s.名稱} <span class="code">${s.代號}</span></div>
        <div class="tile-sub">集保股權分散　${大戶資料.日期}</div>
      </div>
      <button class="dialog-close" aria-label="關閉">✕</button>
    </div>

    ${結構條(s, true)}
    <div class="holder-stats">
      ${格("千張大戶", s.千張.toFixed(2) + "%", s.千張變化, false, "big")}
      ${格("中實戶", s.中實.toFixed(2) + "%", undefined, false, "mid")}
      ${格("散戶", s.散戶.toFixed(2) + "%", s.散戶變化, true, "small")}
      ${格("股東人數", 千分位(s.人數), s.人數變化, true, "")}
    </div>

    <h3 class="dialog-subtitle">各級持股比例</h3>
    <div class="levels">${分布列}</div>
    ${有上週 ? "" : `<p class="note">下週起會顯示每週變化。</p>`}`;

  const 視窗 = document.getElementById("holders-dialog");
  視窗.showModal();
  視窗.querySelector(".dialog-close").onclick = () => 視窗.close();
}

// ===== 一開始的設定 =====
if (!有上週) {
  const 提示 = document.getElementById("holders-banner");
  提示.hidden = false;
  提示.textContent = "這是第一週的資料，還沒有上週可以比較。目前先依「現在的持股結構」排行；下週資料進來後，會自動改成「大戶增加、散戶減少」等每週變化排行。";
}
document.getElementById("holders-note").textContent =
  `資料來源：集保結算所股權分散表（${大戶資料.日期}），每週五更新。散戶和股東人數「減少」通常被解讀為籌碼往大戶集中，所以用紅色表示，但這只是一種觀察角度。`;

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

document.getElementById("holders-search").addEventListener("input", 畫清單);
document.getElementById("holders-list").addEventListener("click", (事件) => {
  const 目標 = 事件.target.closest("[data-code]");
  if (目標) 打開個股(目標.dataset.code);
});
document.getElementById("holders-dialog").addEventListener("click", (事件) => {
  if (事件.target.id === "holders-dialog") 事件.target.close();
});

畫清單();
