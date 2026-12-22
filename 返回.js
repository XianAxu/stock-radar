// 手機返回鍵（瀏覽器的「上一頁」）：有視窗打開時，先關最上面那個視窗，不要直接離開網站
// 做法：瀏覽器不能攔截返回鍵，所以每打開一個視窗就多塞一筆瀏覽紀錄，
//   history.state.視窗層 記「這一筆的時候開著幾個視窗」。按返回＝退掉一筆，再把多的視窗關掉
//   用 ✕ 關視窗時，也要把多塞的那筆退掉，不然之後要多按一次返回才離得開
// 用 MutationObserver 盯著所有 <dialog> 的 open 屬性，所以不管哪個檔案開的視窗都有效，新視窗也不用另外改
//   （不用 dialog 的 close 事件：有的瀏覽器不一定會發，見 走勢放大.js）
// 也負責：不小心拖到視窗外面放開滑鼠時，不要把視窗關掉（最下面）；重新整理後回到原本的分頁（分頁.js 把目前分頁記在網址最後面，例如 #hold）
// 要排在所有程式最後面；最上層的名字都用「返回」開頭

const 返回開著 = [];        // 開著的視窗，照打開的順序，最後一個在最上面
let 返回退回中 = false;     // 我們自己叫瀏覽器退回（history.go），還沒退完

const 返回層 = () => history.state?.視窗層 || 0;

// 讓「瀏覽紀錄的層數」跟「開著的視窗數」一樣
function 返回對齊() {
  if (返回退回中) return;   // 等退完（popstate）再對齊
  const 差 = 返回開著.length - 返回層();
  if (差 < 0) {
    返回退回中 = true;
    history.go(差);
    return;
  }
  for (let i = 0; i < 差; i++) history.pushState({ 視窗層: 返回層() + 1 }, "");
}

new MutationObserver((變動們) => {
  // 同一個視窗「先關再開」（換看另一檔股票）會一起送來：重新排到最上面，數量不變，紀錄就不會多
  new Set(變動們.map((x) => x.target)).forEach((視窗) => {
    const 第幾 = 返回開著.indexOf(視窗);
    if (第幾 >= 0) 返回開著.splice(第幾, 1);
    if (視窗.open) 返回開著.push(視窗);
  });
  返回對齊();
}).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] });

window.addEventListener("popstate", () => {
  // 退回的那一筆，網址可能還是之前的分頁：改成現在看的這頁，重新整理才不會跑錯
  分頁記網址(document.querySelector("#sections .active").dataset.section);
  if (返回退回中) { 返回退回中 = false; 返回對齊(); return; }
  // 使用者按了返回：從最上面開始關；按各視窗自己的 ✕，它們關閉時要做的事才會照做（例如放大圖要更新小圖）
  返回開著.slice(返回層()).reverse().forEach((視窗) => {
    視窗.querySelector(".dialog-close")?.click();
    if (視窗.open) 視窗.close();
  });
});

// 點視窗外面的暗色區域會關掉視窗（各檔案自己寫的）。但在格子裡按住滑鼠選字、拖到外面才放開，
//   瀏覽器也會說「點到視窗」；點到視窗邊緣的留白也是。所以這裡先檢查：按下和放開都在視窗外面才放行
//   用捕獲（第三個參數 true）：比每個視窗自己的 click 先收到，不放行就不會傳下去
const 返回在外面 = (事件) => {
  if (事件.target.tagName !== "DIALOG") return false;
  const 框 = 事件.target.getBoundingClientRect();
  return 事件.clientX < 框.left || 事件.clientX > 框.right || 事件.clientY < 框.top || 事件.clientY > 框.bottom;
};
let 返回按在外面 = false;
document.addEventListener("pointerdown", (事件) => { 返回按在外面 = 返回在外面(事件); }, true);
document.addEventListener("click", (事件) => {
  if (事件.target.tagName === "DIALOG" && !(返回按在外面 && 返回在外面(事件))) 事件.stopPropagation();
}, true);

返回對齊();   // 視窗開著時重新整理：視窗沒了，把留下來的紀錄退掉

// 重新整理後回到原本的分頁：用按按鈕的方式，那一頁才會照平常那樣畫迷你圖、算定期定額
if (分頁一開始 !== "home") document.querySelector(`#sections [data-section="${分頁一開始}"]`).click();
