// 大分頁切換：最上面那排「法人籌碼／本週回顧／強弱勢量能…」按鈕
// 按了就只顯示那一頁，其他頁藏起來；標題列的「資料日期」也換成那一頁資料的日期
// 新增分頁時：index.html 加按鈕（data-section）和區塊（id="xxx-section"），再到下面「分頁們」加一行
//
// 這個檔案排在 工具.js 後面、其他程式前面載入：
//   watchlist.js 也在「自選股」按鈕上掛了點擊事件（切過去時畫迷你圖），
//   瀏覽器照「掛上去的先後」執行，這裡先掛，分頁就會先顯示出來，迷你圖才量得到寬度

// 每一頁：要顯示的區塊 id、標題列要顯示哪份資料的日期
const 分頁們 = {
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
};

function 切換分頁(分頁) {
  for (const [名稱, 設定] of Object.entries(分頁們)) {
    document.getElementById(設定.區塊).hidden = 名稱 !== 分頁;
  }
  document.getElementById("date").textContent = 分頁們[分頁].日期;
  document.querySelectorAll("#sections button").forEach((按鈕) => {
    按鈕.classList.toggle("active", 按鈕.dataset.section === 分頁);
  });
}

document.querySelectorAll("#sections button").forEach((按鈕) => {
  按鈕.onclick = () => 切換分頁(按鈕.dataset.section);
});
切換分頁("chips");
