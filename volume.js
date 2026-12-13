// 把 data-volume.js 裡的「量能資料」畫成網頁，並處理分頁裡「強弱勢／創新高／新低／量增排行」三個按鈕的切換

// 漲跌停（±10%，四捨五入後 9.5% 以上就算）加一個小標籤，比看數字直覺
function 量能漲跌停(漲幅) {
  if (漲幅 >= 9.5) return `<span class="tag up strong limit-tag">漲停</span>`;
  if (漲幅 <= -9.5) return `<span class="tag down strong limit-tag">跌停</span>`;
  return "";
}

// 產生量能排行的一列；右邊要顯示什麼，由「右邊」這個函式決定
function 量能一列(名次, 股票, 長度, 右邊) {
  return `
    <li class="row clickable" data-code="${股票.代號}">
      <span class="rank">${名次}</span>
      <div>
        <span class="name">${股票.名稱}</span><span class="code">${股票.代號}</span>${量能漲跌停(股票.漲幅)}
        <div class="detail">
          收盤 ${逗(股票.收盤)}
          <span class="${色(股票.漲幅)}">${號(股票.漲幅)}%</span>
          　成交 ${逗(股票.張數)} 張
          　均量 ${逗(股票.均量)} 張
        </div>
        <div class="bar" style="width:${Math.max(4, 長度)}%"></div>
      </div>
      <span class="amount">${右邊(股票)}</span>
    </li>`;
}

// 畫一個量能排行榜
function 畫量能排行(元素id, 清單, 取值, 右邊) {
  const 最大值 = Math.max(0.01, ...清單.map((s) => Math.abs(取值(s))));
  document.getElementById(元素id).innerHTML = 清單
    .map((s, i) => 量能一列(i + 1, s, (Math.abs(取值(s)) / 最大值) * 100, 右邊))
    .join("");
}

function 畫量能() {
  const 條件 = 量能資料.條件;
  document.getElementById("volume-note").textContent =
    `只列入今天成交量 ${逗(條件.最少張數)} 張以上的個股；均量 = 前 ${條件.均量天數} 個交易日的平均成交量。`;

  畫量能排行("strong-list", 量能資料.排行.強勢, (s) => s.漲幅, (s) => `${號(s.漲幅)}%`);
  畫量能排行("weak-list", 量能資料.排行.弱勢, (s) => s.漲幅, (s) => `${號(s.漲幅)}%`);
  畫量能排行("surge-list", 量能資料.排行.量增, (s) => s.倍數, (s) => s.倍數.toFixed(1) + " 倍");
}

畫量能();

// ===== 上面的按鈕：強弱勢／創新高／新低／量增排行，一次只顯示一個畫面 =====
// 每個畫面在 index.html 是一個有 data-volume-view="名稱" 的區塊，按鈕上的字就是那個名稱
let 量能目前畫面 = "強弱勢";
const 量能畫面們 = ["強弱勢", "創新高／新低", "量增排行"]
  // 舊的 data-ma.js 沒有新高資料時，不顯示這個按鈕
  .filter((名稱) => 名稱 !== "創新高／新低" || 均線資料.天數);

function 量能切換(名稱) {
  量能目前畫面 = 名稱;
  document.querySelectorAll("[data-volume-view]").forEach((區塊) => {
    區塊.hidden = 區塊.dataset.volumeView !== 名稱;
  });
  // 「只列入成交量 1,000 張以上」的說明只跟強弱勢、量增排行有關；創新高／新低有自己的說明
  document.getElementById("volume-note").hidden = 名稱 === "創新高／新低";
  document.querySelectorAll("#volume-tabs button").forEach((按鈕) => {
    按鈕.classList.toggle("active", 按鈕.textContent === 名稱);
  });
}

量能畫面們.forEach((名稱) => {
  const 按鈕 = document.createElement("button");
  按鈕.textContent = 名稱;
  按鈕.onclick = () => 量能切換(名稱);
  document.getElementById("volume-tabs").appendChild(按鈕);
});
量能切換(量能目前畫面);
