// AI 消息面：雲端排程的 AI 每天收盤後挑 10 幾檔異常的股票（消息名單.py）上網查新聞，
//   判斷利多／利空、寫一兩句原因、附來源，存成 data-ai.js（消息存檔.py 檢查格式）
// 這個檔案畫：總覽首頁的「AI 消息面」卡片、個股總覽的「AI 消息面」區塊，
//   也提供 消息近期()、消息份量() 給 健檢.js 算「消息面」分數
// AI 判斷可能看錯，所以：一定附來源連結、推測的標「推測」、分數權重很輕、畫面上一直顯示聲明
// 排在 補充.js 後面、健檢.js 和 總覽.js 前面；名字都用「消息」開頭

const 消息有資料 = typeof 消息資料 !== "undefined";
const 消息衰減 = [1, 0.8, 0.6, 0.4, 0.2];   // 今天、1 天前、2 天前…（交易日）的消息份量
const 消息首頁顯示 = 4;                     // 首頁先列 4 檔，其他點開看
const 消息聲明 = "AI 整理新聞的判斷，可能有誤，不代表買賣建議；請點來源看原文。";

// 一筆消息：[日期, 方向 1/0/-1, 強度 1～3, 信心, 推測 1/0, 類別, 原因, [[標題, 網址], ...], [多方, 空方, 觀察]] → 物件
function 消息一筆物件(筆) {
  const [日期, 方向, 強度, 信心, 推測, 類別, 原因, 來源們, 觀察點] = 筆;
  const [多方, 空方, 觀察] = 觀察點 || ["", "", ""];
  const 幾天前 = 消息資料.日期們.indexOf(日期);
  return { 日期, 方向, 強度, 信心, 推測: !!推測, 類別, 原因, 來源們, 多方, 空方, 觀察, 幾天前 };
}

// 某檔最近 5 個交易日的消息（新的在前）；沒有就是 []
function 消息近期(代號) {
  if (!消息有資料) return [];
  return (消息資料.個股[代號] || []).map(消息一筆物件).filter((x) => x.幾天前 >= 0);
}

// 給健檢算分用：強度 × 越舊越輕；強度 2 的今天消息＝1 份，信心低的再打對折
const 消息份量 = (x) => (x.強度 / 2) * (消息衰減[x.幾天前] ?? 0) * (x.信心 === "低" ? 0.5 : 1);

const 消息方向字 = (方向) => (方向 > 0 ? "利多" : 方向 < 0 ? "利空" : "中性");
const 消息方向類 = (方向) => (方向 > 0 ? "up" : 方向 < 0 ? "down" : "neutral");
const 消息強度點 = (強度) => "●".repeat(強度) + "○".repeat(3 - 強度);
const 消息幾天前字 = (x) => (x.幾天前 === 0 ? "今天" : `${x.幾天前} 個交易日前`);

// 來源連結：外部網址先跳脫，只接受 http(s)
const 消息來源們 = (來源們) => 來源們.length
  ? `<span class="ai-src">${來源們.filter(([, 網址]) => /^https?:\/\//.test(網址))
      .map(([標題, 網址]) => `<a href="${跳脫(網址)}" target="_blank" rel="noopener noreferrer">${跳脫(標題)} ↗</a>`).join("")}</span>`
  : `<span class="ai-src none">沒有找到直接相關的新聞</span>`;

// 一筆消息的標籤列：利多／利空、強度、信心、推測、類別
const 消息標籤 = (x) => `
  <span class="tag ${消息方向類(x.方向)}">${消息方向字(x.方向)}</span>
  ${x.方向 ? `<span class="ai-strength ${消息方向類(x.方向)}" title="強度 ${x.強度}／3">${消息強度點(x.強度)}</span>` : ""}
  <span class="ai-meta">${x.類別}・信心${x.信心}${x.推測 ? "・<b>推測</b>" : ""}</span>`;

// ===== 1. 個股總覽的「AI 消息面」區塊（stock.js 打開總覽時呼叫）=====
function 消息區塊(代號) {
  const 們 = 消息近期(代號);
  if (!們.length) return "";   // 只分析每天挑出的十幾檔，大部分股票沒有，就不佔版面
  const 一筆 = (x) => `
    <li class="ai-item ai-${消息方向類(x.方向)}">
      <div class="ai-item-head"><span class="news-time">${短日期(x.日期)}（${消息幾天前字(x)}）</span>${消息標籤(x)}</div>
      <p class="ai-reason">${跳脫(x.原因)}</p>
      ${x.多方 || x.空方 || x.觀察 ? `
        <dl class="ai-watch">
          ${x.多方 ? `<dt>多方</dt><dd>${跳脫(x.多方)}</dd>` : ""}
          ${x.空方 ? `<dt>風險</dt><dd>${跳脫(x.空方)}</dd>` : ""}
          ${x.觀察 ? `<dt>觀察</dt><dd>${跳脫(x.觀察)}</dd>` : ""}
        </dl>` : ""}
      ${消息來源們(x.來源們)}
    </li>`;
  return `
    <section class="ov-section">
      <h3>AI 消息面 <small>最近 ${消息資料.日期們.length} 個交易日・${們.length} 則</small></h3>
      <ul class="ai-list">${們.slice(0, 2).map(一筆).join("")}</ul>
      ${們.length > 2 ? `<details class="ov-levels"><summary>再看 ${們.length - 2} 則</summary><ul class="ai-list">${們.slice(2).map(一筆).join("")}</ul></details>` : ""}
      <p class="ai-note">${消息聲明}</p>
    </section>`;
}

// ===== 2. 總覽首頁的「AI 消息面」卡片：大盤一句話＋今天查的股票 =====
function 消息畫首頁() {
  const 區 = document.getElementById("home-ai");
  if (!區) return;
  if (!消息有資料) { 區.hidden = true; return; }
  const 盤 = 消息資料.大盤;
  // 今天的：利多利空強的排前面，中性的放最後
  const 今天們 = Object.keys(消息資料.個股)
    .map((代號) => ({ 代號, x: 消息近期(代號)[0] }))
    .filter(({ x }) => x && x.幾天前 === 0)
    .sort((a, b) => Math.abs(b.x.方向) * b.x.強度 - Math.abs(a.x.方向) * a.x.強度);
  const 一列 = ({ 代號, x }) => {
    const 量 = 證券行情(代號);
    return `
      <li class="ai-row ai-${消息方向類(x.方向)} clickable" data-code="${代號}">
        <div class="ai-row-head">
          <span class="name">${證券名稱(代號) || 代號}</span><span class="code">${代號}</span>
          ${量 ? `<b class="${色(量.漲幅)}">${號(量.漲幅)}%</b>` : ""}
          ${消息標籤(x)}
        </div>
        <p class="ai-reason">${跳脫(x.原因)}</p>
      </li>`;
  };
  const 傾向類 = 盤.傾向 === "偏多" ? "up" : 盤.傾向 === "偏空" ? "down" : "neutral";
  區.innerHTML = `
    <div class="board-head">
      <h2>AI 消息面 <small>收盤後查新聞整理</small></h2>
      <span class="market-date">${消息資料.日期}</span>
    </div>
    <div class="ai-market ai-${傾向類}">
      <span class="tag ${傾向類}">${盤.傾向}</span>
      <p>${跳脫(盤.摘要)}</p>
      ${盤.重點.length ? `<ul>${盤.重點.map((p) => `<li>${跳脫(p)}</li>`).join("")}</ul>` : ""}
      ${盤.來源.length ? 消息來源們(盤.來源) : ""}
    </div>
    ${今天們.length ? `
      <ol class="ai-rows">${今天們.slice(0, 消息首頁顯示).map(一列).join("")}</ol>
      ${今天們.length > 消息首頁顯示 ? `
        <details class="watch-alert-more">
          <summary>還有 ${今天們.length - 消息首頁顯示} 檔</summary>
          <ol class="ai-rows">${今天們.slice(消息首頁顯示).map(一列).join("")}</ol>
        </details>` : ""}` : ""}
    <details class="market-explain">
      <summary>這是怎麼來的？</summary>
      <p>每個交易日收盤後，程式先從資料挑出大漲大跌、爆量、法人大買大賣、權值股異動的十幾檔，再由 AI 上網查新聞（中英文），判斷消息偏利多或利空、強度 1～3，並附上來源。查不到直接消息時會標「推測」。點股票可以看個股總覽和來源連結。</p>
    </details>
    <p class="ai-note">${消息聲明}</p>`;
  區.hidden = false;
}

消息畫首頁();
