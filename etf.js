// ETF 總覽：搜尋或自選股點 ETF 時打開（stock.js 的 打開總覽 看到是 ETF 就轉來這裡），用同一個視窗 #stock-dialog
// 資料：data-etf.js（ETF.py 每天更新）；走勢圖跟個股共用 chart.js；配息用 stock.js 的 個股除權息
// ETF 沒有本益比、月營收、大戶持股、族群，所以只放：走勢、三大法人、成交量、區間漲跌、配息
// 用到 工具.js 的：號、色、逗、號逗、短日期；stock.js 的：ETF全部、區塊法人、區塊量能、個股除權息、除權息內容、除權息倒數
// 這個檔案最上層的名字都用「ETF」開頭，避免跟其他檔案撞名

// data-etf.js 每一檔的欄位，取名字比記第幾個好讀
function ETF一檔(代號) {
  const e = ETF全部[代號];
  if (!e) return null;
  const [名稱, 類型, 市場, 收盤, 漲跌, 漲幅, 張數, 均量, 倍數, 外資, 投信, 自營商, 合計, 五日, 二十日, 區間] = e;
  return { 名稱, 類型, 市場, 收盤, 漲跌, 漲幅, 張數, 均量, 倍數, 法人: [外資, 投信, 自營商, 合計], 五日, 二十日, 區間 };
}

// 標籤：只陳述資料，不做買賣建議
function ETF標籤們(代號, e) {
  const 標籤 = [];
  const [外資, 投信] = e.法人;
  if (外資 >= 500 && 投信 >= 500) 標籤.push(["外資投信同步買超", "up"]);
  if (外資 <= -500 && 投信 <= -500) 標籤.push(["外資投信同步賣超", "down"]);
  // ETF 成交量本來就大，門檻比個股高一點（1,000 張）
  if (e.倍數 >= 2 && e.張數 >= 1000) 標籤.push([`量增 ${e.倍數.toFixed(1)} 倍`, "accent"]);
  個股除權息(代號).filter((筆) => 筆.天數 >= 0 && 筆.天數 <= 14).forEach((筆) => {
    const 金額 = 筆.現金 ? ` ${+筆.現金.toFixed(4)} 元` : "";
    標籤.push([`${短日期(筆.日期).slice(0, 5)} 除${筆.類型}${金額}`, "neutral"]);
  });
  return 標籤;
}

// 區間漲跌：5 日、20 日、資料的整段（最多 60 日）
function ETF區塊表現(e) {
  const 格 = (名, 值) => `<div><span>${名}</span><b class="${值 == null ? "" : 色(值)}">${值 == null ? "—" : 號(值) + "%"}</b></div>`;
  return `
    <section class="ov-section">
      <h3>區間漲跌</h3>
      <div class="ov-cells">
        ${格("近 5 日", e.五日)}
        ${格("近 20 日", e.二十日)}
        ${格(`近 ${ETF資料.天數 - 1} 日`, e.區間)}
      </div>
      <p class="ov-hint">用收盤價計算，除息當天股價會扣掉配息，所以這裡的漲跌不含配息。</p>
    </section>`;
}

// 配息：預告表裡這檔的紀錄（接下來的、最近 7 天剛除過的）
function ETF區塊配息(代號) {
  const 筆們 = 個股除權息(代號);
  const 列們 = 筆們.map((筆) => `
    <li class="dividend-row ${筆.天數 < 0 ? "past" : 筆.天數 <= 1 ? "soon" : ""}">
      <div class="dividend-date"><b>${短日期(筆.日期)}</b><small>${除權息倒數(筆.天數)}</small></div>
      <div class="dividend-main">
        <span class="tag neutral">除${筆.類型}</span>
        <div class="detail">${除權息內容(筆, 代號)}</div>
      </div>
    </li>`).join("");
  return `
    <section class="ov-section">
      <h3>配息 <small>更新 ${除權息資料.日期}</small></h3>
      ${筆們.length ? `<ol class="dividend-list">${列們}</ol>` : `<p class="note">最近沒有配息公告。</p>`}
      <p class="ov-hint">交易所的預告表通常只公布接下來 1～3 週；配息金額有時要到除息前幾天才公告。</p>
    </section>`;
}

// 各類型的一句話說明（槓桿、反向特別容易被誤會，要講清楚）
const ETF類型說明 = {
  槓桿: "槓桿型追蹤的是指數「每天」漲跌的倍數，持有越久，報酬跟「指數漲跌 × 倍數」的落差可能越大。",
  反向: "反向型追蹤的是指數「每天」漲跌的反方向，持有越久，報酬跟「指數漲跌的相反」的落差可能越大。",
  期貨: "期貨型持有的是期貨合約（例如黃金、石油），換約會有成本，長期報酬可能跟現貨價格不同。",
  債券: "債券型的價格主要跟利率有關：利率下降時債券價格通常上漲，反之下跌。",
};

function ETF打開總覽(代號) {
  const e = ETF一檔(代號);
  if (!e) return;
  document.querySelectorAll("dialog[open]").forEach((d) => d.close());

  const 標籤 = ETF標籤們(代號, e).map(([文字, 類]) => `<span class="tag ${類}">${文字}</span>`).join("");
  const 說明 = ETF類型說明[e.類型];

  document.getElementById("stock-detail").innerHTML = `
    <div class="dialog-head">
      <div>
        <div class="dialog-title">${e.名稱} <span class="code">${代號}</span></div>
        <div class="tile-sub">ETF・${e.類型}型・${e.市場}・<span class="nowrap">資料日期 ${ETF資料.日期}</span></div>
      </div>
      <div class="ov-head-right">
        <div class="ov-price">
          <b class="${色(e.漲幅)}">${逗(e.收盤)}</b>
          <span class="${色(e.漲幅)}">${號(e.漲跌)}（${號(e.漲幅)}%）</span>
        </div>
        ${自選按鈕(代號)}
        <button class="dialog-close" aria-label="關閉">✕</button>
      </div>
    </div>
    ${標籤 ? `<div class="tags">${標籤}</div>` : ""}
    ${說明 ? `<p class="etf-note">${說明}</p>` : ""}
    ${走勢區塊(代號)}
    ${區塊法人(e.法人, 代號)}
    ${區塊量能([e.收盤, e.漲跌, e.漲幅, e.張數, e.均量, e.倍數])}
    ${ETF區塊表現(e)}
    ${ETF區塊配息(代號)}
    <p class="note">ETF 沒有本益比、月營收、大戶持股的資料。標籤由資料自動產生，只描述當天的數字，不代表買賣建議。</p>`;

  const 視窗 = document.getElementById("stock-dialog");
  視窗.showModal();
  走勢畫(代號);
  視窗.querySelector(".dialog-close").onclick = () => 視窗.close();
}
