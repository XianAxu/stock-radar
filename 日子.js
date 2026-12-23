// 重要日子（總覽首頁 #home-days）：接下來兩週要注意的日子，同一天的排在一起
//   大家都一樣的：休市日、月營收和季報的公布期限、策略換股日、營收短抱賣出日（日期用規則算，跳過週末和休市日）
//   你的（自選股＋持股）：法說會、除權息（最近 3 天剛除過的也列，免得以為是大跌）
// 用到：休市資料、公司活動資料、策略資料；stock.js 的 除權息今天、除權息差幾天、除權息倒數、除權息內容、證券名稱；
//       watchlist.js 的 自選除權息清單；總覽.js 的 總覽代號們（總覽畫() 會呼叫 日子畫()，自選、持股一改就跟著更新）
// 排在 watchlist.js、持股.js 後面、總覽.js 前面；名字都用「日子」開頭

const 日子看幾天 = 14;
const 日子先列幾天 = 5;      // 先列最近 5 個日子，其他點開看

const 日子休市 = new Set(typeof 休市資料 !== "undefined" ? 休市資料.日期們 : []);
const 日子加 = (日期, 天) => new Date(Date.parse(日期 + "T00:00:00Z") + 天 * 86400000).toISOString().slice(0, 10);
const 日子週末 = (日期) => [0, 6].includes(new Date(日期 + "T00:00:00Z").getUTCDay());
const 日子開盤 = (日期) => !日子週末(日期) && !日子休市.has(日期);
// 這天（含）以後第一個有開盤的日子
function 日子下個開盤(日期) {
  while (!日子開盤(日期)) 日期 = 日子加(日期, 1);
  return 日期;
}
// 從某天往後數第 n 個交易日（那天自己不算）
function 日子往後(日期, n) {
  for (let k = 0; k < n; k++) 日期 = 日子下個開盤(日子加(日期, 1));
  return 日期;
}

// 季報、年報的公布期限（一般公司；金融業有些不一樣）
const 日子財報 = { "03-31": "去年的年報", "05-15": "第 1 季季報", "08-14": "第 2 季季報", "11-14": "第 3 季季報" };

// 大家都一樣的日子：從今天開始一天一天看 → [{日期, 類, 標, 名, 說明, 前往}]
function 日子共同() {
  const 件們 = [];
  const 加 = (日期, 類, 標, 名, 說明, 前往) => 件們.push({ 日期, 類, 標, 名, 說明, 前往 });
  const 策略們 = typeof 策略資料 !== "undefined" ? 策略資料.策略們 : [];
  const 換股的 = (換股) => 策略們.filter((x) => x.換股 === 換股).map((x) => x.名稱);
  let 休到 = "";                                   // 連續休市（春節）只在第一天寫一次
  for (let k = 0; k <= 日子看幾天; k++) {
    const 日 = 日子加(除權息今天, k);
    const 月 = 日.slice(0, 8), 號數 = 日.slice(5);
    if (!日子週末(日) && 日子休市.has(日) && 日 > 休到) {
      const 開 = 日子下個開盤(日);
      休到 = 日子加(開, -1);
      加(日, "info", "休市", "股市不開盤", `${短日期(開)} 恢復交易`);
    }
    if (日 === 日子下個開盤(月 + "01") && 換股的("月初").length) {
      加(日, "accent", "換股", 換股的("月初").join("、"), "傍晚資料更新後看新名單", "strategy");
    }
    if (日 === 日子下個開盤(月 + "11") && 換股的("11號").length) {
      加(日, "accent", "換股", 換股的("11號").join("、"), "傍晚資料更新後看新名單", "strategy");
    }
    if (日.endsWith("-10")) {
      const 上月 = Number(日.slice(5, 7)) - 1 || 12;
      加(日, "info", "營收", `${上月} 月營收公布期限`, 日子開盤(日) ? "上市櫃公司最晚這天公布" : `遇到假日，有些公司可能 ${月日(日子下個開盤(日))} 才公布`);
    }
    if (日子財報[號數]) 加(日, "info", "財報", `${日子財報[號數]}公布期限`, "一般公司的期限，金融業有些不同");
  }
  策略們.filter((x) => x.抱 && x.上次換股 && !x.上次換股.賣出).forEach((x) => {
    const 日 = 日子往後(x.上次換股.日期, x.抱);
    if (日 >= 除權息今天) 加(日, "accent", "賣出", x.名稱, `${月日(x.上次換股.日期)} 買的抱滿 ${x.抱} 個交易日，模擬收盤全部賣掉`, "strategy");
  });
  return 件們;
}

// 自選股＋持股的法說會、除權息
function 日子我的(代號們) {
  const 法說 = typeof 公司活動資料 !== "undefined" ? 公司活動資料.法說會 : {};
  const 到 = 日子加(除權息今天, 日子看幾天);
  return [
    ...代號們.flatMap((代號) => (法說[代號] || [])
      .filter(([日期]) => 日期 >= 除權息今天 && 日期 <= 到)
      .map(([日期, 時間, 地點]) => ({ 日期, 類: "neutral", 標: "法說會", 名: 證券名稱(代號), 代號, 說明: 跳脫([時間, 地點].filter(Boolean).join("・")) }))),
    // 除權息預告表只有接下來 1～3 週，超過兩週的也列，才不會漏掉
    ...自選除權息清單(代號們, true).filter(({ 筆 }) => 筆.天數 >= -3)
      .map(({ 代號, 筆 }) => ({ 日期: 筆.日期, 類: "neutral", 標: `除${筆.類型}`, 名: 證券名稱(代號), 代號, 說明: 除權息內容(筆, 代號) })),
  ];
}

const 日子一件 = (x) => `
  <div class="day-item${x.代號 || x.前往 ? " clickable" : ""}"${x.代號 ? ` data-code="${x.代號}"` : x.前往 ? ` data-home-go="${x.前往}"` : ""}>
    <span class="tag ${x.類}">${x.標}</span>
    <div><b>${x.名}</b>${x.代號 ? `<span class="code">${x.代號}</span>` : ""}<small>${x.說明}</small></div>
  </div>`;

function 日子一天([日期, 件們]) {
  const 天數 = 除權息差幾天(日期);
  return `
    <li class="day-row ${天數 < 0 ? "past" : 天數 <= 1 ? "soon" : ""}">
      <div class="dividend-date"><b>${短日期(日期)}</b><small>${天數 < 0 ? `${-天數} 天前` : 除權息倒數(天數)}</small></div>
      <div class="day-items">${件們.map(日子一件).join("")}</div>
    </li>`;
}

function 日子畫() {
  const 區 = document.getElementById("home-days");
  const 代號們 = 總覽代號們();
  const 按日 = {};
  [...日子共同(), ...日子我的(代號們)].forEach((x) => (按日[x.日期] ||= []).push(x));
  const 天們 = Object.entries(按日).sort(([a], [b]) => a.localeCompare(b));
  const 前面 = 天們.slice(0, 日子先列幾天), 後面 = 天們.slice(日子先列幾天);
  區.innerHTML = `
    <div class="board-head">
      <h2>重要日子</h2>
      <span class="market-date">接下來兩週</span>
    </div>
    ${天們.length ? `<ol class="day-list">${前面.map(日子一天).join("")}</ol>` : `<p class="home-hint">接下來兩週沒有要特別注意的日子。</p>`}
    ${後面.length ? `
      <details class="watch-alert-more">
        <summary>後面還有 ${後面.length} 個日子</summary>
        <ol class="day-list">${後面.map(日子一天).join("")}</ol>
      </details>` : ""}
    ${代號們.length ? "" : `<p class="home-hint">加了自選股或持股，它們的法說會、除權息也會列在這裡。</p>`}
    <p class="ov-hint">除息那天股價會先扣掉配的錢，不是虧損。換股日照已公布的休市日推算，遇到颱風假會往後延；換股是策略模擬的規則，不是買賣建議。</p>`;
}
