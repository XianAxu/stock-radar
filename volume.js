// 把 data-volume.js 裡的「量能資料」畫成網頁，並處理大分頁的切換

// 漲跌幅加上正負號，例如 9.91 → "+9.91%"
function 百分比(數字) {
  return (數字 > 0 ? "+" : "") + 數字.toFixed(2) + "%";
}

// 產生量能排行的一列；右邊要顯示什麼，由「右邊」這個函式決定
function 量能一列(名次, 股票, 長度, 右邊) {
  const 顏色 = 股票.漲幅 > 0 ? "up" : 股票.漲幅 < 0 ? "down" : "";
  return `
    <li class="row">
      <span class="rank">${名次}</span>
      <div>
        <span class="name">${股票.名稱}</span><span class="code">${股票.代號}</span>
        <div class="detail">
          收盤 ${股票.收盤.toLocaleString("zh-TW")}
          <span class="${顏色}">${百分比(股票.漲幅)}</span>
          　成交 ${股票.張數.toLocaleString("zh-TW")} 張
          　均量 ${股票.均量.toLocaleString("zh-TW")} 張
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
    `只列入今天成交量 ${條件.最少張數.toLocaleString("zh-TW")} 張以上的個股；均量 = 前 ${條件.均量天數} 個交易日的平均成交量。`;

  畫量能排行("strong-list", 量能資料.排行.強勢, (s) => s.漲幅, (s) => 百分比(s.漲幅));
  畫量能排行("weak-list", 量能資料.排行.弱勢, (s) => s.漲幅, (s) => 百分比(s.漲幅));
  畫量能排行("surge-list", 量能資料.排行.量增, (s) => s.倍數, (s) => s.倍數.toFixed(1) + " 倍");
}

// ===== 大分頁切換：法人籌碼／強弱勢量能 =====
function 切換分頁(分頁) {
  document.getElementById("chips-section").hidden = 分頁 !== "chips";
  document.getElementById("volume-section").hidden = 分頁 !== "volume";
  document.getElementById("date").textContent =
    分頁 === "chips" ? 雷達資料.日期 : 量能資料.日期;

  document.querySelectorAll("#sections button").forEach((按鈕) => {
    按鈕.classList.toggle("active", 按鈕.dataset.section === 分頁);
  });
}

document.querySelectorAll("#sections button").forEach((按鈕) => {
  按鈕.onclick = () => 切換分頁(按鈕.dataset.section);
});

畫量能();
切換分頁("chips");
