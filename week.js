// 本週回顧：這一週（週一到最新一個交易日）市場、族群、個股、法人的整理
// 資料：data-week.js（本週回顧.py：每檔股票本週漲幅、外資投信累計）＋ data-sector.js（族群輪動.py：全市場、族群本週漲跌）
// 用到 工具.js 的：號、色、逗、號逗、兩位小數、短日期；stock.js 的：個股名稱；sector.js 的：打開族群；market.js 的：市場卡片、市場數、市場大盤、市場點
// 這個檔案最上層的名字都用「週」開頭，避免跟其他檔案撞名

// ===== 1. 基本設定 =====
const 週最少張數 = 500;   // 個股漲跌排行只列本週平均每天成交 500 張以上的，避免冷門股洗版
const 週排行數量 = 10;
const 週族群數量 = 4;     // 族群先顯示最強、最弱各 4 個，其他點開再看

// 每檔股票併成一筆：{代號, 名稱, 漲幅, 日均張數, 外資, 投信, 收盤}
const 週股票們 = Object.entries(週資料.全部)
  .filter(([代號]) => 個股名稱[代號])
  .map(([代號, [漲幅, 日均張數, 外資, 投信, 收盤]]) => ({ 代號, 名稱: 個股名稱[代號], 漲幅, 日均張數, 外資, 投信, 收盤 }));

// 下面排行可以切換的三種：用哪個數字排、右邊怎麼顯示、左右兩格的標題
const 週排行們 = {
  漲跌幅: {
    取值: (s) => s.漲幅, 篩選: (s) => s.日均張數 >= 週最少張數,
    右邊: (s) => `${號(s.漲幅)}%`, 前: "本週漲幅最大", 後: "本週跌幅最大",
  },
  外資: {
    取值: (s) => s.外資, 篩選: () => true,
    右邊: (s) => `${號逗(s.外資)} 張`, 前: "外資本週買超", 後: "外資本週賣超",
  },
  投信: {
    取值: (s) => s.投信, 篩選: () => true,
    右邊: (s) => `${號逗(s.投信)} 張`, 前: "投信本週買超", 後: "投信本週賣超",
  },
};
let 週目前排行 = "漲跌幅";

// ===== 2. 算整體數字 =====
const 週統計 = (() => {
  let 上漲 = 0, 下跌 = 0, 平盤 = 0;
  const 法人億 = [0, 0];   // 外資、投信；張數 × 1000 股 × 收盤價 ÷ 1 億（跟今日市場一樣的估法）
  for (const s of 週股票們) {
    if (s.漲幅 > 0) 上漲++; else if (s.漲幅 < 0) 下跌++; else 平盤++;
    法人億[0] += (s.外資 * 1000 * s.收盤) / 1e8;
    法人億[1] += (s.投信 * 1000 * s.收盤) / 1e8;
  }
  // 族群本週漲跌要跟本週回顧同一週才用（兩份資料由不同程式產生，日期可能對不上）
  const 族群同週 = 族群資料.日期 === 週資料.日期 && 族群資料.本週?.基準日 === 週資料.基準日;
  const 族群們 = 族群同週 ? [...族群資料.族群].sort((a, b) => b.本週漲幅 - a.本週漲幅) : [];
  return {
    上漲, 下跌, 平盤, 法人億, 族群們,
    市場漲幅: 族群同週 ? 族群資料.本週.市場漲幅 : null,   // 自己算的全市場市值加權，大盤抓不到時備用
    // 大盤要有「本週」的數字才用（大盤資料和本週回顧要是同一天）
    加權: 市場大盤("加權")?.本週點 != null ? 市場大盤("加權") : null,
    櫃買: 市場大盤("櫃買")?.本週點 != null ? 市場大盤("櫃買") : null,
  };
})();

// ===== 3. 一句話＋四張卡片 =====
function 週一句話(s) {
  const 句子 = [];
  if (s.加權) {
    const 走勢 = Math.abs(s.加權.本週幅) < 0.5 ? "大致持平" : s.加權.本週幅 > 0 ? "上漲" : "下跌";
    句子.push(`加權指數本週${走勢} ${市場數(s.加權.本週點, 市場點(Math.abs(s.加權.本週點), false))}（${市場數(s.加權.本週幅, 號(s.加權.本週幅) + "%")}）`
      + (s.櫃買 ? `，櫃買指數 ${市場數(s.櫃買.本週幅, 號(s.櫃買.本週幅) + "%")}` : ""));
  } else if (s.市場漲幅 != null) {
    const 幅 = Math.abs(s.市場漲幅);
    const 走勢 = 幅 < 0.5 ? "大致持平" : s.市場漲幅 > 0 ? "上漲" : "下跌";
    句子.push(`整體市場本週${走勢} ${市場數(s.市場漲幅, 號(s.市場漲幅) + "%")}`);
  }
  句子.push(`個股漲 <b class="up">${逗(s.上漲)}</b> 家、跌 <b class="down">${逗(s.下跌)}</b> 家`);
  const [外資, 投信] = s.法人億;
  句子.push(`外資${外資 >= 0 ? "買超" : "賣超"} ${市場數(外資, Math.abs(外資).toFixed(1) + " 億")}、投信${投信 >= 0 ? "買超" : "賣超"} ${市場數(投信, Math.abs(投信).toFixed(1) + " 億")}`);
  let 文字 = `${句子.join("；")}。`;
  if (s.族群們.length) {
    const 鈕 = (g) => `<button class="market-sector" data-week-sector="${g.名稱}">${g.名稱}</button> ${市場數(g.本週漲幅, 號(g.本週漲幅) + "%")}`;
    文字 += `族群最強 ${鈕(s.族群們[0])}，最弱 ${鈕(s.族群們.at(-1))}。`;
  }
  return 文字;
}

function 週畫摘要() {
  const s = 週統計;
  const 日期們 = 週資料.本週日期們;
  const 總家數 = s.上漲 + s.下跌 + s.平盤 || 1;
  // 最新一天是週五才算「一整週」，不然就是「本週至今」
  const 整週 = new Date(週資料.日期 + "T00:00:00Z").getUTCDay() === 5;
  const [外資, 投信] = s.法人億;
  const 法人小字 = 週資料.法人天數 < 日期們.length ? `${週資料.法人天數} 天` : "累計";

  document.getElementById("week-summary").innerHTML = `
    <div class="board-head">
      <h2>${整週 ? "本週回顧" : "本週至今"}</h2>
      <span class="market-date">${短日期(日期們[0])} ～ ${短日期(日期們.at(-1))}・${日期們.length} 個交易日</span>
    </div>
    <p class="market-text">${週一句話(s)}</p>
    <div class="market-cards">
      ${週大盤卡片們(s)}
      ${市場卡片("漲跌家數",
        `<b class="up">${逗(s.上漲)}</b><span class="market-slash">/</span><b class="down">${逗(s.下跌)}</b>`,
        [`<span class="market-breadth"><i class="up-bar" style="width:${(s.上漲 / 總家數) * 100}%"></i><i class="down-bar" style="width:${(s.下跌 / 總家數) * 100}%"></i></span>`,
         `平盤 ${s.平盤}`],
        s.上漲 - s.下跌)}
      ${s.加權
        // 有大盤時卡片已經有兩張，外資、投信併成一張「法人」
        ? 市場卡片(`外資＋投信<small>（本週${法人小字}）</small>`, 市場數(外資 + 投信), [`外資 ${市場數(外資)}`, `投信 ${市場數(投信)}`], 外資 + 投信)
        : `${市場卡片("外資", 市場數(外資), `本週${法人小字}`, 外資)}${市場卡片("投信", 市場數(投信), `本週${法人小字}`, 投信)}`}
    </div>
    <p class="market-note">${s.加權 ? `大盤漲跌跟上週最後一個交易日 ${短日期(週資料.基準日)} 的收盤比` : "整體市場＝上市＋上櫃個股市值加權"}；法人金額以「張數 × 收盤價」估算。只描述數字，不代表買賣建議。</p>`;
}

// 大盤卡片：加權指數、櫃買指數各一張（大數字是指數，小字是本週漲跌點數和 %）
// 抓不到大盤時，改用自己算的「整體市場」一張
function 週大盤卡片們(s) {
  if (!s.加權) {
    return s.市場漲幅 != null
      ? 市場卡片("整體市場", 市場數(s.市場漲幅, 號(s.市場漲幅) + "%"), `跟 ${短日期(週資料.基準日)} 收盤比`, s.市場漲幅)
      : "";
  }
  const 一張 = (標題, 大盤) => 市場卡片(標題,
    `<b>${兩位小數(大盤.收盤)}</b>`,
    [`本週 ${市場數(大盤.本週點, 市場點(大盤.本週點))}`, 市場數(大盤.本週幅, 號(大盤.本週幅) + "%")],
    大盤.本週點);
  return 一張("加權指數", s.加權) + (s.櫃買 ? 一張("櫃買指數", s.櫃買) : "");
}

// ===== 4. 族群：最強、最弱各 4 個，其他收在「看全部」裡 =====
function 週族群一行(族群, 最大值) {
  const 值 = 族群.本週漲幅;
  const 長度 = (Math.abs(值) / 最大值) * 50;   // 以中線為 0，最長佔一半
  const 位置 = 值 >= 0 ? `left:50%; width:${長度}%` : `right:50%; width:${長度}%`;
  return `
    <li class="sector-row clickable" data-week-sector="${族群.名稱}">
      <span class="rank">${週統計.族群們.indexOf(族群) + 1}</span>
      <span class="sector-name">${族群.名稱}<small>${族群.家數} 檔</small></span>
      <span class="track"><span class="fill ${色(值)}" style="${位置}"></span></span>
      <b class="sector-value ${色(值)}">${號(值)}%</b>
      <span class="chevron">›</span>
    </li>`;
}

function 週畫族群() {
  const 區 = document.getElementById("week-sectors");
  const 族群們 = 週統計.族群們;
  if (!族群們.length) {
    區.innerHTML = `<h2>本週族群</h2><p class="note">族群資料還沒更新到同一週，晚一點再來看。</p>`;
    return;
  }
  // 最強、最弱各自用自己的比例尺：不然最弱跌 15%、最強只漲 1% 時，最強那幾條會短到看不見
  // 每一欄下面標出刻度（中線＝0，兩端＝±最長那條），看得出長條代表多少
  const 比例 = (清單) => Math.max(0.01, ...清單.map((g) => Math.abs(g.本週漲幅)));
  const 刻度 = (最大) => `
    <div class="sector-row sector-scale" aria-hidden="true">
      <span></span><span></span>
      <span class="scale-ticks"><i>−${最大 >= 10 ? Math.round(最大) : 最大.toFixed(1)}%</i><i class="scale-zero">0</i><i>+${最大 >= 10 ? Math.round(最大) : 最大.toFixed(1)}%</i></span>
      <span></span><span></span>
    </div>`;
  const 一欄 = (清單) => {
    const 最大 = 比例(清單);
    return `<ol class="week-sector-list">${清單.map((g) => 週族群一行(g, 最大)).join("")}</ol>${刻度(最大)}`;
  };
  const 全部最大 = 比例(族群們);
  區.innerHTML = `
    <h2>本週族群</h2>
    <div class="week-sector-cols">
      <div>
        <h3 class="group-title up">最強 ${週族群數量} 個</h3>
        ${一欄(族群們.slice(0, 週族群數量))}
      </div>
      <div>
        <h3 class="group-title down">最弱 ${週族群數量} 個</h3>
        ${一欄(族群們.slice(-週族群數量).reverse())}
      </div>
    </div>
    <details class="week-more">
      <summary>看全部 ${族群們.length} 個族群</summary>
      <ol class="sector-list">${族群們.map((g) => 週族群一行(g, 全部最大)).join("")}</ol>
      ${刻度(全部最大)}
    </details>`;
}

// ===== 5. 個股排行：漲跌幅／外資／投信 切換 =====
function 週一列(名次, s, 長度, 右邊) {
  return `
    <li class="row clickable" data-code="${s.代號}">
      <span class="rank">${名次}</span>
      <div>
        <span class="name">${s.名稱}</span><span class="code">${s.代號}</span>
        <div class="detail">
          收盤 ${逗(s.收盤)} <span class="${色(s.漲幅)}">本週 ${號(s.漲幅)}%</span>
          　日均 ${逗(s.日均張數)} 張
        </div>
        <div class="bar" style="width:${Math.max(4, 長度)}%"></div>
      </div>
      <span class="amount">${右邊(s)}</span>
    </li>`;
}

function 週畫排行() {
  const 設定 = 週排行們[週目前排行];
  const 排好 = 週股票們.filter(設定.篩選).sort((a, b) => 設定.取值(b) - 設定.取值(a));
  // 前面取「正的」、後面取「負的」，避免買超不到 10 檔時，賣超的股票跑到買超榜
  const 前段 = 排好.filter((s) => 設定.取值(s) > 0).slice(0, 週排行數量);
  const 後段 = 排好.filter((s) => 設定.取值(s) < 0).slice(-週排行數量).reverse();
  const 畫 = (清單) => {
    const 最大 = Math.max(0.01, ...清單.map((s) => Math.abs(設定.取值(s))));
    return 清單.map((s, i) => 週一列(i + 1, s, (Math.abs(設定.取值(s)) / 最大) * 100, 設定.右邊)).join("")
      || `<li class="note">沒有符合的股票</li>`;
  };
  document.getElementById("week-top-title").textContent = 設定.前;
  document.getElementById("week-bottom-title").textContent = 設定.後;
  document.getElementById("week-top").innerHTML = 畫(前段);
  document.getElementById("week-bottom").innerHTML = 畫(後段);
  document.querySelectorAll("#week-tabs button").forEach((按鈕) => 按鈕.classList.toggle("active", 按鈕.textContent === 週目前排行));

  const 法人說明 = 週資料.法人天數 < 週資料.本週日期們.length ? `法人紀錄本週只有 ${週資料.法人天數} 天。` : "";
  document.getElementById("week-note").textContent = 週目前排行 === "漲跌幅"
    ? `漲跌幅＝最新收盤跟 ${週資料.基準日}（上週最後一個交易日）收盤比；只列本週平均每天成交 ${逗(週最少張數)} 張以上的個股。`
    : `${週目前排行}買賣超是本週每天加總（張）。${法人說明}`;
}

Object.keys(週排行們).forEach((名稱) => {
  const 按鈕 = document.createElement("button");
  按鈕.textContent = 名稱;
  按鈕.onclick = () => { 週目前排行 = 名稱; 週畫排行(); };
  document.getElementById("week-tabs").appendChild(按鈕);
});

// 點族群名稱：打開族群詳情（sector.js）
document.getElementById("week-section").addEventListener("click", (事件) => {
  const 目標 = 事件.target.closest("[data-week-sector]");
  if (目標) 打開族群(目標.dataset.weekSector);
});

週畫摘要();
週畫族群();
週畫排行();
