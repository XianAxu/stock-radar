// 大分頁切換：最上面那排「法人籌碼／本週回顧／強弱勢量能…」按鈕
// 按了就只顯示那一頁，其他頁藏起來；標題列的「資料日期」也換成那一頁資料的日期
// 新增分頁時：index.html 加按鈕（data-section）和區塊（id="xxx-section"），再到下面「分頁們」加一行
//
// 這個檔案排在 工具.js 後面、其他程式前面載入：
//   watchlist.js 也在「自選股」按鈕上掛了點擊事件（切過去時畫迷你圖），
//   瀏覽器照「掛上去的先後」執行，這裡先掛，分頁就會先顯示出來，迷你圖才量得到寬度

// 每一頁：要顯示的區塊 id、標題列要顯示哪份資料的日期
const 分頁們 = {
  home: { 區塊: "home-section", 日期: 量能資料.日期 },
  chips: { 區塊: "chips-section", 日期: 雷達資料.日期 },
  week: { 區塊: "week-section", 日期: 週資料.日期 },
  volume: { 區塊: "volume-section", 日期: 量能資料.日期 },
  sector: { 區塊: "sector-section", 日期: 族群資料.日期 },
  holders: { 區塊: "holders-section", 日期: 大戶資料.日期 },
  filter: { 區塊: "filter-section", 日期: 量能資料.日期 },
  strategy: { 區塊: "strategy-section", 日期: 策略資料.日期 },
  etf: { 區塊: "etf-section", 日期: ETF資料.日期 },
  watch: { 區塊: "watch-section", 日期: 量能資料.日期 },
  hold: { 區塊: "hold-section", 日期: 量能資料.日期 },
  dca: { 區塊: "dca-section", 日期: 量能資料.日期 },
};

const 分頁列 = document.getElementById("sections");

// 手機上分頁放不下、要左右滑：左邊（右邊）還有沒露出來的分頁，就在那一邊加淡出效果（style.css 的 .more-left／.more-right）
function 分頁列淡出() {
  const 還能往右 = 分頁列.scrollWidth - 分頁列.clientWidth - 分頁列.scrollLeft;
  分頁列.classList.toggle("more-left", 分頁列.scrollLeft > 2);
  分頁列.classList.toggle("more-right", 還能往右 > 2);
}

// 目前分頁記在網址最後面（例如 …/#hold），重新整理、加到書籤都會回到那一頁；總覽就不加
//   打開網頁時先記下來，等所有程式載入完，返回.js 再切過去（第一次「切換分頁("home")」會把網址清掉）
const 分頁一開始 = Object.hasOwn(分頁們, location.hash.slice(1)) ? location.hash.slice(1) : "home";

// replaceState＝改網址但不多一筆瀏覽紀錄，按返回鍵才不會一頁一頁倒退
function 分頁記網址(分頁) {
  history.replaceState(history.state, "", location.pathname + location.search + (分頁 === "home" ? "" : `#${分頁}`));
}

function 切換分頁(分頁) {
  for (const [名稱, 設定] of Object.entries(分頁們)) {
    document.getElementById(設定.區塊).hidden = 名稱 !== 分頁;
  }
  document.getElementById("date").textContent = 分頁們[分頁].日期;
  分頁記網址(分頁);
  let 選中 = null;
  document.querySelectorAll("#sections button").forEach((按鈕) => {
    按鈕.classList.toggle("active", 按鈕.dataset.section === 分頁);
    if (按鈕.dataset.section === 分頁) 選中 = 按鈕;
  });

  // 把選中的分頁捲到分頁列中間（手機上點了靠邊的分頁，旁邊的分頁也會跟著露出來）
  //   分頁列是 sticky（有定位），所以按鈕的 offsetLeft 就是它在分頁列裡的位置
  if (typeof 底部列標目前 === "function") 底部列標目前(分頁);   // 手機最下面那排（底部列.js）跟著換
  分頁列.scrollTo({ left: 選中.offsetLeft - (分頁列.clientWidth - 選中.offsetWidth) / 2, behavior: "smooth" });
}

document.querySelectorAll("#sections button").forEach((按鈕) => {
  按鈕.onclick = () => {
    切換分頁(按鈕.dataset.section);
    // 分頁列黏在頂端時（已經往下捲了），換頁後跳回新分頁的開頭，不然會停在新分頁的中間
    const 開頭 = document.querySelector("main").getBoundingClientRect().top + window.scrollY;
    if (window.scrollY > 開頭) window.scrollTo({ top: 開頭 });
  };
});
分頁列.addEventListener("scroll", 分頁列淡出, { passive: true });
window.addEventListener("resize", 分頁列淡出);
切換分頁("home");
分頁列淡出();
