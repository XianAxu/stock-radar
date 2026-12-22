// 個股總覽的三個補充區塊＋給選股篩選、持股健檢用的小工具
//   1. 更多籌碼：借券賣出餘額、外資持股比例、當沖比（data-chips.js，籌碼補充.py 每天更新）
//   2. 公司活動：庫藏股、法說會（data-events.js，公司活動.py 每天更新）
//   3. 財報季度趨勢：最近 5 季的單季毛利率、營業利益率、每股盈餘（data-finance-trend.js，財報趨勢.py）
// stock.js 的 打開總覽 會呼叫這裡的 補充區塊XX()；資料檔沒載入時，每個函式都回傳空字串，不影響其他區塊
// 排在 stock.js 後面、filter.js 和 健檢.js 前面；這個檔案最上層的名字都用「補充」開頭

const 補充籌碼 = (代號) => (typeof 籌碼補充資料 !== "undefined" ? 籌碼補充資料.全部[代號] : null);
const 補充活動有 = typeof 公司活動資料 !== "undefined";
const 補充趨勢 = (代號) => (typeof 財報趨勢資料 !== "undefined" ? 財報趨勢資料.全部[代號] : null);

// 最新一季跟去年同一季比：毛利率、營益率差幾個百分點，EPS 差幾元 → { 毛利差, 營益差, EPS, 去年EPS, EPS差 }
function 補充趨勢比較(代號) {
  const t = 補充趨勢(代號);
  if (!t) return null;
  const 差 = (列) => (列[4] != null && 列[0] != null ? 列[4] - 列[0] : null);
  return { 毛利差: 差(t[0]), 營益差: 差(t[1]), EPS: t[2][4], 去年EPS: t[2][0], EPS差: 差(t[2]) };
}

// 季的短寫法："2026Q3" → "26Q3"
const 補充季字 = (季) => 季.slice(2);

// ===== 1. 更多籌碼 =====
function 補充區塊籌碼(代號) {
  const c = 補充籌碼(代號);
  if (!c) return "";
  const [借券, 借今, 借幾日, 外資, 外資變, 當沖] = c;
  const 幾 = 籌碼補充資料.幾日;
  const 張 = (n) => (n == null ? "<b>—</b>" : `<b>${逗(n)} 張</b>`);
  // 借券賣出是放空：增加不是好事，但也不一定是壞事（可能是避險），所以只用一般顏色，不標紅綠
  const 增減 = (n) => (n == null ? "<b>—</b>" : `<b>${號逗(n)} 張</b>`);
  const 市場當沖 = 籌碼補充資料.當沖[個股市場(代號) === "上櫃" ? 1 : 0];
  return `
    <section class="ov-section">
      <h3>更多籌碼 <small>${籌碼補充資料.日期}</small></h3>
      <div class="ov-cells">
        <div><span>外資持股比例</span><b>${外資 == null ? "—" : 外資.toFixed(2) + "%"}</b></div>
        <div><span>外資持股 ${幾} 日變化（百分點）</span><b class="${色(外資變 ?? 0)}">${外資變 == null ? "—" : 號(外資變)}</b></div>
        <div><span>當沖比</span><b class="${當沖 != null && 當沖 >= 40 ? "ov-warn" : ""}">${當沖 == null ? "—" : 當沖.toFixed(1) + "%"}</b></div>
        <div><span>借券賣出餘額</span>${張(借券)}</div>
        <div><span>借券今日增減</span>${增減(借今)}</div>
        <div><span>借券 ${幾} 日增減</span>${增減(借幾日)}</div>
      </div>
      <p class="ov-hint">外資持股比例＝全體外資持有這檔幾 %，看長期方向比單日買賣超清楚。當沖比＝今天成交量裡當天買賣掉的比例（${個股市場(代號) || "上市"}平均 ${市場當沖}%），很高代表量大不一定有人長抱（黃色＝40% 以上）。借券賣出＝法人借股票來賣，有時是看壞、有時只是避險。</p>
    </section>`;
}

// ===== 2. 公司活動：庫藏股、法說會 =====
const 補充買回目的 = { 1: "轉讓給員工", 2: "股權轉換", 3: "維護公司信用及股東權益" };

function 補充區塊活動(代號) {
  if (!補充活動有) return "";
  const 今天 = 公司活動資料.日期;
  const 買回們 = 公司活動資料.庫藏股[代號] || [];
  const 法說們 = 公司活動資料.法說會[代號] || [];
  if (!買回們.length && !法說們.length) return "";

  const 買回列 = 買回們.map(([決議, 目的, 預定, 低, 高, 起, 迄, 完畢, 已買]) => {
    const 狀態 = 完畢 === "Y" ? "已結束" : 起 > 今天 ? "還沒開始" : "買回中";
    const 結果 = 完畢 === "Y" && 已買 != null ? `，實際買回 ${逗(已買)} 張（${預定 ? Math.round((已買 / 預定) * 100) : 0}%）` : "";
    return `<li><span class="tag ${狀態 === "買回中" ? "up" : "neutral"}">${狀態}</span>
      ${月日(起)}～${月日(迄)} 預定買回 <b>${逗(預定)} 張</b>，價格 ${低}～${高} 元${結果}
      <small>（${月日(決議)} 董事會決議・${補充買回目的[目的] || "其他"}）</small></li>`;
  }).join("");

  const 法說列 = 法說們.map(([日期, 時間, 地點, 摘要]) => `
    <li><span class="tag ${日期 >= 今天 ? "accent" : "neutral"}">${日期 >= 今天 ? "即將舉行" : "已舉行"}</span>
      <b>${短日期(日期)} ${跳脫(時間)}</b> ${跳脫(摘要 || "")}<small>${地點 ? `（${跳脫(地點)}）` : ""}</small></li>`).join("");

  return `
    <section class="ov-section">
      <h3>公司活動 <small>庫藏股、法說會</small></h3>
      ${買回列 ? `<div class="dialog-subtitle">庫藏股（公司買回自家股票）</div><ul class="event-list">${買回列}</ul>` : ""}
      ${法說列 ? `<div class="dialog-subtitle">法人說明會</div><ul class="event-list">${法說列}</ul>` : ""}
      <p class="ov-hint">庫藏股：公司拿錢在市場上買回自己的股票，常被當成公司覺得股價偏低的訊號，但公司不一定會買滿。法說會：公司向法人報告營運和展望，前後股價常有波動。</p>
    </section>`;
}

// ===== 3. 財報季度趨勢 =====
function 補充區塊趨勢(代號) {
  if (typeof 財報趨勢資料 === "undefined" && !延後好了) return 區塊載入中("ov-trend", "財報季度趨勢", 代號);
  const t = 補充趨勢(代號);
  if (!t || t[0].every((x) => x == null)) return "";
  const 季們 = 財報趨勢資料.季們;
  const 比 = 補充趨勢比較(代號);
  // 每一列：最後一格（最新一季）跟第一格（去年同一季）比，好轉紅、變差綠
  const 一列 = (名稱, 值們, 格式) => {
    const 新 = 值們[4], 舊 = 值們[0];
    const 類 = 新 != null && 舊 != null && 新 !== 舊 ? (新 > 舊 ? "up" : "down") : "";
    return `<tr><th>${名稱}</th>${值們.map((v, i) => `<td class="${i === 4 ? 類 : ""}">${v == null ? "—" : 格式(v)}</td>`).join("")}</tr>`;
  };
  const 句 = [];
  if (比.毛利差 != null) 句.push(`單季毛利率比去年同期 <b class="${色(比.毛利差)}">${號(比.毛利差, 1)} 個百分點</b>`);
  if (比.EPS != null && 比.去年EPS != null) 句.push(`單季 EPS ${比.去年EPS.toFixed(2)} → <b class="${色(比.EPS差)}">${比.EPS.toFixed(2)} 元</b>`);
  return `
    <section class="ov-section">
      <h3>財報季度趨勢 <small>單季數字・${補充季字(季們[0])}～${補充季字(季們[4])}</small></h3>
      ${句.length ? `<div class="ov-streak">${句.join("・")}</div>` : ""}
      <div class="trend-table-wrap"><table class="trend-table">
        <thead><tr><th></th>${季們.map((q) => `<th>${補充季字(q)}</th>`).join("")}</tr></thead>
        <tbody>
          ${一列("毛利率", t[0], (v) => v.toFixed(1) + "%")}
          ${一列("營益率", t[1], (v) => v.toFixed(1) + "%")}
          ${一列("EPS", t[2], (v) => v.toFixed(2))}
        </tbody>
      </table></div>
      <p class="ov-hint">單季＝只算那一季（財報公布的是今年累計，這裡已經換算）。最右邊一格跟最左邊（去年同一季）比：紅＝變好、綠＝變差；跟去年同季比才不會受淡旺季影響。</p>
    </section>`;
}
