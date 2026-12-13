// 這個檔案有兩部分：上半是 ETF 總覽（視窗），下半是 ETF 分頁（成交量／漲跌幅／法人／配息排行）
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
  const [大類, 細類] = ETF分類(代號, 名稱, 類型);
  return { 名稱, 類型, 市場, 收盤, 漲跌, 漲幅, 張數, 均量, 倍數, 法人: [外資, 投信, 自營商, 合計], 五日, 二十日, 區間,
           大類, 細類, 分類名: ETF分類名(大類, 細類, 類型) };
}

// ===================================================================
// ETF 分類：大類（台股／美股／海外／債券／槓桿反向／其他）＋細類（市值型、高股息、大盤指數…）
//   交易所只給「股票、債券、槓桿…」這種類型（ETF.py 看代號最後的字母），沒有市值型、高股息、美股這種分法，
//   所以股票型、主動式的 ETF 用「名稱裡的關鍵字」來分；名稱看不出來的（例如「國泰網路資安」其實是買全球的股票）
//   寫在下面的 ETF指定分類 裡。新上市的 ETF 名稱沒有關鍵字時會先落到「台股・其他主題」，看到分錯再補一行
// ===================================================================
const ETF指定分類 = {
  // 名稱沒寫地區、其實是買海外股票的主題型
  "00737": ["海外", "全球"],   // 國泰AI機器人
  "00875": ["海外", "全球"],   // 國泰網路資安
  "00893": ["海外", "全球"],   // 國泰智能電動車
  "00895": ["海外", "全球"],   // 富邦未來車
  "00896": ["海外", "全球"],   // 中信綠能及電動車
  "00897": ["海外", "全球"],   // 富邦基因免疫生技
  "00898": ["海外", "全球"],   // 國泰基因免疫革命
  "00899": ["海外", "全球"],   // FT潔淨能源
  "00902": ["海外", "全球"],   // 中信電池及儲能
  "00903": ["海外", "全球"],   // 富邦元宇宙
  "00909": ["海外", "全球"],   // 國泰數位支付服務
  "00910": ["海外", "全球"],   // 第一金太空衛星
  "00965": ["海外", "全球"],   // 元大航太防衛科技
  "009819": ["海外", "全球"],  // 中信數據及電力
  "009821": ["海外", "全球"],  // 野村稀土關鍵資源
  "009822": ["海外", "全球"],  // 華南永昌未來金融
  "009831": ["海外", "全球"],  // FT核心AI電力算力
  "00712": ["美股", "科技・主題"],  // 復華富時不動產（美國不動產信託 REITs）
  "00908": ["美股", "科技・主題"],  // 富邦入息REITs+
  "00702": ["台股", "高股息"],      // 國泰標普低波高息（名稱有「標普」，但買的是台股）
};

// 照順序比對，第一個符合的就是答案
const ETF海外細類們 = [
  ["中國香港", /中國|滬深|上証|上證|深100|深証|A50|A股|恒生|香港|中証/],
  ["日本", /日本|日經|東證/],
  ["全球", /全球|世界|洲際|新興|臺韓|台日韓|亞太|亞洲|亞半導體/],
  ["其他地區", /韓國|KOSPI|越南|印度|歐洲/],
];
const ETF美股 = /美國|美股|S&P500|標普|NASDAQ|納斯達克|那斯達克|道瓊|FANG|北美|費城|MAG7|US|ARK/;
const ETF美股大盤 = /S&P500|標普500|NASDAQ|納斯達克|美國道瓊|美國500大|美國50|標普卓越50/;
const ETF台股細類們 = [
  ["高股息", /息|收益|股利|存股/],   // 要排在科技前面：「科技優息」「電子高息」算高股息
  ["市值型", /台灣50|台50|中型100|MSCI台灣|臺灣加權|摩台|領袖50|TOP50|旗艦50|市值動能|精彩50|藍籌30|龍頭等權重|優選50/],
  ["科技", /科技|半導體|IC|電子|AI|晶圓|5G|智慧|PCB/],
];

// 回傳 [大類, 細類]
function ETF分類(代號, 名稱, 類型) {
  if (類型 === "債券") return ["債券", ""];
  if (類型 === "槓桿" || 類型 === "反向") return ["槓桿反向", 類型];
  if (類型 === "期貨" || 類型 === "平衡") return ["其他", 類型];
  // 剩下股票型、主動式：先看地區，再看細類；主動式不管買什麼都歸「主動式」（經理人自己挑股票，跟照指數買的不一樣）
  let [大類, 細類] = ETF指定分類[代號] || [];
  if (!大類) {
    const 海外 = ETF海外細類們.find(([, 規則]) => 規則.test(名稱));
    if (海外) [大類, 細類] = ["海外", 海外[0]];
    else if (ETF美股.test(名稱)) [大類, 細類] = ["美股", ETF美股大盤.test(名稱) ? "大盤指數" : "科技・主題"];
    else [大類, 細類] = ["台股", ETF台股細類們.find(([, 規則]) => 規則.test(名稱))?.[0] || "其他主題"];
  }
  return [大類, 類型 === "主動" ? "主動式" : 細類];
}

// 列表、總覽上顯示的分類名稱：台股高股息、美股大盤指數、海外日本、債券型、槓桿型…
function ETF分類名(大類, 細類, 類型) {
  if (["台股", "美股", "海外"].includes(大類)) return `${大類}${細類}`;
  return `${類型}型`;
}

// 分頁上的篩選按鈕：第一排大類，選了台股／美股／海外再出現第二排細類（順序照這裡）
const ETF大類們 = ["全部", "台股", "美股", "海外", "債券", "槓桿反向", "其他"];
const ETF細類們 = {
  台股: ["市值型", "高股息", "科技", "其他主題", "主動式"],
  美股: ["大盤指數", "科技・主題", "主動式"],
  海外: ["中國香港", "日本", "全球", "其他地區", "主動式"],
};
// 細類旁邊的小字說明（第二排按鈕下面）
const ETF細類說明 = {
  市值型: "照公司大小（市值）買進一籃子大公司，例如 0050、006208。",
  高股息: "挑配息比較多的股票，通常月配或季配。",
  科技: "集中在科技、半導體、IC 設計等產業。",
  其他主題: "ESG、中小型、金融、特定產業等主題。",
  主動式: "經理人自己挑股票，不是照指數買；名稱都有「主動」。",
  大盤指數: "S&P 500、NASDAQ、道瓊等美國大盤指數。",
  "科技・主題": "美國科技巨頭、半導體、特別股、不動產等主題。",
  中國香港: "中國 A 股、滬深、香港恒生等。",
  日本: "日經 225、東證等日本股市。",
  全球: "買全球（多國）股票，常見是 AI、電動車、生技等主題。",
  其他地區: "韓國、越南、印度、歐洲等單一地區。",
};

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
// 股票型的大類說明：買海外股票的，價格跟著國外股市走
const ETF大類說明 = {
  美股: "這檔買的是美國股票：在台灣用台幣買賣，但價格跟著美股走。美股在台灣晚上開盤，所以台灣白天的漲跌，多半是反映前一晚的美股和匯率。",
  海外: "這檔買的是海外股票：價格跟著當地股市和匯率走，開盤時間不一定跟台股一樣。",
};

function ETF打開總覽(代號) {
  const e = ETF一檔(代號);
  if (!e) return;
  document.querySelectorAll("dialog[open]").forEach((d) => d.close());

  const 標籤 = ETF標籤們(代號, e).map(([文字, 類]) => `<span class="tag ${類}">${文字}</span>`).join("");
  const 說明 = ETF類型說明[e.類型] || ETF大類說明[e.大類];

  document.getElementById("stock-detail").innerHTML = `
    <div class="dialog-head">
      <div>
        <div class="dialog-title">${e.名稱} <span class="code">${代號}</span></div>
        <div class="tile-sub">ETF・${e.分類名}・${e.市場}・<span class="nowrap">資料日期 ${ETF資料.日期}</span></div>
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


// ===================================================================
// ETF 分頁：成交量／漲跌幅／法人／配息 四個畫面，上面可以依類型篩選
// 跟其他排行一樣：先顯示前 10 名，其他的點「還有 N 檔」再看
// ===================================================================
const ETF先顯示 = 10;
const ETF最多列 = 50;   // 「還有 N 檔」裡最多再列幾檔，太多反而找不到


const ETF畫面們 = ["成交量", "漲跌幅", "法人", "配息"];

// 目前的選擇（換畫面、換分類時保留其他的選擇）；細類「全部」＝這個大類的全部
const ETF選擇 = { 畫面: "成交量", 大類: "全部", 細類: "全部", 期間: "今日", 法人: "外資" };

// 所有 ETF（已整理成 ETF一檔 的樣子，多帶代號）：分類要看名稱比對，算一次就好
const ETF清單們 = Object.keys(ETF全部).map((代號) => ({ 代號, ...ETF一檔(代號) }));

// 符合目前大類、細類的 ETF
function ETF目前清單() {
  return ETF清單們.filter((e) => (ETF選擇.大類 === "全部" || e.大類 === ETF選擇.大類)
    && (ETF選擇.細類 === "全部" || e.細類 === ETF選擇.細類));
}

// 排行的一列：名次、名稱＋細節、長條、右邊的數字
function ETF一列(e, 名次, 長度, 右邊, 右邊色) {
  return `
    <li class="row clickable" data-code="${e.代號}">
      <span class="rank">${名次}</span>
      <div>
        <span class="name">${e.名稱}</span><span class="code">${e.代號}</span>
        <div class="detail">
          收盤 ${逗(e.收盤)} <span class="${色(e.漲幅)}">${號(e.漲幅)}%</span>　成交 ${逗(e.張數)} 張　${e.分類名}
        </div>
        <div class="bar" style="width:${Math.max(4, 長度)}%"></div>
      </div>
      <span class="amount ${右邊色}">${右邊}</span>
    </li>`;
}

// 一個排行榜：清單已經排好；取值決定長條長度，右邊決定右邊顯示的文字
// 長條用「開根號」比例：第 1 名常常比別人大很多倍，直接照比例的話第 5 名以後幾乎看不到
// 類別：buy（紅）、sell（綠）、surge（藍綠），決定長條顏色
function ETF排行榜({ 標題, 類別, 清單, 取值, 右邊, 右邊色 = () => "", 小按鈕 = "", 空的 = "沒有符合的 ETF" }) {
  const 最大 = Math.max(0.01, ...清單.slice(0, ETF先顯示).map((e) => Math.abs(取值(e))));
  const 前面 = 清單.slice(0, ETF先顯示);
  const 後面 = 清單.slice(ETF先顯示, ETF最多列);
  const 小顆 = (e) => `
    <li class="clickable" data-code="${e.代號}">${e.名稱}<span class="code">${e.代號}</span><b class="${右邊色(e)}">${右邊(e)}</b></li>`;
  return `
    <article class="board ${類別}">
      <div class="board-head"><h2>${標題}</h2>${小按鈕}</div>
      ${清單.length
        ? `<ol>${前面.map((e, i) => ETF一列(e, i + 1, Math.sqrt(Math.abs(取值(e)) / 最大) * 100, 右邊(e), 右邊色(e))).join("")}</ol>
           ${後面.length ? `
             <details class="high-more">
               <summary>還有 ${清單.length - ETF先顯示} 檔${清單.length > ETF最多列 ? `（列出前 ${ETF最多列} 名）` : ""}</summary>
               <ol class="high-chips">${後面.map(小顆).join("")}</ol>
             </details>` : ""}`
        : `<p class="detail">${空的}</p>`}
    </article>`;
}

// 排行右上角的小按鈕（期間、哪個法人）
function ETF小按鈕(種類, 選項們) {
  return `<div class="etf-sub" data-etf-sub="${種類}">
    ${選項們.map((名) => `<button data-etf-pick="${名}" class="${ETF選擇[種類] === 名 ? "active" : ""}">${名}</button>`).join("")}
  </div>`;
}

const ETF百分比 = (n) => (n == null ? "—" : `${號(n)}%`);

// ===== 四個畫面 =====
function ETF畫成交量(清單) {
  const 量大 = [...清單].sort((a, b) => b.張數 - a.張數);
  // 量增：至少 1,000 張才算，冷門 ETF 的量本來就忽大忽小
  const 量增 = 清單.filter((e) => e.張數 >= 1000 && e.倍數 > 0).sort((a, b) => b.倍數 - a.倍數);
  return ETF排行榜({ 標題: "成交量排行", 類別: "surge", 清單: 量大, 取值: (e) => e.張數, 右邊: (e) => `${逗(e.張數)} 張` })
    + ETF排行榜({ 標題: "量增排行", 類別: "surge", 清單: 量增, 取值: (e) => e.倍數, 右邊: (e) => `${e.倍數.toFixed(1)} 倍`,
                  空的: "今天沒有成交 1,000 張以上的 ETF" });
}

function ETF畫漲跌幅(清單) {
  const 欄 = { 今日: "漲幅", "5日": "五日", "20日": "二十日" }[ETF選擇.期間];
  const 有值 = 清單.filter((e) => e[欄] != null);
  const 漲 = 有值.filter((e) => e[欄] > 0).sort((a, b) => b[欄] - a[欄]);
  const 跌 = 有值.filter((e) => e[欄] < 0).sort((a, b) => a[欄] - b[欄]);
  const 共用 = { 取值: (e) => e[欄], 右邊: (e) => ETF百分比(e[欄]), 右邊色: (e) => 色(e[欄]) };
  return ETF排行榜({ 標題: `${ETF選擇.期間}漲幅排行`, 類別: "buy", 清單: 漲, ...共用,
                     小按鈕: ETF小按鈕("期間", ["今日", "5日", "20日"]), 空的: "沒有上漲的 ETF" })
    + ETF排行榜({ 標題: `${ETF選擇.期間}跌幅排行`, 類別: "sell", 清單: 跌, ...共用, 空的: "沒有下跌的 ETF" });
}

function ETF畫法人(清單) {
  const 第幾個 = { 外資: 0, 投信: 1, 自營商: 2, 合計: 3 }[ETF選擇.法人];
  const 值 = (e) => e.法人[第幾個];
  const 買 = 清單.filter((e) => 值(e) > 0).sort((a, b) => 值(b) - 值(a));
  const 賣 = 清單.filter((e) => 值(e) < 0).sort((a, b) => 值(a) - 值(b));
  const 共用 = { 取值: 值, 右邊: (e) => `${號逗(值(e))} 張`, 右邊色: (e) => 色(值(e)) };
  return ETF排行榜({ 標題: `${ETF選擇.法人}買超`, 類別: "buy", 清單: 買, ...共用,
                     小按鈕: ETF小按鈕("法人", ["外資", "投信", "自營商", "合計"]), 空的: `今天沒有${ETF選擇.法人}買超的 ETF` })
    + ETF排行榜({ 標題: `${ETF選擇.法人}賣超`, 類別: "sell", 清單: 賣, ...共用, 空的: `今天沒有${ETF選擇.法人}賣超的 ETF` });
}

// 配息：接下來的配息照日期排；最近 7 天已經除息的收在下面
// 這次配息率 = 這次每股配息 ÷ 收盤價（單次，不是一整年的殖利率；月配、季配的一年要乘上次數）
function ETF畫配息(清單) {
  const 筆們 = 清單
    .flatMap((e) => 個股除權息(e.代號).map((筆) => ({ e, 筆 })))
    .sort((a, b) => a.筆.日期.localeCompare(b.筆.日期) || (b.筆.現金 || 0) / b.e.收盤 - (a.筆.現金 || 0) / a.e.收盤);
  const 一列 = ({ e, 筆 }) => {
    // 金額還沒公告就不放右邊的配息率（中間那行已經寫了），手機上名稱才有空間
    const 率 = 筆.現金
      ? `<div class="etf-yield-box"><b class="etf-yield">${((筆.現金 / e.收盤) * 100).toFixed(2)}%</b><small>這次配息率</small></div>`
      : "";
    return `
      <li class="dividend-row clickable ${筆.天數 < 0 ? "past" : 筆.天數 <= 1 ? "soon" : ""}" data-code="${e.代號}">
        <div class="dividend-date"><b>${短日期(筆.日期)}</b><small>${除權息倒數(筆.天數)}</small></div>
        <div class="dividend-main etf-dividend-main">
          <div>
            <span class="name">${e.名稱}</span><span class="code">${e.代號}</span>
            <div class="detail">${筆.現金 ? `每股 ${+筆.現金.toFixed(4)} 元・收盤 ${逗(e.收盤)}` : "配息金額還沒公告"}・${e.分類名}</div>
          </div>
          ${率}
        </div>
      </li>`;
  };
  const 接下來 = 筆們.filter(({ 筆 }) => 筆.天數 >= 0);
  const 已除 = 筆們.filter(({ 筆 }) => 筆.天數 < 0);
  return `
    <article class="board etf-dividend">
      <div class="board-head"><h2>接下來的配息（${接下來.length} 檔）</h2><span class="market-date">更新 ${除權息資料.日期}</span></div>
      ${接下來.length ? `<ol class="dividend-list">${接下來.map(一列).join("")}</ol>` : `<p class="detail">預告表裡沒有接下來要配息的 ETF。</p>`}
      ${已除.length ? `
        <details class="watch-alert-more">
          <summary>最近 7 天已經除息的還有 ${已除.length} 檔</summary>
          <ol class="dividend-list">${已除.map(一列).join("")}</ol>
        </details>` : ""}
    </article>`;
}

const ETF畫法們 = { 成交量: ETF畫成交量, 漲跌幅: ETF畫漲跌幅, 法人: ETF畫法人, 配息: ETF畫配息 };
const ETF說明們 = {
  成交量: "量增倍數＝今天成交量 ÷ 前 5 個交易日平均；只列今天成交 1,000 張以上的。",
  漲跌幅: "用收盤價計算，除息當天會扣掉配息，所以不含配息。槓桿／反向型本來就漲跌比較大，可以用上面的分類分開看。",
  法人: "外資、投信、自營商在 ETF 的買賣超（張）。自營商常常是 ETF 的造市商，買賣超大不一定代表看法。",
  配息: "這次配息率＝這次每股配息 ÷ 最新收盤價，是「單次」的比例；月配、季配一年會配好幾次。預告表通常只公布接下來 1～3 週。",
};

// 一句話摘要：目前分類共幾檔、漲跌家數、總成交量
function ETF摘要(清單) {
  const 漲 = 清單.filter((e) => e.漲幅 > 0).length;
  const 跌 = 清單.filter((e) => e.漲幅 < 0).length;
  const 總量 = 清單.reduce((合, e) => 合 + e.張數, 0);
  const 分類 = ETF選擇.大類 === "全部" ? "" : `${ETF選擇.大類}${ETF選擇.細類 === "全部" ? "" : ETF選擇.細類}`;
  const 名 = 分類 ? `${分類} ETF` : "ETF";
  return `${ETF資料.日期}　${名}共 <b>${清單.length}</b> 檔：上漲 <b class="up">${漲}</b>、下跌 <b class="down">${跌}</b>、`
    + `平盤 ${清單.length - 漲 - 跌}；總成交 <b>${逗(總量)}</b> 張`;
}

function ETF畫分頁() {
  const 清單 = ETF目前清單();
  document.querySelectorAll("#etf-tabs button").forEach((按鈕) => 按鈕.classList.toggle("active", 按鈕.textContent === ETF選擇.畫面));
  ETF畫分類按鈕();
  document.getElementById("etf-summary").innerHTML = ETF摘要(清單);
  const 區 = document.getElementById("etf-boards");
  區.innerHTML = ETF畫法們[ETF選擇.畫面](清單);
  區.classList.toggle("single", ETF選擇.畫面 === "配息");   // 配息只有一欄，佔滿整排
  document.getElementById("etf-note").textContent = ETF說明們[ETF選擇.畫面];
}

// 上面的畫面按鈕
ETF畫面們.forEach((名稱) => {
  const 按鈕 = document.createElement("button");
  按鈕.textContent = 名稱;
  按鈕.onclick = () => { ETF選擇.畫面 = 名稱; ETF畫分頁(); };
  document.getElementById("etf-tabs").appendChild(按鈕);
});

// 分類按鈕：第一排大類、第二排細類（只有台股／美股／海外有），後面帶檔數；沒有 ETF 的細類不顯示
function ETF畫分類按鈕() {
  const 數 = (條件) => ETF清單們.filter(條件).length;
  const 按鈕 = (種類, 名, 檔數) =>
    `<button class="ghost-btn ${ETF選擇[種類] === 名 ? "active" : ""}" data-etf-${種類 === "大類" ? "main" : "kind"}="${名}">${名} <small>${檔數}</small></button>`;
  document.getElementById("etf-types").innerHTML = ETF大類們
    .map((名) => 按鈕("大類", 名, 名 === "全部" ? ETF清單們.length : 數((e) => e.大類 === 名)))
    .join("");

  const 細類們 = ETF細類們[ETF選擇.大類];
  const 第二排 = document.getElementById("etf-subtypes");
  第二排.hidden = !細類們;
  if (!細類們) return;
  const 這類 = (e) => e.大類 === ETF選擇.大類;
  document.getElementById("etf-subtype-buttons").innerHTML = [
    按鈕("細類", "全部", 數(這類)),
    ...細類們.map((名) => [名, 數((e) => 這類(e) && e.細類 === 名)]).filter(([, 檔數]) => 檔數).map(([名, 檔數]) => 按鈕("細類", 名, 檔數)),
  ].join("");
  document.getElementById("etf-subtype-note").textContent = ETF細類說明[ETF選擇.細類] || "";
}
// 換大類時細類回到「全部」
document.getElementById("etf-types").addEventListener("click", (事件) => {
  const 按鈕 = 事件.target.closest("[data-etf-main]");
  if (!按鈕) return;
  ETF選擇.大類 = 按鈕.dataset.etfMain;
  ETF選擇.細類 = "全部";
  ETF畫分頁();
});
document.getElementById("etf-subtype-buttons").addEventListener("click", (事件) => {
  const 按鈕 = 事件.target.closest("[data-etf-kind]");
  if (!按鈕) return;
  ETF選擇.細類 = 按鈕.dataset.etfKind;
  ETF畫分頁();
});

// 排行右上角的小按鈕（期間、法人）：畫面會重畫，所以用事件委派掛在外框上
document.getElementById("etf-boards").addEventListener("click", (事件) => {
  const 按鈕 = 事件.target.closest("[data-etf-pick]");
  if (!按鈕) return;
  ETF選擇[按鈕.closest("[data-etf-sub]").dataset.etfSub] = 按鈕.dataset.etfPick;
  ETF畫分頁();
});

ETF畫分頁();
