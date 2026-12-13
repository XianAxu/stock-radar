// 總覽（首頁）：每天打開最想知道的事集中在這一頁
//   大盤、美股、今日市場由 taiex.js、美股.js、market.js 畫（區塊放在 #home-section 裡）
//   這個檔案畫：我的持股一行摘要＋停損／目標價提醒、自選股和持股的今日異動、近期除權息
// 用到 watchlist.js 的：自選全部、自選異動們、自選異動一列、自選除權息清單、自選除權息一列
//       持股.js 的：持股清單、持股計算、持股元、持股號元、持股價；分頁.js 的：切換分頁
// 持股.js 的 持股畫()、watchlist.js 的 自選畫() 會呼叫 總覽畫()，所以自選、持股一改，首頁就跟著更新
// 排在 watchlist.js、持股.js 後面；名字都用「總覽」開頭

const 總覽異動顯示 = 6;      // 異動先列 6 檔，其他點開看
const 總覽接近 = 3;          // 離停損、目標價 3% 以內算「接近」

// 自選股（全部分組）＋持股，不重複
const 總覽代號們 = () => [...new Set([...自選全部(), ...持股清單.map((x) => x.代號)])].filter((c) => 證券名稱(c));

// 跳到別的分頁（例如「看持股 ›」）
function 總覽前往(分頁) {
  切換分頁(分頁);
  window.scrollTo({ top: 0 });
}

// ===== 1. 我的持股：一行摘要＋停損／目標價提醒 =====
function 總覽畫持股() {
  const 區 = document.getElementById("home-mine");
  const 算好的 = 持股清單.map(持股計算).filter((x) => x.現價 != null);
  if (!算好的.length) {
    // 還沒有持股也沒有自選股：告訴使用者這頁還能放什麼
    區.innerHTML = 自選全部().length ? "" : `
      <p class="home-empty">在「我的持股」輸入持股、在個股總覽按 ☆ 加自選股，這裡每天會整理它們的損益、異動和除權息。
        <button class="ghost-btn" data-home-go="hold">去新增持股 ›</button></p>`;
    區.hidden = !區.innerHTML;
    return;
  }
  const 加總 = (欄) => 算好的.reduce((s, x) => s + x[欄], 0);
  const 市值 = 加總("市值"), 今日 = 加總("今日損益"), 損益 = 加總("損益"), 成本 = 加總("總成本");
  const 昨天 = 市值 - 今日;
  const 今日率 = 昨天 > 0 ? (今日 / 昨天) * 100 : 0;
  const 報酬率 = 成本 > 0 ? (損益 / 成本) * 100 : 0;

  // 停損、目標價：已經到了 → 醒目標籤；接近（3% 以內）→ 一般標籤
  const 提醒們 = [];
  算好的.forEach((x) => {
    const 名 = 證券名稱(x.代號);
    if (x.停損) {
      const 差 = (x.現價 / x.停損 - 1) * 100;
      if (x.現價 <= x.停損) 提醒們.push({ 分: 3, 代號: x.代號, 文字: `${名} 收 ${持股價(x.現價)}，已跌破你設的停損 ${持股價(x.停損)}`, 類: "down strong" });
      else if (差 <= 總覽接近) 提醒們.push({ 分: 2, 代號: x.代號, 文字: `${名} 離停損 ${持股價(x.停損)} 只剩 ${差.toFixed(1)}%`, 類: "down" });
    }
    if (x.目標) {
      const 差 = (x.目標 / x.現價 - 1) * 100;
      if (x.現價 >= x.目標) 提醒們.push({ 分: 3, 代號: x.代號, 文字: `${名} 收 ${持股價(x.現價)}，已到你設的目標 ${持股價(x.目標)}`, 類: "up strong" });
      else if (差 <= 總覽接近) 提醒們.push({ 分: 2, 代號: x.代號, 文字: `${名} 離目標 ${持股價(x.目標)} 只差 ${差.toFixed(1)}%`, 類: "up" });
    }
  });
  提醒們.sort((a, b) => b.分 - a.分);
  const 沒設 = 算好的.filter((x) => !x.停損 && !x.目標).length;

  區.innerHTML = `
    <div class="home-mine-line">
      <b class="home-mine-title">我的持股</b>
      <span>${算好的.length} 檔・市值 <b>${持股元(市值)}</b></span>
      <span>今日 <b class="${色(今日)}">${持股號元(今日)}</b> <small class="${色(今日率)}">${號(今日率)}%</small></span>
      <span>總損益 <b class="${色(損益)}">${持股號元(損益)}</b> <small class="${色(報酬率)}">${號(報酬率)}%</small></span>
      <button class="ghost-btn home-go" data-home-go="hold">看持股 ›</button>
    </div>
    ${提醒們.length
      ? `<ul class="home-stops">${提醒們.map((p) => `<li class="clickable" data-code="${p.代號}"><span class="tag ${p.類}">${p.文字}</span></li>`).join("")}</ul>`
      : 沒設 === 算好的.length
        ? `<p class="home-hint">可以在「我的持股」幫每檔設停損價、目標價，收盤到了這裡會提醒你。</p>`
        : `<p class="home-hint">設了停損、目標價的持股，今天都還沒碰到。</p>`}`;
  區.hidden = false;
}

// ===== 2. 自選股＋持股的今日異動（規則跟自選股分頁一樣） =====
function 總覽畫異動() {
  const 區 = document.getElementById("home-alert");
  const 代號們 = 總覽代號們();
  if (!代號們.length) { 區.hidden = true; return; }
  const 持有 = new Set(持股清單.map((x) => x.代號));
  const 名單 = 代號們
    .map((代號) => ({ 代號, 異動: 自選異動們(代號) }))
    .filter((x) => x.異動.length)
    .sort((a, b) => b.異動[0].分數 - a.異動[0].分數 || b.異動.length - a.異動.length);
  // 持股的那一列加一個「持股」小字，分得出是自己有買的
  const 一列 = (x) => 自選異動一列(x).replace(
    `<span class="code">${x.代號}</span>`,
    `<span class="code">${x.代號}</span>${持有.has(x.代號) ? `<span class="market-tag">持股</span>` : ""}`);
  const 前面 = 名單.slice(0, 總覽異動顯示).map(一列).join("");
  const 後面 = 名單.slice(總覽異動顯示);
  區.innerHTML = `
    <div class="board-head">
      <h2>自選股・持股今日異動</h2>
      <span class="market-date">${雷達資料.日期}</span>
    </div>
    <p class="watch-alert-text">${名單.length
      ? `你的 ${代號們.length} 檔自選股和持股，今天有 <b>${名單.length}</b> 檔出現異動`
      : `你的 ${代號們.length} 檔自選股和持股今天都沒有明顯異動`}</p>
    ${前面 ? `<ol class="watch-alert-list">${前面}</ol>` : ""}
    ${後面.length ? `
      <details class="watch-alert-more">
        <summary>還有 ${後面.length} 檔有異動</summary>
        <ol class="watch-alert-list">${後面.map(一列).join("")}</ol>
      </details>` : ""}`;
  區.hidden = false;
}

// ===== 3. 自選股＋持股近期除權息：之後要除的，加上最近 3 天剛除過的 =====
function 總覽畫除權息() {
  const 區 = document.getElementById("home-dividend");
  const 清單 = 自選除權息清單(總覽代號們(), true).filter(({ 筆 }) => 筆.天數 >= -3);
  if (!清單.length) { 區.hidden = true; return; }
  區.innerHTML = `
    <div class="board-head">
      <h2>近期除權息</h2>
      <span class="market-date">預告表 ${除權息資料.日期}</span>
    </div>
    <ol class="dividend-list">${清單.map(自選除權息一列).join("")}</ol>
    <p class="ov-hint">除息那天股價會先扣掉配的錢，不是虧損。全市場的行事曆在「自選股」分頁。</p>`;
  區.hidden = false;
}

function 總覽畫() {
  總覽畫持股();
  總覽畫異動();
  總覽畫除權息();
}

document.getElementById("home-section").addEventListener("click", (事件) => {
  const 鈕 = 事件.target.closest("[data-home-go]");
  if (鈕) 總覽前往(鈕.dataset.homeGo);
});

總覽畫();
