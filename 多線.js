// 好幾條線疊在一起的走勢圖：個股比較（比較.js）、我的資產走勢（資產.js）共用
//   多線抓收盤()：一次拿好幾檔的收盤價，日期對齊、減資和分割的跳空先還原
//   多線圖()：畫圖，滑過看那天每條線的數字（滑過用 chart.js 的 走勢滑過）
// 用到 chart.js 的：走勢載入、走勢載入長、走勢長日期、走勢路徑、走勢滑過、走勢固定高度；排在 chart.js 後面；名字都用「多線」開頭

// 減資、分割會讓股價一天跳很多：股票一天最多漲跌 10%，超過 10.5% 就當作沒漲沒跌，以前的價格等比例調整（跟 證交所.py 的 還原收盤們 一樣）
//   ETF 有的沒有漲跌幅限制（國外的、槓桿的），放寬到 25%；除息的小跌不調整
function 多線還原(收們, 代號) {
  const 門檻 = 是ETF(代號) ? 0.25 : 0.105;
  const 結果 = [...收們];
  let 倍數 = 1, 後 = null;
  for (let i = 收們.length - 1; i >= 0; i--) {
    const c = 收們[i];
    if (c == null) continue;
    if (後 != null && Math.abs(後 / c - 1) > 門檻) 倍數 *= 後 / c;
    結果[i] = c * 倍數;
    後 = c;
  }
  return 結果;
}

// 回傳 {日期們, 收們: {代號: 還原過的收盤}, 原收們: {代號: 原本的收盤}}；沒有資料的那天是 null
//   60 天以內只用 data-chart.js；更長的再下載每一檔的 chart-long（新股票可能沒有，就只有最近 60 天）
async function 多線抓收盤(代號們, 天數) {
  await 走勢載入();
  const 近日們 = 走勢資料.日期們;
  const 長們 = 天數 > 近日們.length
    ? await Promise.all(代號們.map((代號) => 走勢載入長(代號).catch(() => null))) : 代號們.map(() => null);
  const 舊日們 = (長們.find(Boolean)?.[0] || []).filter((日) => 日 < 近日們[0]);
  const 日期們 = [...舊日們, ...近日們].slice(-天數);
  const 收們 = {}, 原收們 = {};
  代號們.forEach((代號, k) => {
    const 價 = new Map();
    if (長們[k]) 長們[k][0].forEach((日, i) => 價.set(日, 長們[k][1][0][i]));
    (走勢資料.全部[代號]?.[0] || []).forEach((v, i) => 價.set(近日們[i], v));
    原收們[代號] = 日期們.map((日) => 價.get(日) ?? null);
    收們[代號] = 多線還原(原收們[代號], 代號);
  });
  return { 日期們, 收們, 原收們 };
}

// 顏色刻意避開紅綠（紅綠只給漲跌），第一條是網站的藍綠色
const 多線顏色們 = ["var(--accent)", "var(--yellow)", "var(--violet)", "var(--fuchsia)"];

// 畫進 區（一個空的 div）。線們：[{名, 值們, 色, 虛線?}]；寫(數值)＝那個數字怎麼寫；零線＝在 0 畫一條線
//   SVG 的座標＝實際像素，手機上的字才不會縮小
function 多線圖(區, { 日期們, 線們, 寫, 零線 = false, 高 = 230, 說明 }) {
  const 天數 = 日期們.length;
  const 寬 = Math.max(280, Math.round(區.clientWidth));
  const 右 = 62, 上 = 12, 下 = 高 - 24, 圖寬 = 寬 - 右;
  const 有值 = 線們.flatMap((線) => 線.值們.filter((v) => v != null)).concat(零線 ? [0] : []);
  let 低 = Math.min(...有值), 高值 = Math.max(...有值);
  if (高值 - 低 < 1e-9) { 高值 += 1; 低 -= 1; }
  const 間隔 = 圖寬 / 天數;
  const X = (i) => 間隔 * (i + 0.5);
  const Y = (v) => 下 - ((v - 低) / (高值 - 低)) * (下 - 上);
  // 格線：最高、最低；有零線就加 0（離最高、最低太近就不寫字，免得疊在一起）
  const 刻度們 = [高值, 低];
  if (零線 && Math.abs(Y(0) - Y(高值)) > 14 && Math.abs(Y(0) - Y(低)) > 14) 刻度們.push(0);
  const 格線 = 刻度們.map((v) => `<line class="chart-grid" x1="0" x2="${圖寬}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/>
    <text class="chart-label" x="${圖寬 + 6}" y="${(Y(v) + 4).toFixed(1)}">${寫(v)}</text>`).join("");
  const 日標 = [...new Set([0, Math.floor((天數 - 1) / 2), 天數 - 1])].map((i, k, 全) =>
    `<text class="chart-date" x="${X(i).toFixed(1)}" y="${高 - 5}" text-anchor="${k === 0 ? "start" : k === 全.length - 1 ? "end" : "middle"}">${天數 > 70 ? 日期們[i].slice(0, 7).replace("-", "/") : 月日(日期們[i])}</text>`).join("");
  區.innerHTML = `
    <div class="chart-info multi-info"></div>
    <svg class="chart multi-chart" viewBox="0 0 ${寬} ${高}" role="img" aria-label="${跳脫(說明)}">
      ${格線}
      ${線們.map((線) => `<path class="multi-line ${線.虛線 ? "dash" : ""}" data-line="${跳脫(線.名)}" style="stroke:${線.色}" d="${走勢路徑(線.值們, X, Y)}"/>`).join("")}
      ${日標}
      <line class="chart-cross" y1="${上}" y2="${下}" visibility="hidden"/>
      <circle class="chart-dot" r="4" visibility="hidden"/>
      <rect class="chart-touch" x="0" y="0" width="${圖寬}" height="${高}"/>
    </svg>`;
  const 資訊 = 區.querySelector(".multi-info");
  const 內容 = (i) => `<span class="chart-day">${短日期(日期們[i])}</span>` + 線們.map((線) =>
    `<span><i class="multi-key ${線.虛線 ? "dash" : ""}" style="border-color:${線.色}"></i>${跳脫(線.名)} <b>${線.值們[i] == null ? "—" : 寫(線.值們[i])}</b></span>`).join("");
  走勢固定高度(資訊, 內容, 天數);
  走勢滑過(區.querySelector("svg"), {
    寬, 天數, 間隔, X, Y, 值們: 線們[0].值們,
    寫文字: (i) => { 資訊.innerHTML = 內容(i ?? 天數 - 1); },   // 沒滑過時寫最新一天
    線們: 線們.map((線) => ({ 名: 線.名, 值們: 線.值們, Y, 字: 寫 })),
  });
}
