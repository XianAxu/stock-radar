// 手機、平板最下面固定的分頁列（#tabbar）：總覽、自選、持股、策略、更多；其他分頁收在「更多」視窗（#more-dialog）
//   電腦上不顯示（style.css 的 .tabbar），還是用最上面那排 #sections；手機上反過來，#sections 藏起來
// 按下去＝幫你按 #sections 裡那顆按鈕（藏起來也按得到），所以各程式掛在 #sections 按鈕上的動作（畫迷你圖、算定期定額…）照常執行
// 新增分頁時不用改這裡：沒放在 底部列主要 的，會自動出現在「更多」；想要有說明就在 底部列說明 加一行
// 排在 分頁.js 後面；名字都用「底部列」開頭

const 底部列圖示 = (路徑) => `<svg viewBox="0 0 24 24" aria-hidden="true">${路徑}</svg>`;
const 底部列主要 = {
  home: ["總覽", 底部列圖示(`<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>`)],
  watch: ["自選", 底部列圖示(`<path d="m12 4 2.5 5.1 5.5.8-4 3.9 1 5.6-5-2.7-5 2.7 1-5.6-4-3.9 5.5-.8z"/>`)],
  hold: ["持股", 底部列圖示(`<path d="M12 4a8 8 0 1 0 8 8h-8z"/><path d="M15 3.6A8 8 0 0 1 20.4 9H15z"/>`)],
  strategy: ["策略", 底部列圖示(`<path d="M4 18l5-6 4 3 7-9"/><path d="M15 6h5v5"/>`)],
};
const 底部列更多圖 = 底部列圖示(`<path d="M5 7h14M5 12h14M5 17h14"/>`);
const 底部列說明 = {
  chips: "外資、投信買賣超排行", week: "這週漲跌和法人動向", volume: "強弱勢、爆量、創新高", sector: "哪個族群最強、最弱",
  holders: "千張大戶每週增減", etf: "ETF 排行、配息", filter: "自己設條件找股票", dca: "每月固定買會怎樣",
};

const 底部列 = document.getElementById("tabbar");
const 底部列視窗 = document.getElementById("more-dialog");
const 底部列分頁鈕 = (分頁) => 分頁列.querySelector(`[data-section="${分頁}"]`);

底部列.innerHTML = Object.entries(底部列主要)
  .map(([分頁, [名, 圖]]) => `<button type="button" data-tab="${分頁}">${圖}<span>${名}</span></button>`).join("")
  + `<button type="button" data-tab-more aria-haspopup="dialog">${底部列更多圖}<span>更多</span></button>`;

// 標出現在在哪一頁；在「更多」裡的分頁時，最後一顆寫那一頁的名字，才知道自己在哪
function 底部列標目前(分頁) {
  底部列.querySelectorAll("[data-tab]").forEach((鈕) => {
    鈕.classList.toggle("active", 鈕.dataset.tab === 分頁);
    if (鈕.dataset.tab === 分頁) 鈕.setAttribute("aria-current", "page"); else 鈕.removeAttribute("aria-current");
  });
  const 更多 = 底部列.querySelector("[data-tab-more]");
  const 在更多 = !(分頁 in 底部列主要);
  更多.classList.toggle("active", 在更多);
  更多.querySelector("span").textContent = 在更多 ? 底部列分頁鈕(分頁).textContent : "更多";
}

// 「更多」的內容照 #sections 的順序；市場那組放一起，剩下的（選股篩選、定期定額）放另一組
function 底部列畫更多() {
  const 目前 = 分頁列.querySelector(".active")?.dataset.section;
  const 組們 = [[]];
  [...分頁列.children].forEach((x) => {
    if (x.matches(".nav-sep")) { if (組們.length < 2 && 組們[0].length) 組們.push([]); }
    else if (!(x.dataset.section in 底部列主要)) 組們.at(-1).push(x);
  });
  底部列視窗.firstElementChild.innerHTML = `
    <div class="dialog-head">
      <div class="dialog-title">更多</div>
      <button class="dialog-close" aria-label="關閉">✕</button>
    </div>
    ${組們.filter((組) => 組.length).map((組) => `<div class="more-grid">${組.map((x) => `
      <button type="button" data-more="${x.dataset.section}" class="${x.dataset.section === 目前 ? "active" : ""}">
        <b>${x.textContent}</b><small>${底部列說明[x.dataset.section] || ""}</small></button>`).join("")}</div>`).join("")}`;
}

function 底部列前往(分頁) {
  底部列分頁鈕(分頁).click();
  scrollTo(0, 0);
}
底部列.addEventListener("click", (事件) => {
  const 鈕 = 事件.target.closest("button");
  if (!鈕) return;
  if (鈕.dataset.tab) 底部列前往(鈕.dataset.tab);
  else {
    // 關視窗時 返回.js 會退回一筆瀏覽紀錄，瀏覽器會順便捲回「打開更多之前」的位置，換到新分頁就停在中間
    //   所以打開前先改成「不要自己捲」（這個設定是跟著每一筆紀錄的），退回之後再改回來
    history.scrollRestoration = "manual";
    底部列畫更多();
    底部列視窗.showModal();
  }
});
底部列視窗.addEventListener("click", (事件) => {
  const 鈕 = 事件.target.closest("[data-more]");
  if (事件.target === 底部列視窗 || 鈕 || 事件.target.closest(".dialog-close")) 底部列視窗.close();
  if (鈕) 底部列前往(鈕.dataset.more);
});
window.addEventListener("popstate", () => setTimeout(() => { if (!底部列視窗.open) history.scrollRestoration = "auto"; }));   // 等 返回.js 把視窗關好再看
底部列標目前(分頁列.querySelector(".active").dataset.section);
