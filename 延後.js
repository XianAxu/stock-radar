// 延後載入：首頁用不到的大檔案，等網頁畫好以後才在背景下載，首頁就會比較快出現
//   data-news.js（重大訊息）、data-finance-trend.js（財報季度趨勢）
// 下載完，把用到它們的地方補畫：個股總覽、持股健檢、自選股分數、選股篩選、資料健康燈號
// 用到 chart.js 的 走勢載入檔案；排在 健檢.js、health.js 後面；名字都用「延後」開頭
const 延後檔案們 = ["data-news.js", "data-finance-trend.js"];

function 延後補畫() {
  健檢畫();
  自選補健檢分數();
  畫結果();   // 選股篩選（filter.js）
  篩選畫組合();
  延後補總覽();
  健康更新(true);
}

// 個股總覽剛好開著：把「載入中」的區塊、健檢分數換成真的
function 延後補總覽() {
  const 訊 = document.getElementById("ov-news"), 趨 = document.getElementById("ov-trend"), 健 = document.getElementById("ov-checkup");
  if (訊) 摺疊換內容(訊, 區塊重大訊息(訊.dataset.for));
  if (趨) 摺疊換內容(趨, 補充區塊趨勢(趨.dataset.for));
  摺疊補重點();
  if (健) {
    const 開著 = 健.querySelector("details")?.open;
    健.outerHTML = 健檢總覽區塊(健.dataset.for);
    if (開著) document.querySelector("#ov-checkup details").open = true;
  }
}

function 延後開始() {
  // 一個失敗不影響另一個；失敗的在健康檢查會顯示「沒有資料」
  Promise.all(延後檔案們.map((檔) => 走勢載入檔案(檔).catch(() => {}))).then(() => {
    延後好了 = true;
    延後補畫();
  });
}
if (document.readyState === "complete") 延後開始();
else window.addEventListener("load", 延後開始);
