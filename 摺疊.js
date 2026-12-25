// 個股總覽太長：走勢圖以下的區塊先收成一列「名稱＋一行重點」，點了才展開
//   stock.js 的 打開總覽 用 摺疊(名稱, 代號, 內容) 把每個區塊包起來；內容是空的就不顯示
//   使用者點開的會記住（localStorage「總覽展開」＝[名稱們]），看別檔股票時一樣是開的
// 新增區塊時：打開總覽 用 摺疊() 包起來，再到 摺疊重點們 加一行（回傳那一行重點；沒有就只顯示名稱）
// 走勢資料、重大訊息、財報趨勢比較晚載入：載好後呼叫 摺疊補重點() 重寫那一行
// 名字都用「摺疊」開頭；排在 stock.js 後面

const 摺疊存檔名 = "總覽展開";
let 摺疊開著 = [];
try { const 存 = JSON.parse(讀設定(摺疊存檔名)); if (Array.isArray(存)) 摺疊開著 = 存; } catch {}

const 摺疊字 = (n, 字) => `<b class="${色(n)}">${字}</b>`;
const 摺疊等走勢 = "載入中…";
const 摺疊走勢 = (代號) => (typeof 走勢資料 === "undefined" ? null : 走勢資料.全部[代號] || []);
const 摺疊警 = (字, 要警) => (要警 ? `<b class="ov-warn">${字}</b>` : 字);
const 摺疊接 = (們) => 們.filter(Boolean).join("・");

const 摺疊重點們 = {
  "52 週高低": (代號) => {
    const 數列 = 摺疊走勢(代號), 收 = 量能資料.全部[代號]?.[0];
    if (!數列) return 摺疊等走勢;
    const [高, 低] = 數列[5] || [];
    if (高 == null || !收) return "上市不到一年";
    const 距 = (收 / 高 - 1) * 100;
    const 位置 = 高 > 低 ? Math.min(100, Math.max(0, ((收 - 低) / (高 - 低)) * 100)) : 100;
    return `${距 >= -0.5 ? "收在 52 週新高附近" : `比 52 週高點低 ${Math.abs(距).toFixed(1)}%`}・一年區間 ${位置.toFixed(0)}% 位置`;
  },
  "支撐壓力": (代號) => {
    const 數列 = 摺疊走勢(代號);
    if (!數列) return 摺疊等走勢;
    const 結果 = 數列.length && 支撐算(數列);
    if (!結果) return "資料不夠";
    const 寫 = (名, x) => (x ? `${名} ${支撐價(x.價)}（${號((x.價 / 結果.現價 - 1) * 100, 1)}%）` : `15% 內沒有${名}`);
    return 摺疊接([寫("壓力", 結果.壓力們[0]), 寫("支撐", 結果.支撐們[0])]);
  },
  "AI 消息面": (代號) => {
    const x = 消息近期(代號)[0];
    return x ? `${月日(x.日期)} <b class="${x.方向 ? 消息方向類(x.方向) : ""}">${消息方向字(x.方向)}</b>・${跳脫(x.原因)}` : "";
  },
  "近期重大訊息": (代號) => {
    if (typeof 重大訊息資料 === "undefined") return "載入中…";
    const 們 = 重大訊息資料.訊息[代號] || [];
    return 們.length ? `${們.length} 則・${月日(們[0][0])} ${跳脫(們[0][2])}` : "最近 30 天沒有";
  },
  "公司活動": (代號) => {
    const 今天 = 公司活動資料.日期, 法說們 = 公司活動資料.法說會[代號] || [], 買回們 = 公司活動資料.庫藏股[代號] || [];
    const 要開 = 法說們.map((x) => x[0]).filter((d) => d >= 今天).sort()[0];
    const 買回中 = 買回們.some((x) => x[7] !== "Y" && x[5] <= 今天);
    return 摺疊接([要開 ? `法說會 ${短日期(要開)}` : 法說們.length && "法說會已舉行", 買回們.length && (買回中 ? "庫藏股買回中" : `庫藏股 ${買回們.length} 筆`)]);
  },
  "三大法人": (代號) => {
    const 法人 = 雷達資料.全部[代號];
    return 法人 ? `外資 ${摺疊字(法人[0], 號逗(法人[0]))}・投信 ${摺疊字(法人[1], 號逗(法人[1]))}・合計 ${摺疊字(法人[3], 號逗(法人[3]))} 張` : "今天沒有資料";
  },
  "成交量能": (代號) => {
    const 量 = 量能資料.全部[代號];
    return 量 ? `${逗(量[3])} 張・平常的 ${量[5].toFixed(2)} 倍` : "";
  },
  "融資融券": (代號) => {
    const 融 = 融資資料.全部[代號];
    return 融 ? `融資今日 ${摺疊字(融[1], 號逗(融[1]))} 張・${融資資料.幾日} 日 ${摺疊字(融[2], 號逗(融[2]))} 張` : "";
  },
  "更多籌碼": (代號) => {
    const [, , , 外資, , 當沖] = 補充籌碼(代號);
    return 摺疊接([外資 != null && `外資持股 ${外資.toFixed(1)}%`, 當沖 != null && 摺疊警(`當沖比 ${當沖.toFixed(1)}%`, 當沖 >= 40)]);
  },
  "大戶持股": (代號) => {
    const 大 = 個股大戶[代號];
    return `千張大戶 ${大.千張.toFixed(1)}%${大.千張變化 === undefined ? "" : `・一週 ${摺疊字(大.千張變化, 號(大.千張變化))}`}`;
  },
  "營收和估值": (代號) => {
    const 估 = 估值資料.全部[代號], 營 = 營收資料.全部[代號];
    return 摺疊接([營 && 營[3] != null && `營收年增 ${摺疊字(營[3], `${號(營[3], 1)}%`)}`, 估 && (估[0] ? `本益比 ${估[0].toFixed(1)}` : "本益比 虧損"), 估 && `殖利率 ${估[1].toFixed(1)}%`]);
  },
  "財務體質": (代號) => {
    const [, 毛利, , , , 負債, , , ROE] = 財報資料.全部[代號];
    return 摺疊接([毛利 != null && `毛利率 ${毛利.toFixed(1)}%`, ROE != null && `ROE ${ROE.toFixed(1)}%`, 負債 != null && 摺疊警(`負債比 ${負債.toFixed(1)}%`, 負債 > 排雷門檻.負債比)]);
  },
  "財報季度趨勢": (代號) => {
    if (typeof 財報趨勢資料 === "undefined") return "載入中…";
    const 比 = 補充趨勢比較(代號);
    if (!比) return "";
    return 摺疊接([
      比.EPS差 != null && `單季 EPS ${比.去年EPS.toFixed(2)} → ${摺疊字(比.EPS差, 比.EPS.toFixed(2))} 元`,
      比.毛利差 != null && `毛利率 ${摺疊字(比.毛利差, 號(比.毛利差, 1))} 個百分點`]);
  },
};

// 重點算不出來（例如某份資料沒載入）時只是少一行字，不能讓整個總覽打不開
function 摺疊重點(名, 代號) {
  try { return 摺疊重點們[名]?.(代號) || "點開看細節"; } catch { return "點開看細節"; }
}

function 摺疊(名, 代號, 內容) {
  if (!內容.trim()) return "";
  return `
    <details class="ov-fold" data-fold="${名}" data-for="${代號}" ${摺疊開著.includes(名) ? "open" : ""}>
      <summary><b>${名}</b><span class="ov-fold-sum">${摺疊重點(名, 代號)}</span></summary>
      ${內容}
    </details>`;
}

const 摺疊工具列 = `<div class="ov-fold-tools"><span>點一列看細節，下次會記得</span><button type="button" data-fold-all></button></div>`;
const 摺疊們 = () => [...document.querySelectorAll("#stock-detail .ov-fold")];

function 摺疊補重點() {
  摺疊們().forEach((摺) => { 摺.querySelector(".ov-fold-sum").innerHTML = 摺疊重點(摺.dataset.fold, 摺.dataset.for); });
}
// 把「載入中」的區塊換成真的；載完發現這檔沒有資料，就整列拿掉
function 摺疊換內容(舊, 新) {
  const 摺 = 舊.closest(".ov-fold");
  舊.outerHTML = 新;
  if (!新.trim()) 摺?.remove();
}
function 摺疊標按鈕() {
  const 鈕 = document.querySelector("[data-fold-all]");
  if (鈕) 鈕.textContent = 摺疊們().every((x) => x.open) ? "全部收起" : "全部展開";
}
function 摺疊記(名們, 開) {
  摺疊開著 = 摺疊開著.filter((x) => !名們.includes(x));
  if (開) 摺疊開著.push(...名們);
  try { localStorage.setItem(摺疊存檔名, JSON.stringify(摺疊開著)); } catch {}
}
// 按「跳到：籌碼」時，把那一段的區塊都打開（只是這次看，不記住）；走勢圖本來就開著，不用
function 摺疊打開段落(錨點) {
  if (錨點.dataset.anchor === "走勢") return;
  for (let 下 = 錨點.nextElementSibling; 下 && !下.matches(".ov-anchor"); 下 = 下.nextElementSibling) {
    if (下.matches(".ov-fold")) 下.open = true;
  }
}

document.getElementById("stock-dialog").addEventListener("click", (事件) => {
  const 列 = 事件.target.closest(".ov-fold > summary");
  if (列) 摺疊記([列.parentElement.dataset.fold], !列.parentElement.open);   // 點的當下還沒切換，所以記相反的
  if (事件.target.closest("[data-fold-all]")) {
    const 們 = 摺疊們(), 開 = !們.every((x) => x.open);
    們.forEach((x) => { x.open = 開; });
    摺疊記(們.map((x) => x.dataset.fold), 開);
  }
});
// toggle 事件不會往上傳，用捕獲（true）才收得到
document.getElementById("stock-dialog").addEventListener("toggle", (事件) => {
  if (事件.target.matches(".ov-fold")) { 摺疊標按鈕(); 總覽標目前(); }
}, true);
