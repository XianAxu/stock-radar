// 把 data.js 裡的「雷達資料」畫成網頁
const 法人們 = ["合計", "外資", "投信", "自營商"];
let 目前法人 = "合計";

// 產生排行榜的一列
function 一列(名次, 股票, 最大值) {
  const 張數 = 股票[目前法人];
  const 長度 = Math.max(4, (Math.abs(張數) / 最大值) * 100);

  // 「合計」頁顯示三個法人各自的張數；其他頁不用
  let 明細 = "";
  if (目前法人 === "合計") {
    明細 = ["外資", "投信", "自營商"]
      .map((名) => {
        const 值 = 股票[名];
        return `${名} <span class="${色(值)}">${號逗(值)}</span>`;
      })
      .join("　");
  }

  return `
    <li class="row clickable" data-code="${股票.代號}">
      <span class="rank">${名次}</span>
      <div>
        <span class="name">${股票.名稱}</span><span class="code">${股票.代號}</span>
        ${明細 ? `<div class="detail">${明細}</div>` : ""}
        <div class="bar" style="width:${長度}%"></div>
      </div>
      <span class="amount">${號逗(張數)}</span>
    </li>`;
}

// 畫一個排行榜（買超或賣超）
function 畫排行(元素id, 清單) {
  const 最大值 = Math.max(1, ...清單.map((s) => Math.abs(s[目前法人])));
  document.getElementById(元素id).innerHTML = 清單
    .map((股票, i) => 一列(i + 1, 股票, 最大值))
    .join("");
}

// 畫上方的摘要卡片
function 畫摘要(買超, 賣超) {
  // 類：card-up（買超，左邊紅色帶）、card-down（賣超，綠色帶）
  const 卡片 = (標題, 內容, 類) =>
    `<div class="card ${類}"><div class="label">${標題}</div><div class="value">${內容}</div></div>`;
  const 加總 = (清單) => 清單.reduce((和, s) => 和 + s[目前法人], 0);

  document.getElementById("summary").innerHTML = [
    卡片(`${目前法人}買超第一`, 買超[0] ? `<span class="up">${買超[0].名稱}</span><small>${號逗(買超[0][目前法人])} 張</small>` : "—", "card-up"),
    卡片(`${目前法人}賣超第一`, 賣超[0] ? `<span class="down">${賣超[0].名稱}</span><small>${號逗(賣超[0][目前法人])} 張</small>` : "—", "card-down"),
    // 合計的「張」跟數字放同一行（用 .unit，手機上不會像 small 一樣換行）
    卡片("買超前 20 名合計", `<span class="up">${號逗(加總(買超))}</span><span class="unit">張</span>`, "card-up"),
    卡片("賣超前 20 名合計", `<span class="down">${號逗(加總(賣超))}</span><span class="unit">張</span>`, "card-down"),
  ].join("");
}

// 切換法人時重畫整個畫面
function 重畫() {
  const 資料 = 雷達資料.排行[目前法人];
  畫摘要(資料.買超, 資料.賣超);
  畫排行("buy-list", 資料.買超);
  畫排行("sell-list", 資料.賣超);

  // 如果買超或賣超那格切換成「連續」排行，換成連續排行（streak.js）
  if (typeof 套用連續模式 === "function") 套用連續模式();

  document.querySelectorAll("#tabs button").forEach((按鈕) => {
    按鈕.classList.toggle("active", 按鈕.textContent === 目前法人);
  });
}

// 排行的「展開全部／收起」：切換 ol 的 folded（CSS 藏第 11 名以後）
document.querySelectorAll(".fold-btn").forEach((按鈕) => {
  按鈕.onclick = () => {
    const 清單 = document.getElementById(按鈕.dataset.fold);
    const 收起 = 清單.classList.toggle("folded");
    按鈕.textContent = 收起 ? "展開全部 ▾" : "收起 ▴";
  };
});

// 一開始：顯示日期、做出切換按鈕、畫第一次
document.getElementById("date").textContent = 雷達資料.日期;
const 按鈕區 = document.getElementById("tabs");
法人們.forEach((法人) => {
  const 按鈕 = document.createElement("button");
  按鈕.textContent = 法人;
  按鈕.onclick = () => {
    目前法人 = 法人;
    重畫();
  };
  按鈕區.appendChild(按鈕);
});
重畫();
