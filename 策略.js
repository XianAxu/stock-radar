// 策略分頁：回測比較有效的 7 個策略，模擬持股、照本金試算、今天的名單（每月換股的策略平常日子只是預覽）、從上線那天開始的模擬績效
// 資料由 策略.py 算好存在 data-strategy.js（策略資料）
// 用到 工具.js 的：號、色、短日期；stock.js 的：個股名稱（所以排在 stock.js 後面）
// 點股票＝打開個股總覽（任何有 data-code 的元素，stock.js 統一處理）
// 這個檔案最上層的名字都用「策略」開頭，避免跟其他檔案撞名

const 策略先顯示 = 3;   // 卡片上先列幾檔，其他點開看（少一點比較不擠）

const 策略名 = (代號) => 個股名稱[代號] || 代號;
// 代號旁邊的族群小標（stock.js 的 個股族群，產業別）；中性色，不跟漲跌搶顏色
const 策略族群 = (代號) => (個股族群[代號] ? `<span class="strategy-sector">${個股族群[代號].名稱}</span>` : "");

// 嚴重警訊標籤（排雷.js）：只標示，不影響名單和模擬（回測沒有排除它們）
const 策略警訊名們 = (代號) => 排雷警訊們(代號).filter((x) => x.等級 === "嚴重").map((x) => x.名稱);
function 策略警訊(代號) {   // 名單、試算的一列：獨立一行，寫出是哪幾項
  const 名們 = 策略警訊名們(代號);
  return 名們.length ? `<div class="strategy-mine"><span class="tag danger">嚴重警訊</span>${名們.join("、")}</div>` : "";
}
function 策略警訊句(代號們) {   // 「20 檔裡有 3 檔有嚴重警訊」
  if (!代號們.length) return "";
  const 幾檔 = 代號們.filter((代號) => 策略警訊名們(代號).length).length;
  return 幾檔 ? `${代號們.length} 檔裡有 <b class="strategy-mine-count">${幾檔} 檔有嚴重警訊</b>` : `${代號們.length} 檔都沒有嚴重警訊`;
}
// 今天名單上面的說明
const 策略警訊說明 = (策略) => (策略.名單.length ? `<p class="ov-hint">名單 ${策略警訊句(策略.名單.map((x) => x[0]))}。只是標出來，策略和模擬不會因此跳過它們；點股票可以看「健康檢查」的說明。</p>` : "");

// 指標的數字怎麼顯示：殖利率不加正負號，其他都是 % 帶正負號
function 策略指標(名稱, 值) {
  if (值 == null) return "—";
  if (名稱 === "殖利率") return `${值.toFixed(2)}%`;
  // 去年同期營收很小的公司，年增率會變成幾萬 %，太長會撐破版面：超過 999% 就寫「>999%」，滑過看實際數字
  if (Math.abs(值) > 999) return `<span class="${色(值)}" title="${號(值, 1)}%（去年同期基期很低）">${值 > 0 ? ">+999" : "<−999"}%</span>`;
  return `<span class="${色(值)}">${號(值, 1)}%</span>`;
}

// 模擬績效：[策略報酬 %, 大盤報酬 %, 天數]
function 策略績效(模擬) {
  const 淨值們 = 模擬.淨值們;
  const 最新 = 淨值們[淨值們.length - 1];
  const 起 = 淨值們[0];
  const 大盤 = 起[2] && 最新[2] ? (最新[2] / 起[2] - 1) * 100 : null;
  return [(最新[1] - 1) * 100, 大盤, 淨值們.length];
}

// 模擬走勢小圖：策略（實線）和大盤（虛線），都從 0% 開始
function 策略小圖(模擬) {
  const 淨值們 = 模擬.淨值們;
  if (淨值們.length < 2) return `<p class="detail">從 ${短日期(模擬.開始)} 開始模擬，累積幾天後這裡會出現走勢圖</p>`;
  const 寬 = 300, 高 = 70;
  const 策略們 = 淨值們.map((x) => x[1]);
  const 大盤們 = 淨值們.map((x) => (x[2] && 淨值們[0][2] ? x[2] / 淨值們[0][2] : null));
  const 全部 = [...策略們, ...大盤們.filter((v) => v != null), 1];
  const 最大 = Math.max(...全部), 最小 = Math.min(...全部);
  const y = (v) => (高 - 4 - ((v - 最小) / (最大 - 最小 || 1)) * (高 - 8)).toFixed(1);
  const x = (i) => ((i / (淨值們.length - 1)) * 寬).toFixed(1);
  const 線 = (值們) => 值們.map((v, i) => (v == null ? "" : `${x(i)},${y(v)}`)).filter(Boolean).join(" ");
  return `
    <svg class="strategy-chart" viewBox="0 0 ${寬} ${高}" preserveAspectRatio="none">
      <line x1="0" x2="${寬}" y1="${y(1)}" y2="${y(1)}" class="strategy-base" />
      <polyline points="${線(大盤們)}" class="strategy-index" />
      <polyline points="${線(策略們)}" class="strategy-line" />
    </svg>
    <div class="legend"><span><i class="strategy-key"></i>策略</span><span><i class="strategy-key index"></i>加權指數</span></div>`;
}

// 卡片：名稱、模擬報酬、回測數字、前幾檔、新進／移出
// 每月換股的策略（有 上次換股）：今天的名單跟上次換股日的名單差幾檔＝下次換股大概要換幾檔
function 策略名單變化(策略) {
  const 上 = 策略.上次換股;
  if (!上) return null;
  const 今天 = 策略.名單.map((x) => x[0]);
  return { 新: 今天.filter((c) => !上.名單.includes(c)), 走: 上.名單.filter((c) => !今天.includes(c)) };
}

// 營收短抱（策略.抱＝10）：每月 11 號後買一次，抱滿 10 個交易日全部賣掉；賣掉以後就算到賣出那天為止
const 策略賣出 = (策略) => 策略.上次換股?.賣出 || null;
const 策略現價 = (策略, 代號) => (策略賣出(策略) ? 策略賣出(策略).收盤[代號] : 證券行情(代號)?.收盤);
// 買進那天是第 0 天，之後每個交易日加 1
const 策略抱幾天 = (策略) => 策略.模擬.淨值們.filter((x) => x[0] > 策略.上次換股.日期).length;
const 策略短抱狀況 = (策略) => (策略賣出(策略)
  ? `${短日期(策略賣出(策略).日期)} 已經全部賣掉，現在空手`
  : 策略.今天換股 ? `今天買進，抱 ${策略.抱} 個交易日` : `抱到第 ${策略抱幾天(策略)} 個交易日，滿 ${策略.抱} 個就全部賣掉`);

// 上次換股日買進到今天（短抱已經賣掉的，算到賣出那天）的漲跌 %（用收盤價、沒算股利）
function 策略換股以來(策略, 代號) {
  const 價0 = 策略.上次換股?.收盤[代號];
  const 價 = 策略現價(策略, 代號);
  return 價0 && 價 ? (價 / 價0 - 1) * 100 : null;
}

// 「買幾檔」選了 3／5／10 檔：每月換股的策略改用 策略.py 另外模擬的「只買名單前 N 檔」（策略.前N）；其他照原本的模擬
function 策略選的檔數(策略) {
  const N = 策略檔數;
  return 策略.前N && N && 策略.前N[N] && N < (策略.上次換股?.名單.length || 20) ? N : 0;
}

function 策略選的模擬(策略) {
  const N = 策略選的檔數(策略);
  return N ? { 開始: 策略.模擬.開始, 淨值們: 策略.前N[N] } : 策略.模擬;
}

// 突破 20 日新高（資料裡 換股 是「每天」）：不是每天把股票換掉，是每檔買進後抱滿 10 個交易日才賣，
//   每天只檢查有沒有空位（最多 10 檔），有空位才買當天突破的（策略.py 的 換股()）
const 策略突破檔數 = 10;
function 策略突破狀況(策略) {
  const 幾檔 = 策略.模擬.持股.length;
  return `模擬持股 ${幾檔}／${策略突破檔數} 檔・${幾檔 >= 策略突破檔數 ? "滿了，等有股票抱滿 10 個交易日賣掉才買新的" : "有空位，會買當天突破的"}`;
}

// 「最近市場波動偏大」：只有回測站得住腳的 3 個營收策略有（策略.波動跌深）；只提醒起伏會變大，不是看漲看跌
//   用橘色標籤，不用紅綠（跟漲跌無關）
const 策略波動大 = (策略) => {
  const [今, 門檻] = 策略資料.市場波動 || [];
  return !!策略.波動跌深 && 今 != null && 今 >= 門檻;
};
const 策略波動標籤 = (策略) => (策略波動大(策略) ? `<div class="tile-foot"><span class="tag danger">最近市場波動偏大</span> 起伏可能比平常大</div>` : "");
function 策略波動說明(策略) {
  const [今, 門檻, 平常] = 策略資料.市場波動 || [];
  if (!策略.波動跌深 || 今 == null) return "";
  const [大, 小] = 策略.波動跌深;
  return `
    <details class="market-explain strategy-vol">
      <summary>${策略波動大(策略) ? `<span class="tag danger">最近市場波動偏大</span> 是什麼意思？` : "最近市場波動：沒有偏大"}</summary>
      <p>全市場股票近 20 天的起伏是 <b>${今.toFixed(1)}%</b>（換算成一年；2014 年以來通常約 ${平常}%，${門檻}% 以上算偏大）。</p>
      <p>回測裡，偏大的時候買著這個策略，之後 20 個交易日曾經從高點跌超過 10% 的機率約 <b>${大}%</b>，其他時候約 <b>${小}%</b>。</p>
      <p>但偏大時，之後的平均報酬並沒有比較差。它只能提醒「可能晃得比較兇」，不能說會漲還是會跌，也不是買賣建議；名單和模擬不會因此改變。</p>
    </details>`;
}

// ===== 策略重複：不同策略常常買到同一批股票，同時跟好幾個不一定有分散 =====
const 策略簡名 = (策略) => 策略.名稱.replace("＋52 週新高", "");
// 現在手上的股票：「買幾檔」選了 3／5／10 就只看前 N 檔；營收短抱已經賣掉（空手）就是空的
function 策略手上(策略) {
  if (策略賣出(策略)) return [];
  const N = 策略選的檔數(策略);
  return N ? 策略.上次換股.名單.slice(0, N) : 策略.模擬.持股.map((x) => x[0]);
}
// 跟其他每個策略重複哪幾檔，重複多的在前面 → [{策略, 代號們}]
function 策略重複們(策略) {
  const 我的 = 策略手上(策略);
  return 策略資料.策略們.filter((x) => x !== 策略)
    .map((x) => { const 他的 = new Set(策略手上(x)); return { 策略: x, 代號們: 我的.filter((c) => 他的.has(c)) }; })
    .filter((x) => x.代號們.length)
    .sort((a, b) => b.代號們.length - a.代號們.length);
}
// 卡片上一行：只寫重複最多的那個；一半以上用黃色（提醒，不是漲跌，所以不用紅綠）
function 策略重複句(策略) {
  const 幾檔 = 策略手上(策略).length;
  if (!幾檔) return "";
  const 最多 = 策略重複們(策略)[0];
  if (!最多) return `<div class="tile-foot">持股跟其他策略都沒有重複</div>`;
  const n = 最多.代號們.length;
  return `<div class="tile-foot">持股 ${幾檔} 檔裡有 <b class="${n * 2 >= 幾檔 ? "strategy-same-many" : ""}">${n} 檔</b>跟「${策略簡名(最多.策略)}」一樣</div>`;
}
// 視窗裡：跟每個策略各重複哪幾檔
function 策略重複區(策略) {
  const 幾檔 = 策略手上(策略).length;
  const 們 = 策略重複們(策略);
  if (!幾檔 || !們.length) return "";
  return `
    <details class="ov-levels strategy-fold">
      <summary>跟其他策略重複幾檔？（最多：${策略簡名(們[0].策略)} ${們[0].代號們.length}／${幾檔} 檔）</summary>
      <ul class="strategy-same">${們.map((x) => `
        <li><div><b>${策略簡名(x.策略)}</b><span>${x.代號們.length} 檔</span></div>
          <p>${x.代號們.map((c) => `<span class="clickable" data-code="${c}">${策略名(c)}</span>`).join("、")}</p></li>`).join("")}</ul>
      <p class="ov-hint">同時照兩個策略買，重複的股票等於買了兩份，跌的時候會一起跌，沒有看起來那麼分散。比的是模擬現在的持股${策略選的檔數(策略) ? `（照你選的，每月換股的策略只看前 ${策略選的檔數(策略)} 檔）` : ""}。</p>
    </details>`;
}
// 名單、試算的一列：這檔也是哪些策略的持股
function 策略也在(策略, 代號) {
  const 名們 = 策略資料.策略們.filter((x) => x !== 策略 && 策略手上(x).includes(代號)).map(策略簡名);
  return 名們.length ? `<div class="strategy-mine">也是 ${名們.join("、")} 的持股</div>` : "";
}

function 策略卡片(策略, 第幾個) {
  const [報酬, 大盤, 天數] = 策略績效(策略選的模擬(策略));
  const 方向 = 報酬 > 0 ? "up" : 報酬 < 0 ? "down" : "";
  if (策略.上次換股) return 策略月卡片(策略, 第幾個, 報酬, 大盤, 天數, 方向);
  const 前面 = 策略.名單.slice(0, 策略先顯示);
  const 異動 = [];
  if (策略.新進.length) 異動.push(`新進 <b class="up">${策略.新進.length}</b>：${策略.新進.slice(0, 3).map(策略名).join("、")}${策略.新進.length > 3 ? "…" : ""}`);
  if (策略.移出.length) 異動.push(`移出 <b class="down">${策略.移出.length}</b>：${策略.移出.slice(0, 3).map(策略名).join("、")}${策略.移出.length > 3 ? "…" : ""}`);
  return `
    <article class="tile strategy-tile clickable ${方向 ? `strategy-${方向}` : ""}" data-strategy="${第幾個}">
      <div class="tile-head">
        <div>
          <div class="tile-name">${策略.名稱}</div>
          <div class="tile-sub">${策略.換股 === "每天" ? "每檔抱 10 個交易日" : `每月${策略.換股 === "11號" ? " 11 號" : "初"}換股・${策略.名單.length} 檔`}</div>
        </div>
        <div class="tile-main ${方向}">${號(報酬, 2)}%<small>模擬 ${天數} 天${大盤 != null ? `・大盤 ${號(大盤, 2)}%` : ""}</small></div>
      </div>
      <div class="tile-foot">回測年化 <b class="up">${號(策略.回測[0], 1)}%</b>・最大回落 <b class="down">${策略.回測[1].toFixed(1)}%</b></div>
      <ol class="strategy-top">
        ${前面.map(([代號, a]) => `<li><span>${策略名(代號)}</span><span class="code">${代號}</span><b>${策略指標(策略.指標[0], a)}</b></li>`).join("")}
        ${策略.名單.length ? "" : `<li class="detail">今天沒有符合條件的股票</li>`}
      </ol>
      <div class="tile-foot">${異動.length ? 異動.join("　") : 策略.可比較 ? "名單跟上一個交易日一樣" : "第一天，明天開始會顯示新進／移出"}</div>
      ${策略.名單.length ? `<div class="tile-foot">今天的名單 ${策略警訊句(策略.名單.map((x) => x[0]))}</div>` : ""}
      ${策略重複句(策略)}
      <div class="tile-foot">${策略.換股 === "每天" ? 策略突破狀況(策略)
        : `${策略.今天換股 ? `<span class="tag accent">今天換股</span> ` : ""}下次換股：${策略.下次換股}${策略.部位 < 1 ? "・目前只放一半資金" : ""}`}</div>
      <div class="tile-more">看全部 ${策略.名單.length} 檔、模擬持股 ›</div>
    </article>`;
}

// 每月換股的卡片：先列「持股」（上次換股日的名單）前幾檔和買進以來的漲跌，再寫名單已經變了幾檔
function 策略月卡片(策略, 第幾個, 報酬, 大盤, 天數, 方向) {
  const 上 = 策略.上次換股;
  const 變 = 策略名單變化(策略);
  const 前面 = 上.名單.slice(0, 策略先顯示);
  const 變化句 = 策略.抱 ? 策略短抱狀況(策略) : 策略.今天換股
    ? `<span class="tag accent">今天換股</span> 照今天的名單買賣`
    : 變.新.length
      ? `今天的名單（預覽）跟持股不同 <b>${變.新.length}</b> 檔，下次換股才會換`
      : "今天的名單（預覽）跟持股一樣";
  return `
    <article class="tile strategy-tile clickable ${方向 ? `strategy-${方向}` : ""}" data-strategy="${第幾個}">
      <div class="tile-head">
        <div>
          <div class="tile-name">${策略.名稱}</div>
          <div class="tile-sub">${策略.抱 ? `11 號買・抱 ${策略.抱} 個交易日` : `${策略.換股 === "11號" ? "11 號" : "月初"}換股`}・${策略選的檔數(策略) ? `只買前 ${策略選的檔數(策略)} 檔` : `${上.名單.length} 檔`}</div>
        </div>
        <div class="tile-main ${方向}">${號(報酬, 2)}%<small>模擬 ${天數} 天${大盤 != null ? `・大盤 ${號(大盤, 2)}%` : ""}</small></div>
      </div>
      <div class="tile-foot">回測年化 <b class="up">${號(策略.回測[0], 1)}%</b>・最大回落 <b class="down">${策略.回測[1].toFixed(1)}%</b></div>
      <div class="tile-foot">${策略賣出(策略) ? `上次買的（${月日(上.日期)}～${月日(策略賣出(策略).日期)}）前 ${前面.length} 檔・賣掉時` : `持股（${短日期(上.日期)} ${策略.抱 ? "買進" : "換股"}）前 ${前面.length} 檔・買進以來`}</div>
      <ol class="strategy-top">
        ${前面.map((代號) => { const 漲 = 策略換股以來(策略, 代號); return `<li><span>${策略名(代號)}</span><span class="code">${代號}</span><b class="${色(漲)}">${漲 == null ? "—" : `${號(漲, 1)}%`}</b></li>`; }).join("")}
        ${上.名單.length ? "" : `<li class="detail">換股那天沒有符合條件的股票</li>`}
      </ol>
      ${策略月卡片你的(策略)}
      ${上.名單.length && !策略賣出(策略) ? `<div class="tile-foot">持股 ${策略警訊句(上.名單)}</div>` : ""}
      ${策略重複句(策略)}
      ${策略波動標籤(策略)}
      <div class="tile-foot">${變化句}</div>
      <div class="tile-foot">${策略.抱 ? "下次買進" : "下次換股"}：${策略.下次換股}${策略.部位 < 1 ? "・目前只放一半資金" : ""}</div>
      <div class="tile-more">看持股、照本金試算 ›</div>
    </article>`;
}

// 卡片上「照你選的檔數」換股以來的報酬（跟視窗裡的照本金試算同一個算法；大字的模擬報酬是 20 檔、從上線那天算）
function 策略月卡片你的(策略) {
  if (!策略.上次換股.名單.length || 策略.今天換股) return "";
  const { 只買, 有算, 花費, 賺 } = 策略持股算(策略);
  if (!花費) return "";
  return `<div class="tile-foot">照你的設定（${只買 ? `前 ${只買} 檔` : `全部 ${有算.length} 檔`}）${策略賣出(策略) ? "上次買賣" : 策略.抱 ? "買進以來" : "換股以來"} <b class="${色(賺)}">${號((賺 / 花費) * 100, 2)}%</b></div>`;
}

// 名單的一列
function 策略一列(策略, [代號, a, b], 名次) {
  const 新 = 策略.新進.includes(代號) ? `<span class="tag up strategy-new">新進</span>` : "";
  const 副 = 策略.指標[1] ? `${策略.指標[1]} ${策略指標(策略.指標[1], b)}` : "";
  return `
    <li class="row clickable" data-code="${代號}">
      <span class="rank">${名次}</span>
      <div>
        <span class="name">${策略名(代號)}</span><span class="code">${代號}</span>${策略族群(代號)}${新}
        <div class="detail">${副}</div>${策略警訊(代號)}${策略也在(策略, 代號)}
      </div>
      <span class="amount">${策略指標(策略.指標[0], a)}</span>
    </li>`;
}

// ===== 照本金試算：拿 X 元照今天的名單買，每檔買幾股 =====
// 本金、只買前幾檔記在 localStorage 的「策略本金」「策略檔數」，下次打開還是一樣
// 規則跟模擬一樣：每月換股的策略，把錢平分給要買的每一檔；突破策略最多 10 檔；
// 季節切換在大盤跌破 200 日線時只放一半（策略.部位＝0.5）
// 手續費、買幾股用 工具.js 的 交易手續費、交易買幾股（整張、零股分開算）
const 策略本金存檔名 = "策略本金";
const 策略檔數存檔名 = "策略檔數";
const 策略本金選項 = [50000, 100000, 300000, 1000000];
const 策略檔數選項 = [3, 5, 10, 0];   // 0＝全部
let 策略本金 = Number(讀設定(策略本金存檔名)) || 100000;
let 策略檔數 = Number(讀設定(策略檔數存檔名)) || 0;

const 策略錢 = (n) => `${逗(Math.round(n))} 元`;
const 策略本金字 = (n) => (n >= 10000 && n % 10000 === 0 ? `${n / 10000} 萬` : 策略錢(n));

// 每檔分到「金額」，連手續費一起不能超過
function 策略算一檔(代號, 金額) {
  const 行情 = 證券行情(代號);
  const 價 = 行情 ? 行情.收盤 : null;
  if (!價) return { 代號, 價: null, 股數: 0, 花費: 0, 手續費: 0 };
  return { 代號, 價, ...交易買幾股(金額, 價) };
}

// 這個策略可以選「只買前幾檔」的哪些選項：突破策略本來最多 10 檔，就不用再給「前 10」
function 策略可選檔數(策略) {
  const 上限 = 策略.換股 === "每天" ? 10 : 策略.名單.length;
  return 策略檔數選項.filter((n) => n === 0 || n < 上限);
}

// 每月換股的策略、今天不是換股日：如果上次換股日收盤照名單前 N 檔買，現在每檔賺賠多少元
// 股數用換股日收盤價、交易買幾股 算；現在全賣實拿＝股數 × 今天收盤 − 賣出手續費、證交稅（交易賣出費用）
function 策略持股算(策略) {
  const 上 = 策略.上次換股;
  const 只買 = 策略檔數 && 策略檔數 < 上.名單.length ? 策略檔數 : 0;
  const 名單 = 只買 ? 上.名單.slice(0, 只買) : 上.名單;
  const 投入 = 策略本金 * (策略.部位 ?? 1);
  const 每檔 = 投入 / 名單.length;
  const 結果們 = 名單.map((代號) => {
    const 價0 = 上.收盤[代號], 價 = 策略現價(策略, 代號);
    if (!價0) return { 代號, 股數: 0, 花費: 0 };
    const 買 = 交易買幾股(每檔, 價0);
    const 實拿 = 價 && 買.股數 ? 買.股數 * 價 - 交易賣出費用(代號, 買.股數, 價) : null;
    return { 代號, 價0, 價, ...買, 實拿, 賺: 實拿 == null ? null : 實拿 - 買.花費 };
  });
  const 有算 = 結果們.filter((x) => x.股數 && x.賺 != null);
  const 花費 = 有算.reduce((s, x) => s + x.花費, 0);
  const 實拿 = 有算.reduce((s, x) => s + x.實拿, 0);
  return { 只買, 每檔, 結果們, 有算, 花費, 實拿, 賺: 實拿 - 花費 };
}

function 策略持股試算(策略) {
  const 上 = 策略.上次換股;
  if (!上.名單.length) return `<p class="detail">換股那天名單是空的，目前空手。</p>`;
  const { 只買, 每檔, 結果們, 有算, 花費, 實拿, 賺 } = 策略持股算(策略);
  const 賣 = 策略賣出(策略);
  const 一列 = (x, i) => `
    <li class="row clickable" data-code="${x.代號}">
      <span class="rank">${i + 1}</span>
      <div><span class="name">${策略名(x.代號)}</span><span class="code">${x.代號}</span>${策略族群(x.代號)}
        <div class="detail">${x.股數 ? `${股數字(x.股數)}・買 ${x.價0} → ${賣 ? "賣" : "現在"} ${x.價 ?? "—"}` : x.價0 ? "錢不夠買 1 股" : "沒有換股日的收盤價"}</div>${策略警訊(x.代號)}${策略也在(策略, x.代號)}</div>
      <span class="amount">${x.賺 == null ? "—" : `<b class="${色(x.賺)}">${x.賺 >= 0 ? "+" : ""}${逗(Math.round(x.賺))} 元</b><small class="${色(x.賺)}">${號((x.賺 / x.花費) * 100, 1)}%</small>`}</span>
    </li>`;
  return `
    <div class="strategy-calc-sum">
      <div><span>每檔分到</span><b>約 ${策略錢(每檔)}</b></div>
      <div><span>買進花費</span><b>${策略錢(花費)}</b><small class="strategy-calc-note">共 ${有算.length} 檔</small></div>
      <div><span>${賣 ? "賣掉實拿" : "現在全賣實拿"}</span><b>${策略錢(實拿)}</b></div>
      <div><span>賺賠</span><b class="${色(賺)}">${賺 >= 0 ? "+" : ""}${逗(Math.round(賺))} 元</b>${花費 ? `<small class="${色(賺)}">${號((賺 / 花費) * 100, 2)}%</small>` : ""}</div>
    </div>
    ${只買 ? `<p class="ov-hint">只買名單前 ${只買} 檔：檔數少，單一檔的漲跌影響比較大，起伏會比回測（${策略.抱 ? 10 : 20} 檔）大。</p>` : ""}
    <ol class="strategy-list strategy-calc-list">${結果們.map(一列).join("")}</ol>
    <p class="ov-hint">假設 ${短日期(上.日期)} 收盤照名單買（實際要隔天開盤才買得到），到${賣 ? ` ${短日期(賣.日期)} ` : "今天"}收盤全部賣掉：已扣買進手續費、賣出手續費和證交稅，沒算股利。</p>`;
}

function 策略試算(策略) {
  if (策略.上次換股 && !策略.今天換股) return 策略持股試算(策略);
  const 每天換 = 策略.換股 === "每天";
  const 全部 = (每天換 ? 策略.名單.slice(0, 10) : 策略.名單).map((x) => x[0]);
  if (!全部.length) return `<p class="detail">今天名單是空的，沒有東西可以買。</p>`;
  const 只買 = 策略檔數 && 策略檔數 < 全部.length ? 策略檔數 : 0;
  const 名單 = 只買 ? 全部.slice(0, 只買) : 全部;
  const 投入 = 策略本金 * (策略.部位 ?? 1);
  // 突破策略沒選「只買前幾檔」時跟模擬一樣每檔 1/10（名單不到 10 檔就留現金）；其他都是平分給要買的
  const 每檔 = 投入 / (每天換 && !只買 ? 10 : 名單.length);
  const 結果們 = 名單.map((代號) => 策略算一檔(代號, 每檔));
  const 總花費 = 結果們.reduce((s, x) => s + x.花費, 0);
  const 總手續費 = 結果們.reduce((s, x) => s + x.手續費, 0);
  const 有買 = 結果們.filter((x) => x.股數 > 0);
  const 費率 = 總花費 > 總手續費 ? (總手續費 / (總花費 - 總手續費)) * 100 : 0;
  // 零股最低 1 元、整張最低 20 元：金額小的時候實際費率會比 0.0855% 高，高到 1.5 倍以上就提醒
  const 吃虧 = 費率 > 交易手續費率 * 100 * 1.5;
  const 一列 = (x, i) => `
    <li class="row clickable" data-code="${x.代號}">
      <span class="rank">${i + 1}</span>
      <div><span class="name">${策略名(x.代號)}</span><span class="code">${x.代號}</span>${策略族群(x.代號)}
        <div class="detail">${x.價 ? `收盤 ${x.價}` : "沒有今天的收盤價"}</div>${策略警訊(x.代號)}${策略也在(策略, x.代號)}</div>
      <span class="amount">${x.股數 ? `${股數字(x.股數)}<small>${策略錢(x.花費)}</small>` : `<small>${x.價 ? "錢不夠買 1 股" : "—"}</small>`}</span>
    </li>`;
  return `
    <div class="strategy-calc-sum">
      <div><span>每檔分到</span><b>約 ${策略錢(每檔)}</b></div>
      <div><span>實際花費</span><b>${策略錢(總花費)}</b><small class="strategy-calc-note">共 ${有買.length} 檔</small></div>
      <div><span>手續費合計</span><b class="${吃虧 ? "ov-warn" : ""}">${策略錢(總手續費)}</b></div>
      <div><span>剩下現金</span><b>${策略錢(策略本金 - 總花費)}</b></div>
    </div>
    ${策略.部位 < 1 ? `<p class="ov-hint">大盤在 200 日線之下，這個策略只放一半資金（${策略錢(投入)}），另一半留現金。</p>` : ""}
    ${只買 ? `<p class="ov-hint">只買名單前 ${只買} 檔：檔數少，單一檔的漲跌影響比較大，起伏會比回測（${每天換 || 策略.抱 ? 10 : 20} 檔）大。</p>` : ""}
    ${吃虧 ? `<p class="ov-hint strategy-calc-warn">每檔金額比較小，最低手續費讓實際手續費變成約 ${費率.toFixed(3)}%（六折應該是 0.0855%），賣出時也一樣。可以少買幾檔，讓每檔金額大一點。</p>` : ""}
    <details class="ov-levels">
      <summary>看每檔買幾股</summary>
      <ol class="strategy-list strategy-calc-list">${結果們.map(一列).join("")}</ol>
      <p class="ov-hint">用今天收盤價估算，實際要看下單時的價格。手續費用 6 折（0.0855%）算：整張最低 20 元、零股最低 1 元。不滿 1 張（1,000 股）的是零股，要用券商 App 的「零股交易」下單；「1 張 230 股」要分成整股、零股兩筆下單。</p>
    </details>`;
}

// 本金按鈕＋自訂金額＋只買前幾檔，改了就重畫試算那一塊（和模擬績效換算）
function 策略本金區(策略) {
  const 檔數們 = 策略可選檔數(策略);
  return `
    <div class="dialog-subtitle">${策略.上次換股 && !策略.今天換股
      ? `照本金試算：${短日期(策略.上次換股.日期)} ${策略.抱 ? "" : "換股時"}照名單買，到${策略賣出(策略) ? ` ${短日期(策略賣出(策略).日期)} 賣掉` : "今天"}賺多少`
      : "照本金試算：用今天的名單買，每檔買幾股"}</div>
    <div class="strategy-capital">
      <div class="etf-sub">${策略本金選項.map((n) =>
        `<button data-capital="${n}" class="${n === 策略本金 ? "active" : ""}">${策略本金字(n)}</button>`).join("")}</div>
      <label class="strategy-capital-input">自訂 <input type="number" min="1000" step="1000" inputmode="numeric" value="${策略本金}" aria-label="自訂本金（元）"> 元</label>
    </div>
    ${檔數們.length > 1 ? `
    <div class="strategy-capital">
      <span class="strategy-capital-label">買幾檔</span>
      <div class="etf-sub">${檔數們.map((n) =>
        `<button data-count="${n}" class="${n === (檔數們.includes(策略檔數) ? 策略檔數 : 0) ? "active" : ""}">${n ? `前 ${n} 檔` : "全部"}</button>`).join("")}</div>
    </div>` : ""}
    <div id="strategy-calc">${策略試算(策略)}</div>`;
}

function 策略重畫試算(策略) {
  const 視窗 = document.getElementById("strategy-dialog");
  const 檔數們 = 策略可選檔數(策略);
  const 選的 = 檔數們.includes(策略檔數) ? 策略檔數 : 0;
  視窗.querySelectorAll("[data-capital]").forEach((b) => b.classList.toggle("active", Number(b.dataset.capital) === 策略本金));
  視窗.querySelectorAll("[data-count]").forEach((b) => b.classList.toggle("active", Number(b.dataset.count) === 選的));
  const 框 = 視窗.querySelector(".strategy-capital-input input");
  if (框 && Number(框.value) !== 策略本金) 框.value = 策略本金;
  視窗.querySelector("#strategy-calc").innerHTML = 策略試算(策略);
  策略畫();   // 卡片上「照你的設定」的報酬跟著換
  視窗.querySelector("#strategy-perf-box").innerHTML = 策略績效區(策略);
  const 重複框 = 視窗.querySelector("#strategy-same-box"), 開著 = !!重複框.querySelector("details[open]");
  重複框.innerHTML = 策略重複區(策略);
  if (開著) 重複框.querySelector("details")?.setAttribute("open", "");   // 原本點開的，重畫後還是開著
}

function 策略設本金(策略, 金額) {
  if (!(金額 >= 1000)) return;
  策略本金 = Math.round(金額);
  try { localStorage.setItem(策略本金存檔名, String(策略本金)); } catch {}
  策略重畫試算(策略);
}

function 策略設檔數(策略, 檔數) {
  策略檔數 = 檔數;
  try { localStorage.setItem(策略檔數存檔名, String(策略檔數)); } catch {}
  策略重畫試算(策略);
}

// 模擬績效換成錢：如果從開始那天投入「本金」，現在大約多少
function 策略模擬換算(策略) {
  const 淨值們 = 策略選的模擬(策略).淨值們;
  const 現在 = 策略本金 * 淨值們[淨值們.length - 1][1];
  const 賺 = 現在 - 策略本金;
  return `如果從 ${短日期(策略.模擬.開始)} 投入 ${策略本金字(策略本金)}，現在約 <b>${策略錢(現在)}</b>（<span class="${色(賺)}">${賺 >= 0 ? "+" : ""}${逗(Math.round(賺))} 元</span>）`;
}

// 持股如果都是同一天買的，標題寫一次就好；不同天就說「滑過去看買進日」
function 策略進場日(持股) {
  const 日們 = new Set(持股.map((x) => x[2]));
  if (!持股.length) return "";
  return 日們.size === 1 ? `，${短日期([...日們][0])} 買進` : "";
}

function 策略持股晶片(持股) {
  return 持股.length ? `<ol class="high-chips">${持股.map(([代號, , 進場, 報酬]) => `
      <li class="clickable" data-code="${代號}" title="${短日期(進場)} 買進">${策略名(代號)}<span class="code">${代號}</span><b class="${色(報酬)}">${號(報酬, 1)}%</b>${策略警訊名們(代號).length ? `<span class="tag danger" title="${策略警訊名們(代號).join("、")}">警訊</span>` : ""}</li>`).join("")}</ol>`
    : `<p class="detail">目前空手</p>`;
}

// 每月換股的策略：模擬持股、今天的名單都收起來，點開才看；名單不是換股日就標「預覽」
function 策略月視窗名單(策略, 持股) {
  const 變 = 策略名單變化(策略);
  const 名單 = `<ol class="strategy-list">${策略.名單.map((x, i) => 策略一列(策略, x, i + 1)).join("")}</ol>`;
  const 預覽 = 策略.今天換股 ? "" : 策略.抱 ? `
    <p class="ov-hint">只是預覽：這個策略一個月只買一次（下次：${策略.下次換股}），那天會換成新一個月的營收再選一次，名單可能換掉一大半。現在才照這份名單買，不是這個策略回測過的做法。</p>` : `
    <p class="ov-hint">只是預覽：名單每天照最新股價重排，但策略只在換股日照名單買賣（下次：${策略.下次換股}）。${策略.換股 === "11號" ? "換股那天會換成新一個月的營收再篩一次，名單可能換掉一大半。" : "換股那天會用當天的資料重新篩一次。"}
    ${變.新.length ? `目前名單有 ${變.新.length} 檔不在持股裡、持股有 ${變.走.length} 檔已經不在名單上。` : "目前名單跟持股一樣。"}</p>`;
  return `
    ${策略.抱 ? `<p class="ov-hint">${策略短抱狀況(策略)}。下次買進：${策略.下次換股}。</p>` : ""}
    <details class="ov-levels strategy-fold">
      <summary>模擬持股（${持股.length} 檔${策略進場日(持股)}；數字是買進以來的報酬）</summary>
      ${策略持股晶片(持股)}
    </details>
    <details class="ov-levels strategy-fold" ${策略.今天換股 ? "open" : ""}>
      <summary>今天的名單（${策略.名單.length} 檔${策略.今天換股 ? "；今天是換股日" : "；預覽"}）</summary>
      ${預覽}${策略警訊說明(策略)}${名單}
    </details>`;
}

// 模擬績效：從上線那天開始、照規則買賣的累積報酬（不是年化）；選了 3／5／10 檔就換成只買前 N 檔的模擬
function 策略績效區(策略) {
  const N = 策略選的檔數(策略);
  const 模擬 = 策略選的模擬(策略);
  const [報酬, 大盤] = 策略績效(模擬);
  const 現金 = N ? 0 : 策略.模擬.現金;
  return `
    <div class="dialog-subtitle">模擬績效（從 ${短日期(模擬.開始)} 開始累積，${N ? `只買名單前 ${N} 檔` : `買名單全部 ${策略.換股 === "每天" ? "最多 10" : (策略.上次換股?.名單.length || 20)} 檔`}，1 元照規則買賣、扣成本）</div>
    <p class="strategy-perf">策略 <b class="${色(報酬)}">${號(報酬, 2)}%</b>${大盤 != null ? `　加權指數 <b class="${色(大盤)}">${號(大盤, 2)}%</b>` : ""}${現金 > 0.01 ? `　現金 ${(現金 * 100).toFixed(0)}%` : ""}</p>
    <p class="detail" id="strategy-money">${策略模擬換算(策略)}</p>
    ${策略小圖(模擬)}`;
}

function 策略打開(第幾個) {
  const 策略 = 策略資料.策略們[第幾個];
  const 持股 = 策略.模擬.持股;
  document.getElementById("strategy-detail").innerHTML = `
    <div class="dialog-head">
      <div>
        <div class="dialog-title">${策略.名稱}</div>
        <div class="tile-sub">${策略.說明}</div>
      </div>
      <button class="dialog-close" aria-label="關閉">✕</button>
    </div>

    ${策略波動說明(策略)}
    <div id="strategy-perf-box">${策略績效區(策略)}</div>

    ${策略本金區(策略)}

    <div id="strategy-same-box">${策略重複區(策略)}</div>
    ${策略.上次換股 ? 策略月視窗名單(策略, 持股) : `
    <div class="dialog-subtitle">模擬持股（${持股.length} 檔${策略進場日(持股)}；數字是買進以來的報酬）</div>
    ${策略持股晶片(持股)}

    ${策略.換股 === "每天" ? `<p class="ov-hint">${策略突破狀況(策略)}。</p>` : ""}

    <div class="dialog-subtitle">今天的名單（${策略.名單.length} 檔${策略.換股 === "每天" ? "" : "；今天是換股日"}）</div>
    ${策略.換股 === "每天" ? `<p class="ov-hint">名單每天都會變，但已經買的不會跟著換：每檔抱滿 10 個交易日才賣，空出位置才從當天名單由上往下買。</p>` : ""}
    ${策略警訊說明(策略)}
    <ol class="strategy-list">${策略.名單.map((x, i) => 策略一列(策略, x, i + 1)).join("")}</ol>`}
    ${!策略.上次換股 && 策略.移出.length ? `
      <div class="dialog-subtitle">跟上一個交易日比，移出名單</div>
      <ol class="high-chips">${策略.移出.map((代號) => `<li class="clickable" data-code="${代號}">${策略名(代號)}<span class="code">${代號}</span></li>`).join("")}</ol>` : ""}
    <p class="detail strategy-warn">回測年化 ${號(策略.回測[0], 1)}%、最大回落 ${策略.回測[1].toFixed(1)}%（2014～2026 年、扣成本、含股利）。回測是過去的結果，不保證未來，也不是投資建議。</p>`;
  const 視窗 = document.getElementById("strategy-dialog");
  視窗.showModal();
  視窗.querySelector(".dialog-close").onclick = () => 視窗.close();
  視窗.querySelectorAll("[data-capital]").forEach((按鈕) => {
    按鈕.onclick = () => 策略設本金(策略, Number(按鈕.dataset.capital));
  });
  視窗.querySelectorAll("[data-count]").forEach((按鈕) => {
    按鈕.onclick = () => 策略設檔數(策略, Number(按鈕.dataset.count));
  });
  // 自訂金額：打完按 Enter 或離開輸入框才算（打字打到一半不要一直重算）
  視窗.querySelector(".strategy-capital-input input").onchange = (事件) => 策略設本金(策略, Number(事件.target.value));
}

function 策略畫() {
  const 資料 = 策略資料;
  const [加權, 均線] = 資料.大盤;
  const 大盤句 = 加權 && 均線
    ? `加權指數 ${兩位小數(加權)}，${資料.大盤空頭 ? `<b class="down">在 200 日線（${兩位小數(均線)}）之下</b>，季節切換只放一半資金` : `在 200 日線（${兩位小數(均線)}）之上`}。`
    : "";
  document.getElementById("strategy-note").innerHTML =
    `資料日期 ${短日期(資料.日期)}，營收用 ${資料.營收月份.replace("-", " 年 ")} 月（每月 11 號以後才換成上個月的）。${大盤句}` +
    `名單每天更新；模擬只在換股日照名單買賣（突破 20 日新高是每檔抱 10 個交易日，有空位才買新的；營收公布後短抱是每月買一次，抱 10 個交易日就賣）。回測是歷史，不是投資建議。`;
  document.getElementById("strategy-tiles").innerHTML = 資料.策略們.map(策略卡片).join("");
  document.querySelectorAll("#strategy-tiles [data-strategy]").forEach((卡片) => {
    卡片.onclick = () => 策略打開(Number(卡片.dataset.strategy));
  });
}

// 點視窗外面的暗色區域也能關掉
document.getElementById("strategy-dialog").addEventListener("click", (事件) => {
  if (事件.target.id === "strategy-dialog") 事件.target.close();
});

策略畫();
