// 創新高／新低清單：強弱勢量能分頁「創新高／新低」按鈕的畫面（按鈕切換在 volume.js），今天收在近 60 日最高（最低）收盤的股票
// 清單由 走勢圖.py 算好存在 data-ma.js 的「新高」「新低」；這裡配上量能資料的漲幅、成交量畫出來
// 用到 工具.js 的：號、色、逗；stock.js 的：個股名稱、個股族群、個股新高、個股新低（所以要排在 stock.js 後面載入）
// 這個檔案最上層的名字都用「新高」開頭，避免跟其他檔案撞名

const 新高先顯示 = 6;   // 每邊先列 6 檔詳細的，其他的點開才看（精簡清單）

// 把代號們配上今天的行情，排好順序：新高照漲幅由大到小、新低照跌幅由大到小
function 新高整理(代號們, 方向) {
  return [...代號們]
    .filter((代號) => 個股名稱[代號] && 量能資料.全部[代號])
    .map((代號) => {
      const [收盤, , 漲幅, 張數, , 倍數] = 量能資料.全部[代號];
      return { 代號, 名稱: 個股名稱[代號], 收盤, 漲幅, 張數, 倍數, 族群: 個股族群[代號]?.名稱 };
    })
    .sort((a, b) => (b.漲幅 - a.漲幅) * 方向);
}

// 詳細的一列：名次、名稱＋收盤／成交量／族群、右邊漲跌幅
function 新高一列(股票, 名次) {
  const 量增 = 股票.倍數 >= 1.5 ? `（量 ${股票.倍數.toFixed(1)} 倍）` : "";
  return `
    <li class="row clickable" data-code="${股票.代號}">
      <span class="rank">${名次}</span>
      <div>
        <span class="name">${股票.名稱}</span><span class="code">${股票.代號}</span>
        <div class="detail">
          收盤 ${逗(股票.收盤)}　成交 ${逗(股票.張數)} 張${量增}${股票.族群 ? `　${股票.族群}` : ""}
        </div>
      </div>
      <span class="amount ${色(股票.漲幅)}">${號(股票.漲幅)}%</span>
    </li>`;
}

// 精簡清單的一顆：名稱＋漲跌幅，點了一樣打開個股總覽
const 新高小顆 = (股票) => `
  <li class="clickable" data-code="${股票.代號}">
    ${股票.名稱}<span class="code">${股票.代號}</span><b class="${色(股票.漲幅)}">${號(股票.漲幅)}%</b>
  </li>`;

function 新高畫一邊(元素id, 清單, 空的時候) {
  const 前面 = 清單.slice(0, 新高先顯示);
  const 後面 = 清單.slice(新高先顯示);
  document.getElementById(元素id).innerHTML = 清單.length
    ? `<ol>${前面.map((s, i) => 新高一列(s, i + 1)).join("")}</ol>
       ${後面.length ? `
         <details class="high-more">
           <summary>還有 ${後面.length} 檔</summary>
           <ol class="high-chips"></ol>
         </details>` : ""}`
    : `<p class="detail">${空的時候}</p>`;
  // 後面的精簡清單「第一次點開」才畫：幾百檔的清單不用一打開網頁就全部建好
  const 展開 = document.querySelector(`#${元素id} .high-more`);
  if (展開) {
    展開.addEventListener("toggle", () => {
      const 清單區 = 展開.querySelector(".high-chips");
      if (展開.open && !清單區.childElementCount) 清單區.innerHTML = 後面.map(新高小顆).join("");
    });
  }
}

function 新高畫() {
  const 天數 = 均線資料.天數;
  if (!天數) return;   // 舊的 data-ma.js 沒有這些欄位：整塊不顯示
  const 新高們 = 新高整理(個股新高, 1);
  const 新低們 = 新高整理(個股新低, -1);

  document.getElementById("high-title").textContent = `創 ${天數} 日新高（${新高們.length} 檔）`;
  document.getElementById("low-title").textContent = `創 ${天數} 日新低（${新低們.length} 檔）`;
  新高畫一邊("high-list", 新高們, `今天沒有股票收在 ${天數} 日新高`);
  新高畫一邊("low-list", 新低們, `今天沒有股票收在 ${天數} 日新低`);

  // 一句話：新高、新低哪邊多，可以看出今天市場整體偏強還是偏弱
  const 差 = 新高們.length - 新低們.length;
  const 偏向 = Math.abs(差) <= 3 ? "差不多" : 差 > 0 ? "新高比較多，盤面偏強" : "新低比較多，盤面偏弱";
  document.getElementById("high-note").innerHTML =
    `用收盤價比（沒有盤中最高、最低），近 ${天數} 個交易日至少有 ${天數 - 5} 天資料的股票才列入。` +
    `今天新高 <b class="up">${新高們.length}</b> 檔、新低 <b class="down">${新低們.length}</b> 檔，${偏向}。`;
}

新高畫();
