// 策略對照：「我的持股」分頁裡，選一個策略、勾選「照這個策略買的持股」，照策略的規則整理成
//   依規則續抱（還在名單上）、依規則賣出（不在名單上了）、依規則買進（名單上有、你還沒有）
// 只是把策略規則套到你的持股上，不是投資建議；畫面上一定要顯示風險說明
// 用到：策略資料（data-strategy.js）、策略.js 的 策略本金、策略檔數、策略算一檔、策略錢、策略本金字；工具.js 的 股數字、策略名
//       持股.js 的 持股清單、持股計算、持股元、持股號元；排雷.js 的 排雷警訊們
// 排在 持股.js 後面載入；持股.js 的 持股畫() 最後會呼叫 對照畫()
// 這個檔案最上層的名字都用「對照」開頭，避免跟其他檔案撞名

// 突破 20 日新高是「每檔抱 10 個交易日」，要看你哪天買的，網站不知道，所以不列入對照；營收公布後短抱（s.抱）也一樣，抱滿 10 個交易日就賣，不是看還在不在名單上
const 對照策略們 = typeof 策略資料 !== "undefined" ? 策略資料.策略們.filter((s) => s.換股 !== "每天" && !s.抱) : [];

// 存在 localStorage 的「持股對照」＝{ 策略: "營收爆發", 勾選: { 營收爆發: ["2330", ...], ... } }
// 每個策略各自記勾了哪些持股（不同持股可能是照不同策略買的）
const 對照存檔名 = "持股對照";
function 對照讀取() {
  try {
    const 存的 = JSON.parse(localStorage.getItem(對照存檔名));
    if (存的 && typeof 存的 === "object") return { 策略: 存的.策略, 勾選: 存的.勾選 && typeof 存的.勾選 === "object" ? 存的.勾選 : {} };
  } catch {}
  return { 策略: null, 勾選: {} };
}
let 對照設定 = 對照讀取();
const 對照儲存 = () => { try { localStorage.setItem(對照存檔名, JSON.stringify(對照設定)); } catch {} };

function 對照目前策略() {
  return 對照策略們.find((s) => s.代號 === 對照設定.策略) || 對照策略們[0];
}

// 嚴重警訊（全額交割、處置、虧損…）的小標籤；注意等級的太多了，這裡只列嚴重的
function 對照警訊(代號) {
  const 嚴重 = 排雷警訊們(代號).filter((x) => x.等級 === "嚴重");
  return 嚴重.length ? `<span class="tag danger">${嚴重.map((x) => x.名稱).join("、")}</span>` : "";
}

// 每一列三欄：名單名次（不在名單上是 —）、名稱＋說明、右邊的數字
function 對照一列(代號, 右邊, 說明, 名次 = "—") {
  return `
    <li class="row clickable" data-code="${代號}">
      <span class="rank">${名次}</span>
      <div><span class="name">${策略名(代號)}</span><span class="code">${代號}</span>${對照警訊(代號)}
        <div class="detail">${說明}</div></div>
      <span class="amount">${右邊}</span>
    </li>`;
}

// 清單太長時先顯示前 5 列，其他收在「再看 N 檔」裡
function 對照清單(列們) {
  const 前面 = 列們.slice(0, 5).join(""), 其他 = 列們.slice(5);
  return `<ol class="strategy-list">${前面}</ol>${其他.length
    ? `<details class="ov-levels"><summary>再看 ${其他.length} 檔</summary><ol class="strategy-list">${其他.join("")}</ol></details>` : ""}`;
}

function 對照風險(策略) {
  return `
    <div class="compare-risk">
      <b>⚠ 風險說明：以下只是依策略規則整理的參考建議</b>
      <ul>
        <li>這是把「${策略.名稱}」的規則套到你勾選的持股上，<b>不是投資建議</b>，也不保證會賺錢。</li>
        <li>這個策略回測年化 ${號(策略.回測[0], 1)}%，但最大回落 ${策略.回測[1].toFixed(1)}%：曾經從高點跌掉這麼多，也可能連續好幾個月虧損。</li>
        <li>回測是 2014～2026 年的歷史結果，未來不一定一樣。名單用收盤後的資料算，隔天開盤價可能跟收盤差很多。</li>
        <li>個股可能因為公司出事大跌、被處置或下市。請分散持股、只用輸得起的錢。</li>
        <li>要不要買賣、買多少，請自己判斷，盈虧自負。</li>
      </ul>
    </div>`;
}

function 對照畫() {
  const 區 = document.getElementById("hold-compare");
  if (!區) return;
  if (!對照策略們.length || !持股清單.length) { 區.hidden = true; return; }
  區.hidden = false;

  const 策略 = 對照目前策略();
  const 名次 = new Map(策略.名單.map(([代號], i) => [代號, i + 1]));
  const 有的 = new Set(持股清單.map((x) => x.代號));
  const 勾的 = new Set((對照設定.勾選[策略.代號] || []).filter((c) => 有的.has(c)));
  const 算好的 = 持股清單.filter((x) => 勾的.has(x.代號)).map(持股計算);

  const 續抱 = 算好的.filter((x) => 名次.has(x.代號)).sort((a, b) => 名次.get(a.代號) - 名次.get(b.代號));
  const 賣出 = 算好的.filter((x) => !名次.has(x.代號));
  const 換股日字 = 策略.今天換股 ? "今天是換股日" : `下次換股：${策略.下次換股}`;

  // 要湊滿幾檔：照策略分頁「照本金試算」選的檔數（全部＝名單長度）；續抱的佔掉位子，剩下的才買
  const 目標檔數 = Math.min(策略檔數 || 策略.名單.length, 策略.名單.length);
  const 空位 = Math.max(0, 目標檔數 - 續抱.length);
  const 已有沒勾 = 策略.名單.filter(([代號]) => 有的.has(代號) && !勾的.has(代號)).length;
  const 候選 = 策略.名單.map(([代號]) => 代號).filter((代號) => !有的.has(代號)).slice(0, 空位);
  const 每檔 = (策略本金 * (策略.部位 ?? 1)) / (目標檔數 || 1);

  const 勾選區 = 持股清單.map(({ 代號 }) => `
    <label class="compare-pick ${勾的.has(代號) ? "on" : ""}">
      <input type="checkbox" data-compare-pick="${代號}" ${勾的.has(代號) ? "checked" : ""}>
      ${策略名(代號)}<span class="code">${代號}</span>${名次.has(代號) ? `<small>名單第 ${名次.get(代號)}</small>` : ""}
    </label>`).join("");

  const 賣出說明 = 策略.今天換股
    ? "今天是換股日、不在名單上：依規則，明天開盤賣出"
    : `目前不在名單上；${策略.下次換股}收盤後如果還不在，依規則隔天開盤賣出`;

  const 結果區 = !勾的.size
    ? `<p class="detail">在上面勾選「照這個策略買的持股」，就會依規則整理出續抱、賣出、買進。</p>`
    : `
      <div class="compare-group compare-keep">
        <div class="compare-head"><b>依規則：續抱</b><small>${續抱.length} 檔・還在今天的名單上</small></div>
        ${續抱.length ? 對照清單(續抱.map((x) => 對照一列(x.代號,
          x.現價 == null ? "—" : `<b class="${色(x.損益)}">${持股號元(x.損益)}</b><small>預估損益</small>`,
          `名單第 ${名次.get(x.代號)} 名`, 名次.get(x.代號)))) : `<p class="detail">沒有</p>`}
      </div>
      <div class="compare-group compare-sell">
        <div class="compare-head"><b>依規則：賣出</b><small>${賣出.length} 檔・${換股日字}</small></div>
        ${賣出.length ? 對照清單(賣出.map((x) => 對照一列(x.代號,
          x.現價 == null ? "—" : `<b class="${色(x.損益)}">${持股號元(x.損益)}</b><small>賣掉約實拿 ${持股元(x.市值 - x.賣出費用)} 元</small>`,
          賣出說明))) : `<p class="detail">沒有</p>`}
      </div>
      <div class="compare-group compare-buy">
        <div class="compare-head"><b>依規則：買進</b><small>${候選.length} 檔・湊滿 ${目標檔數} 檔，每檔約 ${策略錢(每檔)}</small></div>
        ${候選.length ? 對照清單(候選.map((代號) => {
          const x = 策略算一檔(代號, 每檔);
          return 對照一列(代號,
            x.股數 ? `${股數字(x.股數)}<small>${策略錢(x.花費)}</small>` : `<small>${x.價 ? "錢不夠買 1 股" : "—"}</small>`,
            `名單第 ${名次.get(代號)} 名${策略.今天換股 ? "・明天開盤買進" : `・等 ${策略.下次換股}收盤後再確認`}`, 名次.get(代號));
        })) : `<p class="detail">${空位 ? "名單上的你都有了" : `已經有 ${續抱.length} 檔，湊滿 ${目標檔數} 檔了`}</p>`}
        <p class="ov-hint">本金（${策略本金字(策略本金)}）和檔數（${策略檔數 ? `前 ${策略檔數} 檔` : "全部"}）照策略分頁「照本金試算」的設定${策略.部位 < 1 ? "；大盤在 200 日線之下，只放一半資金" : ""}。${已有沒勾 ? `名單上有 ${已有沒勾} 檔你已經持有但沒勾選，不列入買進。` : ""}</p>
      </div>`;

  區.innerHTML = `
    <div class="board-head"><h2>策略對照 <small>依規則的參考建議</small></h2></div>
    <div class="etf-sub compare-strategies">${對照策略們.map((s) =>
      `<button data-compare-strategy="${s.代號}" class="${s.代號 === 策略.代號 ? "active" : ""}">${s.名稱}</button>`).join("")}</div>
    <p class="detail">${策略.說明}（${換股日字}）</p>
    <div class="dialog-subtitle">勾選照這個策略買的持股</div>
    <div class="compare-picks">${勾選區}</div>
    ${結果區}
    ${對照風險(策略)}`;
}

// 點策略按鈕、勾選持股（用事件委派：區塊每次重畫，按鈕都是新的）
document.getElementById("hold-compare")?.addEventListener("click", (事件) => {
  const 按鈕 = 事件.target.closest("[data-compare-strategy]");
  if (!按鈕) return;
  對照設定.策略 = 按鈕.dataset.compareStrategy;
  對照儲存();
  對照畫();
});
document.getElementById("hold-compare")?.addEventListener("change", (事件) => {
  const 勾 = 事件.target.closest("[data-compare-pick]");
  if (!勾) return;
  const 策略 = 對照目前策略();
  const 清單 = new Set(對照設定.勾選[策略.代號] || []);
  勾.checked ? 清單.add(勾.dataset.comparePick) : 清單.delete(勾.dataset.comparePick);
  對照設定.勾選[策略.代號] = [...清單];
  對照儲存();
  對照畫();
});

對照畫();
