// 個股總覽的「支撐壓力」區塊：用近 60 日收盤、成交量算支撐、壓力，再看上方套牢、融資、法人估計賣壓
// 資料是 data-chart.js（走勢資料，打開個股總覽才載入，chart.js 的 走勢載入）：
//   [收盤們, 外資們, 投信們, 張數們, 融資們, [52 週高, 52 週低, 年線]]（最後一個是 走勢圖.py 另外算的）
// stock.js 的 打開總覽 先放 支撐區塊(代號)，資料載入完再呼叫 支撐畫(代號) 填內容
// 回測（2013～2026，回測資料在本機 backtest/）：套牢少、站上年線的股票，之後 20 天平均只好一點點，只能當參考
// 這個檔案最上層的名字都用「支撐」開頭，避免跟其他檔案撞名

const 支撐範圍 = 0.15;     // 只看現價上下 15% 內的價位，太遠的參考價值不大
const 支撐區間寬 = 0.02;   // 成交密集區：每 2% 一格，看哪一格成交最多

function 支撐區塊(代號) {
  return `
    <section class="ov-section" data-support-code="${代號}">
      <h3>支撐壓力 <small>用近 60 日收盤估算，只供參考</small></h3>
      <div class="sr-box"><p class="note">載入中…</p></div>
    </section>`;
}

const 支撐平均 = (值們) => 值們.reduce((a, b) => a + b, 0) / 值們.length;

// 成交密集區：把近 60 天的成交量照收盤價分格，找現價上方（下方）15% 內成交最多的一格
function 支撐密集區(收們, 量們, 現價, 方向) {
  const 格們 = new Map();
  收們.forEach((價, i) => {
    if (價 == null || !量們[i]) return;
    const 格 = Math.floor(Math.log(價 / 現價) / Math.log(1 + 支撐區間寬));
    格們.set(格, (格們.get(格) || 0) + 量們[i]);
  });
  const 總量 = [...格們.values()].reduce((a, b) => a + b, 0);
  let 最多 = null;
  for (const [格, 量] of 格們) {
    const 中間價 = 現價 * (1 + 支撐區間寬) ** (格 + 0.5);
    const 在範圍 = 方向 > 0 ? 中間價 > 現價 * 1.005 && 中間價 <= 現價 * (1 + 支撐範圍)
                          : 中間價 < 現價 * 0.995 && 中間價 >= 現價 * (1 - 支撐範圍);
    if (在範圍 && (!最多 || 量 > 最多.量)) 最多 = { 價: 中間價, 量 };
  }
  return 最多 && 最多.量 / 總量 >= 0.08 ? 最多 : null;   // 至少佔 8% 才算「密集」
}

// 算出所有參考價位，分成壓力（現價之上）、支撐（現價之下），各取最近的 3 個
function 支撐算(數列) {
  const [收們, 外們, 投們, 量們, 融們, 一年] = 數列;
  const 有價 = 收們.filter((v) => v != null);
  const 現價 = 收們[收們.length - 1];
  if (現價 == null || 有價.length < 20) return null;

  const 價位們 = [];
  const 加 = (價, 名稱) => { if (價) 價位們.push({ 價, 名稱 }); };
  加(Math.max(...有價), "60 日高點");
  加(Math.min(...有價), "60 日低點");
  加(支撐平均(有價.slice(-20)), "20 日線");
  if (有價.length >= 60) 加(支撐平均(有價.slice(-60)), "60 日線");
  if (一年) {
    加(一年[0], "52 週高點");
    加(一年[1], "52 週低點");
    加(一年[2], "年線");
  }
  const 上密 = 支撐密集區(收們, 量們, 現價, 1);
  const 下密 = 支撐密集區(收們, 量們, 現價, -1);
  if (上密) 加(上密.價, "成交密集區");
  if (下密) 加(下密.價, "成交密集區");

  const 範圍內 = 價位們.filter((x) => Math.abs(x.價 / 現價 - 1) <= 支撐範圍);
  const 壓力們 = 範圍內.filter((x) => x.價 > 現價 * 1.003).sort((a, b) => a.價 - b.價);
  const 支撐們 = 範圍內.filter((x) => x.價 < 現價 * 0.997).sort((a, b) => b.價 - a.價);

  // 賣壓
  let 總量 = 0, 上方量 = 0, 近上方量 = 0;
  收們.forEach((價, i) => {
    if (價 == null || !量們[i]) return;
    總量 += 量們[i];
    if (價 > 現價) 上方量 += 量們[i];
    if (價 > 現價 && 價 <= 現價 * 1.1) 近上方量 += 量們[i];
  });
  const 近5 = (數) => (數 || []).slice(-5).filter((v) => v != null);
  const 融資有 = (融們 || []).filter((v) => v != null);
  const 融資5日 = 融資有.length >= 6 ? 融資有[融資有.length - 1] - 融資有[融資有.length - 6] : null;
  const 法人5日 = 近5(外們).reduce((a, b) => a + b, 0) + 近5(投們).reduce((a, b) => a + b, 0);

  return {
    現價, 壓力們: 支撐合併(壓力們).slice(0, 3), 支撐們: 支撐合併(支撐們).slice(0, 3),
    套牢: 總量 ? 上方量 / 總量 : 0, 近套牢: 總量 ? 近上方量 / 總量 : 0,
    融資5日, 法人5日, 年線: 一年 ? 一年[2] : null,
  };
}

// 很接近的價位（差不到 1%）合成一個，名稱寫在一起，例如「20 日線、成交密集區」
function 支撐合併(價位們) {
  const 結果 = [];
  for (const x of 價位們) {
    const 前 = 結果[結果.length - 1];
    if (前 && Math.abs(x.價 / 前.價 - 1) < 0.01) {
      if (!前.名稱.includes(x.名稱)) 前.名稱 += `、${x.名稱}`;
    } else 結果.push({ ...x });
  }
  return 結果;
}

const 支撐價 = (n) => (n >= 100 ? n.toFixed(1) : n.toFixed(2));

function 支撐一列(x, 現價) {
  const 距 = (x.價 / 現價 - 1) * 100;
  return `<li><b>${支撐價(x.價)}</b><span class="sr-dist">${號(距, 1)}%</span><span class="sr-name">${x.名稱}</span></li>`;
}

function 支撐畫(代號) {
  走勢載入().then(() => {
    const 區 = document.querySelector(`[data-support-code="${代號}"] .sr-box`);
    const 數列 = 走勢資料.全部[代號];
    if (!區) return;
    const 結果 = 數列 && 支撐算(數列);
    if (!結果) { 區.innerHTML = `<p class="note">資料不夠，算不出支撐壓力。</p>`; return; }
    const { 現價, 壓力們, 支撐們, 套牢, 近套牢, 融資5日, 法人5日, 年線 } = 結果;

    const 套牢程度 = 套牢 >= 0.45 ? ["重", "ov-danger"] : 套牢 >= 0.2 ? ["中", "ov-warn"] : ["輕", ""];
    const 句們 = [];
    if (壓力們.length) 句們.push(`往上第一道壓力在 ${支撐價(壓力們[0].價)}（${壓力們[0].名稱}），還有 ${號((壓力們[0].價 / 現價 - 1) * 100, 1)}%`);
    else 句們.push("上方 15% 內沒有明顯壓力（接近或正在創新高）");
    if (支撐們.length) 句們.push(`往下第一道支撐在 ${支撐價(支撐們[0].價)}（${支撐們[0].名稱}）`);
    if (年線) 句們.push(現價 >= 年線 ? "股價在年線之上" : "股價在年線之下");

    區.innerHTML = `
      <div class="sr-cols">
        <div><div class="sr-title">壓力（上方）</div>
          <ul class="sr-list">${壓力們.map((x) => 支撐一列(x, 現價)).join("") || `<li class="detail">15% 內沒有</li>`}</ul></div>
        <div><div class="sr-title">支撐（下方）</div>
          <ul class="sr-list">${支撐們.map((x) => 支撐一列(x, 現價)).join("") || `<li class="detail">15% 內沒有</li>`}</ul></div>
      </div>
      <div class="ov-cells sr-cells">
        <div><span>上方套牢（近 60 日）</span><b class="${套牢程度[1]}">${(套牢 * 100).toFixed(0)}%・${套牢程度[0]}</b></div>
        <div><span>融資 5 日增減</span><b>${融資5日 == null ? "—" : `${號逗(融資5日)} 張`}</b></div>
        <div><span>外資＋投信 5 日</span><b class="${色(法人5日)}">${號逗(法人5日)} 張</b></div>
      </div>
      <p class="detail sr-note">${句們.join("；")}。上方套牢＝近 60 天在現價之上成交的張數比例（現價上方 10% 內佔 ${(近套牢 * 100).toFixed(0)}%），
        這些人目前虧錢，漲回成本時容易賣出。回測 14 年：套牢少、站上年線的股票之後表現只好一點點，請當參考就好。</p>`;
  }).catch(() => {
    const 區 = document.querySelector(`[data-support-code="${代號}"] .sr-box`);
    if (區) 區.innerHTML = `<p class="note">資料載入失敗，請稍後再試。</p>`;
  });
}
