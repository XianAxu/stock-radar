// 全站共用的小工具：數字格式、漲跌顏色、日期
// 這個檔案要在所有程式之前載入（index.html 裡排在資料檔後面、其他 .js 前面），其他檔案直接用這些名字
// 以前每個檔案各寫一份（百分比、帶正負號、格式化、加號…），改一個地方要記得改好幾個檔案，所以集中到這裡

// ===== 數字 =====
// 加正負號、固定小數位數：9.91 → "+9.91"、-1.5 → "-1.50"（位 = 小數點後幾位，預設 2）
const 號 = (n, 位 = 2) => (n > 0 ? "+" : "") + n.toFixed(位);
// 千分位：29918 → "29,918"
const 逗 = (n) => n.toLocaleString("zh-TW");
// 千分位＋正負號：29918 → "+29,918"（買賣超張數常用）
const 號逗 = (n) => (n > 0 ? "+" : "") + 逗(n);
// 千分位＋固定兩位小數：40963.5 → "40,963.50"（指數點數用）
const 兩位小數 = (n) => n.toLocaleString("zh-TW", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ===== 文字 =====
// 把外面來的文字（例如重大訊息主旨、使用者取的分組名稱）放進 HTML 之前，先把 < > & 這些符號換掉，
// 不然文字裡剛好有 <b> 之類的字，會被瀏覽器當成標籤，畫面就亂掉
const 跳脫 = (字) => 字.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ===== 記住的設定 =====
// 從 localStorage 讀一個設定（文字）；沒存過、或瀏覽器不讓網站存資料時回傳 null
// 瀏覽器封鎖網站資料時，連「讀」都會出錯，沒包 try 的話那個檔案後面的程式全部不會跑
const 讀設定 = (名稱) => { try { return localStorage.getItem(名稱); } catch { return null; } };

// ===== 延後載入 =====
// 重大訊息、財報趨勢等網頁畫好才下載（延後.js）；false＝還在下載，個股總覽先寫「載入中」
let 延後好了 = false;

// ===== 顏色 =====
// 台股習慣：正的（漲、買超）用紅色 "up"、負的（跌、賣超）用綠色 "down"，0 不上色
// style.css 裡 .up 是紅、.down 是綠
const 色 = (n) => (n > 0 ? "up" : n < 0 ? "down" : "");

// 股數：剛好整張就寫「2 張」，有零股就寫「1,500 股」（我的持股、策略試算、策略對照都用這個）
const 股數字 = (股數) => (股數 % 1000 === 0 ? `${逗(股數 / 1000)} 張` : `${逗(股數)} 股`);

// ===== 交易成本 =====
// 手續費（使用者的券商）：0.1425% 打 6 折＝0.0855%，買、賣都收，小數無條件捨去
//   整張（1,000 股的部分）最低 20 元；零股（不滿 1,000 股的部分）沒有 20 元低消，算最低 1 元
//   「1,230 股」要下兩張單：整股 1 張＋零股 230 股，手續費分開算
// 以前 持股.js、策略.js、定期定額.js 各寫一份，券商折扣改了要改三個地方，所以集中到這裡
const 交易手續費率 = 0.001425 * 0.6;
const 交易整股最低 = 20;
const 交易零股最低 = 1;
// 小數捨去；加 0.000001 是因為電腦算小數會有一點點誤差（例如 20 可能算成 19.9999999），捨去前先補回來
const 交易捨去 = (n) => Math.floor(n + 1e-6);
// 一筆單的手續費（金額 0 就是沒下這筆單，不收）
const 交易單筆手續費 = (金額, 最低) => (金額 > 0 ? Math.max(最低, 交易捨去(金額 * 交易手續費率)) : 0);
// 買或賣「股數」股、每股「價」元的手續費：整張、零股分開算
function 交易手續費(股數, 價) {
  const 張 = Math.floor(股數 / 1000), 零 = 股數 % 1000;
  return 交易單筆手續費(張 * 1000 * 價, 交易整股最低) + 交易單筆手續費(零 * 價, 交易零股最低);
}
// 有「金額」元、每股「價」元，連手續費一起不超過金額最多買幾股：先粗估，超過就一股一股減
// （策略試算、定期定額共用）回傳 {股數, 手續費, 花費}
function 交易買幾股(金額, 價) {
  let 股數 = Math.floor(金額 / (價 * (1 + 交易手續費率)));
  while (股數 > 0 && 股數 * 價 + 交易手續費(股數, 價) > 金額) 股數 -= 1;
  const 手續費 = 交易手續費(股數, 價);
  return { 股數, 手續費, 花費: 股數 * 價 + 手續費 };
}
// 證交稅：股票 0.3%、ETF 0.1%（只有賣的時候收）；是ETF 在 stock.js，呼叫時已經載入好了
const 交易稅率 = (代號) => (是ETF(代號) ? 0.001 : 0.003);
// 「股數」股用每股「價」元全部賣掉的費用：手續費＋證交稅，都是小數捨去，整張、零股各算一筆
// 例：華邦電 50 股 × 118 = 5,900 元（零股）→ 手續費 5.04 → 5 元；證交稅 17.7 → 17 元；合計 22 元
// （我的持股、定期定額共用）
function 交易賣出費用(代號, 股數, 價) {
  const 整股金額 = Math.floor(股數 / 1000) * 1000 * 價;
  const 稅率 = 交易稅率(代號);
  return 交易手續費(股數, 價) + 交易捨去(整股金額 * 稅率) + 交易捨去((股數 * 價 - 整股金額) * 稅率);
}

// ===== 日期 =====
// "2026-12-04" → "12/04"（圖上的日期、「停在 12/04」這種短的地方用）
const 月日 = (日期) => 日期.slice(5).replace("-", "/");
// "2026-12-04" → "12/04（五）"
// 用 UTC 來讀星期，不管電腦設在哪個時區，同一個日期字串算出來的星期都一樣
const 短日期 = (日期) => `${月日(日期)}（${"日一二三四五六"[new Date(日期 + "T00:00:00Z").getUTCDay()]}）`;

// ===== 拖動排序（自選股、我的持股、定期定額共用） =====
// 用 pointer 事件，滑鼠和手機手指都能用；只有按住「把手」才會拖，其他地方照常點開總覽、捲動畫面
// 用法：
//   1. 每張卡片 <li> 加 data-order="這張的代號或第幾個"，卡片裡放 ${拖動把手()}
//   2. 清單加 class "can-drag" 才會顯示把手（CSS），不能拖的時候拿掉
//   3. 拖動排序(清單元素, { 可以拖: () => 是否, 放開: (順序們) => 存起來 })
//      放開時給「畫面上 data-order 的新順序」，例如 ["2330", "0056"]
// 做法：手指移到哪張卡片上，就把拖的那張插到它前面或後面（畫面直接跟著換位置），放開時才存
function 拖動把手() {
  return `<button type="button" class="watch-drag" data-drag aria-label="按住拖動排序" title="按住拖動排序">
    <svg viewBox="0 0 10 16" aria-hidden="true"><circle cx="2.5" cy="3" r="1.4"/><circle cx="7.5" cy="3" r="1.4"/>
    <circle cx="2.5" cy="8" r="1.4"/><circle cx="7.5" cy="8" r="1.4"/><circle cx="2.5" cy="13" r="1.4"/><circle cx="7.5" cy="13" r="1.4"/></svg>
  </button>`;
}

function 拖動排序(清單, { 可以拖 = () => true, 放開 }) {
  let 拖 = null;   // { 卡片, 指標, 最後X, 最後Y, 捲動計時 }
  const 移到 = (x, y) => {
    const 卡片 = 拖.卡片;
    const 目標 = document.elementFromPoint(x, y)?.closest("[data-order]");
    // 只跟同一排（同一個父元素）的卡片換位置
    if (!目標 || 目標 === 卡片 || 目標.parentNode !== 卡片.parentNode) return;
    const 全部 = [...卡片.parentNode.children];
    // 目標在拖的這張後面：插到目標後面；在前面：插到目標前面（兩欄排版也適用）
    if (全部.indexOf(目標) > 全部.indexOf(卡片)) 目標.after(卡片);
    else 目標.before(卡片);
  };
  清單.addEventListener("pointerdown", (事件) => {
    const 把手 = 事件.target.closest("[data-drag]");
    if (!把手 || !清單.contains(把手) || !可以拖() || 事件.button > 0) return;
    事件.preventDefault();
    const 卡片 = 把手.closest("[data-order]");
    把手.setPointerCapture(事件.pointerId);   // 手指移出把手也繼續收到移動事件
    卡片.classList.add("dragging");
    拖 = { 卡片, 指標: 事件.pointerId, 最後X: 事件.clientX, 最後Y: 事件.clientY };
    // 拖到畫面上下邊緣時自動捲動（手指不動也會繼續捲）
    拖.捲動計時 = setInterval(() => {
      const 邊 = 70;
      const 速度 = 拖.最後Y < 邊 ? -12 : 拖.最後Y > innerHeight - 邊 ? 12 : 0;
      if (!速度) return;
      (清單.closest("dialog") || window).scrollBy(0, 速度);   // 在視窗裡拖就捲視窗，不要捲到後面的網頁
      移到(拖.最後X, 拖.最後Y);
    }, 30);
  });
  清單.addEventListener("pointermove", (事件) => {
    if (!拖 || 事件.pointerId !== 拖.指標) return;
    拖.最後X = 事件.clientX;
    拖.最後Y = 事件.clientY;
    移到(事件.clientX, 事件.clientY);
  });
  const 結束 = (事件) => {
    if (!拖 || 事件.pointerId !== 拖.指標) return;
    clearInterval(拖.捲動計時);
    拖.卡片.classList.remove("dragging");
    拖 = null;
    放開([...清單.querySelectorAll("[data-order]")].map((卡) => 卡.dataset.order));
  };
  清單.addEventListener("pointerup", 結束);
  清單.addEventListener("pointercancel", 結束);
  // 按把手不要觸發卡片本身的點擊（打開總覽、明細）
  清單.addEventListener("click", (事件) => { if (事件.target.closest("[data-drag]")) 事件.stopPropagation(); });
}
