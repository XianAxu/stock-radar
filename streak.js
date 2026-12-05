// 法人連續買賣超：買超、賣超兩格右上角的按鈕，可以把那一格切換成「連續買（賣）超」排行
// 再按一次同一個按鈕，就切回原本的今日排行

// 每一格目前顯示什麼：null = 今日排行，或「投信連買」等連續排行
const 格子模式 = { buy: null, sell: null };
const 原本標題 = { buy: "買超排行", sell: "賣超排行" };

// 天數剛好等於回看天數，代表可能更久，顯示成「20+ 天」
function 天數文字(天數) {
  return 天數 >= 連續資料.回看天數 ? `${天數}+ 天` : `${天數} 天`;
}

function 連續一列(名次, s, 最多天) {
  const 名稱 = 個股名稱[s.代號] || s.代號;
  const 號 = (n) => (n > 0 ? "+" : "") + n.toLocaleString("zh-TW");
  return `
    <li class="row clickable" data-code="${s.代號}">
      <span class="rank">${名次}</span>
      <div>
        <span class="name">${名稱}</span><span class="code">${s.代號}</span>
        <div class="detail">累計 ${號(s.累計)} 張・今日 ${號(s.今日)} 張</div>
        <div class="bar" style="width:${Math.max(4, (s.天數 / 最多天) * 100)}%"></div>
      </div>
      <span class="amount">${天數文字(s.天數)}</span>
    </li>`;
}

// 把有設定連續模式的格子，換成連續排行（app.js 每次重畫完都會呼叫這個）
function 套用連續模式() {
  for (const 格 of ["buy", "sell"]) {
    const 模式 = 格子模式[格];
    document.getElementById(`${格}-title`).textContent = 模式 ? `${模式}排行` : 原本標題[格];
    document.querySelectorAll(`.mini-tabs[data-board="${格}"] button`).forEach((按鈕) => {
      按鈕.classList.toggle("active", 按鈕.dataset.view === 模式);
    });
    if (!模式) continue;

    const 清單 = 連續資料.排行[模式].slice(0, 20);
    const 最多天 = Math.max(1, ...清單.map((s) => s.天數));
    document.getElementById(`${格}-list`).innerHTML = 清單.length
      ? 清單.map((s, i) => 連續一列(i + 1, s, 最多天)).join("")
      : `<p class="note">目前沒有連續 2 天以上的股票。</p>`;
  }
}

document.querySelectorAll(".mini-tabs button").forEach((按鈕) => {
  按鈕.onclick = () => {
    const 格 = 按鈕.closest(".mini-tabs").dataset.board;
    // 按同一個按鈕就切回今日排行，按另一個就換過去
    格子模式[格] = 格子模式[格] === 按鈕.dataset.view ? null : 按鈕.dataset.view;
    重畫();   // 先讓 app.js 畫回今日排行，再套用連續模式
  };
});

document.getElementById("streak-note").textContent =
  `買超、賣超右上角的按鈕可以切換成「連續買（賣）超」排行，再按一次切回今日排行。連續天數從 ${連續資料.日期} 往回數，天數一樣時比累計張數；目前回看 ${連續資料.回看天數} 個交易日，所以最多顯示到「${連續資料.回看天數}+ 天」。`;
