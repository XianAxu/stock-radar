// 自訂首頁：總覽的每一塊要不要顯示、排在哪裡（視窗 #home-custom-dialog，入口在總覽最下面 #home-custom）
//   存在 localStorage「首頁版面」＝{順序: [區塊 id], 收起: [區塊 id]}；沒存過就是 index.html 寫的順序、全部顯示
//   收起來是加 class "home-off"（CSS 隱藏），不碰 hidden：hidden 是各區塊自己判斷「有沒有資料」用的，混在一起會互相蓋掉
// 總覽新增區塊時：在 首頁區塊們 加一行（順序跟 index.html 一樣），已經排過順序的人會自動插在原本的前一塊後面
// 用到 工具.js 的 拖動把手、拖動排序、讀設定；taiex.js 的 大盤畫、溫度.js 的 溫度畫（收起來時量不到寬度，放回來要重畫）
// 排在 溫度.js 後面；名字都用「首頁」開頭

const 首頁區塊們 = [
  { id: "taiex", 名: "大盤", 說明: "加權、櫃買指數和走勢線" },
  { id: "us-market", 名: "昨晚美股", 說明: "費半、那斯達克、S&P 500、道瓊" },
  { id: "home-mine", 名: "我的持股", 說明: "一行摘要、停損和目標價提醒", 收起提醒: "收起來就看不到停損、目標價提醒" },
  { id: "home-days", 名: "重要日子", 說明: "換股日、休市、法說會、除權息" },
  { id: "home-alert", 名: "自選股・持股今日異動", 說明: "有自選股或持股才會出現" },
  { id: "market", 名: "今日市場", 說明: "一句話摘要和市場數字" },
  { id: "home-breadth", 名: "市場溫度計", 說明: "站在月線上的股票比例" },
  { id: "home-ai", 名: "AI 消息面", 說明: "大盤和個股新聞整理" },
];
const 首頁存檔名 = "首頁版面";
const 首頁預設順序 = 首頁區塊們.map((x) => x.id);
const 首頁視窗 = document.getElementById("home-custom-dialog");
const 首頁區 = document.getElementById("home-section");

// 讀設定；不認得的（以後拿掉的區塊、壞掉的資料）丟掉，沒排過的新區塊插在預設的前一塊後面
function 首頁讀() {
  let 存 = {};
  try { 存 = JSON.parse(讀設定(首頁存檔名)) || {}; } catch {}
  const 認得 = (們) => [...new Set(Array.isArray(們) ? 們 : [])].filter((id) => 首頁預設順序.includes(id));
  const 順序 = 認得(存.順序);
  首頁預設順序.forEach((id, i) => {
    if (!順序.includes(id)) 順序.splice(i ? 順序.indexOf(首頁預設順序[i - 1]) + 1 : 0, 0, id);
  });
  return { 順序, 收起: 認得(存.收起) };
}
let 首頁版面 = 首頁讀();

function 首頁存() {
  try { localStorage.setItem(首頁存檔名, JSON.stringify(首頁版面)); } catch {}
}

// 照設定排好、收起來；剛放回來的圖要重畫
function 首頁套用() {
  const 入口 = document.getElementById("home-custom");
  let 有放回來 = false;
  首頁版面.順序.forEach((id) => {
    const 塊 = document.getElementById(id);
    const 收 = 首頁版面.收起.includes(id);
    if (塊.classList.contains("home-off") && !收) 有放回來 = true;
    塊.classList.toggle("home-off", 收);
  });
  // 順序真的不一樣才搬，免得每次打開網頁都白搬一次
  const 現在 = [...首頁區.children].map((x) => x.id).filter((id) => 首頁預設順序.includes(id));
  if (現在.join() !== 首頁版面.順序.join()) 首頁版面.順序.forEach((id) => 入口.before(document.getElementById(id)));
  if (有放回來) { 大盤畫(); 溫度畫(); }
  const 幾個 = 首頁版面.收起.length;
  入口.innerHTML = `
    ${幾個 === 首頁區塊們.length ? `<p class="home-hint">首頁的區塊都收起來了，按下面的按鈕可以放回來。</p>` : ""}
    <button class="ghost-btn" type="button" data-home-custom>自訂首頁${幾個 ? `（收起 ${幾個} 個）` : ""}</button>`;
}

function 首頁畫視窗() {
  const 改過 = 首頁版面.收起.length || 首頁版面.順序.join() !== 首頁預設順序.join();
  document.getElementById("home-custom-detail").innerHTML = `
    <div class="dialog-head">
      <div>
        <div class="dialog-title">自訂首頁</div>
        <div class="tile-sub">按住左邊的點點拖動換順序，取消打勾就收起來。改了會馬上存。</div>
      </div>
      <button class="dialog-close" aria-label="關閉">✕</button>
    </div>
    <ol class="home-custom-list can-drag">${首頁版面.順序.map((id) => {
      const 塊 = 首頁區塊們.find((x) => x.id === id);
      const 收 = 首頁版面.收起.includes(id);
      return `
      <li class="home-custom-row ${收 ? "off" : ""}" data-order="${id}">
        ${拖動把手()}
        <label>
          <span><b>${塊.名}</b><small>${收 && 塊.收起提醒 ? `<span class="home-custom-warn">${塊.收起提醒}</span>` : 塊.說明}</small></span>
          <input type="checkbox" data-home-show="${id}" ${收 ? "" : "checked"} aria-label="顯示${塊.名}">
        </label>
      </li>`;
    }).join("")}</ol>
    <div class="backup-buttons">
      <button class="hold-submit" type="button" data-home-done>完成</button>
      <button class="ghost-btn" type="button" data-home-reset ${改過 ? "" : "disabled"}>恢復預設</button>
    </div>`;
  // 清單每次重畫都是新的元素，所以拖動要重新接上
  拖動排序(首頁視窗.querySelector(".home-custom-list"), { 放開: 首頁改順序 });
}

function 首頁改(新的) {
  首頁版面 = { ...首頁版面, ...新的 };
  首頁存();
  首頁套用();
  首頁畫視窗();
}
const 首頁改順序 = (順序) => 首頁改({ 順序 });

首頁區.addEventListener("click", (事件) => {
  if (!事件.target.closest("[data-home-custom]")) return;
  首頁畫視窗();
  首頁視窗.showModal();
});
首頁視窗.addEventListener("click", (事件) => {
  const t = 事件.target;
  if (t === 首頁視窗 || t.closest(".dialog-close, [data-home-done]")) 首頁視窗.close();
  else if (t.closest("[data-home-reset]")) 首頁改({ 順序: [...首頁預設順序], 收起: [] });
});
首頁視窗.addEventListener("change", (事件) => {
  const id = 事件.target.dataset.homeShow;
  if (!id) return;
  const 收起 = 首頁版面.收起.filter((x) => x !== id);
  首頁改({ 收起: 事件.target.checked ? 收起 : [...收起, id] });
  首頁視窗.querySelector(`[data-home-show="${id}"]`).focus();
});
// 用鍵盤也能排：把手選到時按上、下鍵
首頁視窗.addEventListener("keydown", (事件) => {
  const 把手 = 事件.target.closest("[data-drag]");
  const 走 = { ArrowUp: -1, ArrowDown: 1 }[事件.key];
  if (!把手 || !走) return;
  事件.preventDefault();
  const id = 把手.closest("[data-order]").dataset.order;
  const 順序 = [...首頁版面.順序], 從 = 順序.indexOf(id), 到 = 從 + 走;
  if (到 < 0 || 到 >= 順序.length) return;
  順序.splice(從, 1);
  順序.splice(到, 0, id);
  首頁改({ 順序 });
  首頁視窗.querySelector(`[data-order="${id}"] [data-drag]`).focus();
});

首頁套用();
