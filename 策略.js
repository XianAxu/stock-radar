// 策略分頁：回測比較有效的 6 個策略，今天的名單、跟昨天比新進／移出、從上線那天開始的模擬績效
// 資料由 策略.py 算好存在 data-strategy.js（策略資料）
// 用到 工具.js 的：號、色、短日期；stock.js 的：個股名稱（所以排在 stock.js 後面）
// 點股票＝打開個股總覽（任何有 data-code 的元素，stock.js 統一處理）
// 這個檔案最上層的名字都用「策略」開頭，避免跟其他檔案撞名

const 策略先顯示 = 4;   // 卡片上先列幾檔，其他點開看

const 策略名 = (代號) => 個股名稱[代號] || 代號;

// 指標的數字怎麼顯示：殖利率不加正負號，其他都是 % 帶正負號
function 策略指標(名稱, 值) {
  if (值 == null) return "—";
  if (名稱 === "殖利率") return `${值.toFixed(2)}%`;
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
function 策略卡片(策略, 第幾個) {
  const [報酬, 大盤, 天數] = 策略績效(策略.模擬);
  const 方向 = 報酬 > 0 ? "up" : 報酬 < 0 ? "down" : "";
  const 前面 = 策略.名單.slice(0, 策略先顯示);
  const 異動 = [];
  if (策略.新進.length) 異動.push(`新進 <b class="up">${策略.新進.length}</b>：${策略.新進.slice(0, 3).map(策略名).join("、")}${策略.新進.length > 3 ? "…" : ""}`);
  if (策略.移出.length) 異動.push(`移出 <b class="down">${策略.移出.length}</b>：${策略.移出.slice(0, 3).map(策略名).join("、")}${策略.移出.length > 3 ? "…" : ""}`);
  return `
    <article class="tile strategy-tile clickable ${方向 ? `strategy-${方向}` : ""}" data-strategy="${第幾個}">
      <div class="tile-head">
        <div>
          <div class="tile-name">${策略.名稱}</div>
          <div class="tile-sub">${策略.換股 === "每天" ? "每天換股" : `每月${策略.換股 === "11號" ? " 11 號" : "初"}換股`}・${策略.名單.length} 檔</div>
        </div>
        <div class="tile-main ${方向}">${號(報酬, 2)}%<small>模擬 ${天數} 天${大盤 != null ? `・大盤 ${號(大盤, 2)}%` : ""}</small></div>
      </div>
      <div class="tile-foot">回測年化 <b class="up">${號(策略.回測[0], 1)}%</b>・最大回落 <b class="down">${策略.回測[1].toFixed(1)}%</b></div>
      <ol class="strategy-top">
        ${前面.map(([代號, a]) => `<li><span>${策略名(代號)}</span><span class="code">${代號}</span><b>${策略指標(策略.指標[0], a)}</b></li>`).join("")}
        ${策略.名單.length ? "" : `<li class="detail">今天沒有符合條件的股票</li>`}
      </ol>
      <div class="tile-foot">${異動.length ? 異動.join("　") : 策略.可比較 ? "名單跟上一個交易日一樣" : "第一天，明天開始會顯示新進／移出"}</div>
      <div class="tile-foot">${策略.今天換股 ? `<span class="tag accent">今天換股</span> ` : ""}下次換股：${策略.下次換股}${策略.部位 < 1 ? "・目前只放一半資金" : ""}</div>
      <div class="tile-more">看全部 ${策略.名單.length} 檔、模擬持股 ›</div>
    </article>`;
}

// 名單的一列
function 策略一列(策略, [代號, a, b], 名次) {
  const 新 = 策略.新進.includes(代號) ? `<span class="tag up strategy-new">新進</span>` : "";
  const 副 = 策略.指標[1] ? `${策略.指標[1]} ${策略指標(策略.指標[1], b)}` : "";
  return `
    <li class="row clickable" data-code="${代號}">
      <span class="rank">${名次}</span>
      <div>
        <span class="name">${策略名(代號)}</span><span class="code">${代號}</span>${新}
        <div class="detail">${副}</div>
      </div>
      <span class="amount">${策略指標(策略.指標[0], a)}</span>
    </li>`;
}

// 持股如果都是同一天買的，標題寫一次就好；不同天就說「滑過去看買進日」
function 策略進場日(持股) {
  const 日們 = new Set(持股.map((x) => x[2]));
  if (!持股.length) return "";
  return 日們.size === 1 ? `，${短日期([...日們][0])} 買進` : "";
}

function 策略打開(第幾個) {
  const 策略 = 策略資料.策略們[第幾個];
  const 模擬 = 策略.模擬;
  const [報酬, 大盤] = 策略績效(模擬);
  const 持股 = 模擬.持股;
  document.getElementById("strategy-detail").innerHTML = `
    <div class="dialog-head">
      <div>
        <div class="dialog-title">${策略.名稱}</div>
        <div class="tile-sub">${策略.說明}</div>
      </div>
      <button class="dialog-close" aria-label="關閉">✕</button>
    </div>

    <div class="dialog-subtitle">模擬績效（從 ${短日期(模擬.開始)} 開始，1 元照規則買賣、扣成本）</div>
    <p class="strategy-perf">策略 <b class="${色(報酬)}">${號(報酬, 2)}%</b>${大盤 != null ? `　加權指數 <b class="${色(大盤)}">${號(大盤, 2)}%</b>` : ""}${模擬.現金 > 0.01 ? `　現金 ${(模擬.現金 * 100).toFixed(0)}%` : ""}</p>
    ${策略小圖(模擬)}

    <div class="dialog-subtitle">模擬持股（${持股.length} 檔${策略進場日(持股)}；數字是買進以來的報酬）</div>
    ${持股.length ? `<ol class="high-chips">${持股.map(([代號, , 進場, 報酬]) => `
      <li class="clickable" data-code="${代號}" title="${短日期(進場)} 買進">${策略名(代號)}<span class="code">${代號}</span><b class="${色(報酬)}">${號(報酬, 1)}%</b></li>`).join("")}</ol>`
      : `<p class="detail">目前空手</p>`}

    <div class="dialog-subtitle">今天的名單（${策略.名單.length} 檔；${策略.今天換股 ? "今天是換股日" : `換股日才會照這份名單買賣，下次：${策略.下次換股}`}）</div>
    <ol class="strategy-list">${策略.名單.map((x, i) => 策略一列(策略, x, i + 1)).join("")}</ol>
    ${策略.移出.length ? `
      <div class="dialog-subtitle">跟上一個交易日比，移出名單</div>
      <ol class="high-chips">${策略.移出.map((代號) => `<li class="clickable" data-code="${代號}">${策略名(代號)}<span class="code">${代號}</span></li>`).join("")}</ol>` : ""}
    <p class="detail strategy-warn">回測年化 ${號(策略.回測[0], 1)}%、最大回落 ${策略.回測[1].toFixed(1)}%（2014～2026 年、扣成本、含股利）。回測是過去的結果，不保證未來，也不是投資建議。</p>`;
  const 視窗 = document.getElementById("strategy-dialog");
  視窗.showModal();
  視窗.querySelector(".dialog-close").onclick = () => 視窗.close();
}

function 策略畫() {
  const 資料 = 策略資料;
  const [加權, 均線] = 資料.大盤;
  const 大盤句 = 加權 && 均線
    ? `加權指數 ${兩位小數(加權)}，${資料.大盤空頭 ? `<b class="down">在 200 日線（${兩位小數(均線)}）之下</b>，季節切換只放一半資金` : `在 200 日線（${兩位小數(均線)}）之上`}。`
    : "";
  document.getElementById("strategy-note").innerHTML =
    `資料日期 ${短日期(資料.日期)}，營收用 ${資料.營收月份.replace("-", " 年 ")} 月（每月 11 號以後才換成上個月的）。${大盤句}` +
    `名單每天更新；模擬只在換股日照名單買賣。回測是歷史，不是投資建議。`;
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
