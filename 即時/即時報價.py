# 即時報價：只在自己電腦上跑的小網站，盤中看大盤、櫃買、持股、觀察股、ETF 的現價
#   用法：python 即時/即時報價.py  → 自動打開 http://localhost:8766/即時/即時.html
#   資料：證交所「基本市況報導網站」mis.twse.com.tw（盤中大約 5 秒更新一次；上市、上櫃、指數都有）
#     - 不是正式開放給程式用的介面：格式可能改、問太快會被暫時封鎖（經驗是 5 秒內最多 3 次）
#     - 一次最多大約 160 檔（其實是網址長度約 2,000 字的限制），這裡每批 100 檔
#     - 要先開它的首頁拿 cookie，再問報價
#   為什麼要自己跑伺服器：GitHub Pages 的網頁不能直接問 mis.twse.com.tw（瀏覽器的跨網站限制），
#     所以由這支程式代問，網頁再跟這支程式要；另外即時報價有轉發的授權規定，只給自己看，不放上網站
#   持股、觀察股在 即時/設定.json（.gitignore，不會上傳）；網頁每 10 秒問一次，這支程式最快 8 秒才真的問證交所一次
#   只用標準函式庫
import http.cookiejar
import http.server
import json
import os
import ssl
import threading
import time
import urllib.request
import webbrowser
from datetime import datetime, timedelta, timezone

專案 = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
設定路徑 = os.path.join(專案, "即時", "設定.json")
連接埠 = 8766
台灣時區 = timezone(timedelta(hours=8))
多久問一次 = 8        # 秒：最快多久跟證交所要一次（網頁再頻繁也只用快取）
每批 = 100
指數們 = {"t00": "加權指數", "o00": "櫃買指數"}

鎖 = threading.Lock()
快取 = {"時間": 0, "資料": None}
走勢 = {}            # {代號: [[時間 "09:01:05", 價, 累積張數], ...]}（指數沒有張數＝None）：這支程式開著的時候累積的盤中走勢
走勢日期 = None
開門器 = None        # 帶著 cookie 的 urllib opener


def 讀設定():
    with open(設定路徑, encoding="utf-8") as 檔案:
        return json.load(檔案)


def 準備開門器():
    """開證交所首頁拿 cookie（沒有 cookie 有時候會拿到空資料）"""
    global 開門器
    罐 = http.cookiejar.CookieJar()
    # Python 3.13 起預設用「嚴格」的憑證格式檢查，證交所 mis 的憑證少一個欄位（Subject Key Identifier）會被擋；
    # 只關掉這個格式檢查，憑證是不是證交所的照樣會驗證
    安全 = ssl.create_default_context()
    安全.verify_flags &= ~getattr(ssl, "VERIFY_X509_STRICT", 0)
    開門器 = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(罐), urllib.request.HTTPSHandler(context=安全))
    開門器.addheaders = [("User-Agent", "Mozilla/5.0")]
    開門器.open("https://mis.twse.com.tw/stock/index", timeout=10).read()


def 數(文字):
    """MIS 的數字都是文字（"2000.0000"），沒有成交是 "-"；換成 float 或 None"""
    try:
        return float(文字)
    except (TypeError, ValueError):
        return None


def 問證交所(代號們):
    """代號們（不分上市上櫃）→ {代號: {...}}；不知道是上市還是上櫃，所以 tse_、otc_ 都問，證交所只會回傳存在的那個"""
    if 開門器 is None:
        準備開門器()
    要問 = [f"tse_{c}.tw" for c in 指數們 if c.startswith("t")] + [f"otc_{c}.tw" for c in 指數們 if c.startswith("o")]
    for c in 代號們:
        要問 += [f"tse_{c}.tw", f"otc_{c}.tw"]
    結果 = {}
    for k in range(0, len(要問), 每批):
        網址 = "https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=" + "|".join(要問[k:k + 每批]) + "&json=1&delay=0"
        回 = json.loads(開門器.open(網址, timeout=10).read())
        for x in 回.get("msgArray", []):
            現 = 數(x.get("z"))
            if 現 is None:   # 這一刻剛好沒成交（或收盤前集合競價）：先用最佳買價
                現 = 數((x.get("b") or "").split("_")[0])
            結果[x["c"]] = {
                "名稱": 指數們.get(x["c"], x.get("n", "")),
                "市場": x.get("ex"),
                "現": 現, "昨": 數(x.get("y")), "開": 數(x.get("o")), "高": 數(x.get("h")), "低": 數(x.get("l")),
                "量": 數(x.get("v")),          # 累積成交張數（指數沒有）
                "時間": x.get("t"), "日期": x.get("d"),
            }
        if k + 每批 < len(要問):
            time.sleep(2)
    return 結果


def 報價():
    """有 8 秒內的快取就直接用；不然問一次證交所，順便把現價記進盤中走勢"""
    global 走勢日期
    with 鎖:
        if 快取["資料"] and time.time() - 快取["時間"] < 多久問一次:
            return 快取["資料"]
        設定 = 讀設定()
        代號們 = list(dict.fromkeys([x["代號"] for x in 設定.get("持股", [])] + 設定.get("觀察", []) + 設定.get("ETF", [])))
        try:
            資料 = 問證交所(代號們)
        except Exception as 錯:
            try:
                準備開門器()           # cookie 過期之類：重新拿一次 cookie，下次再試
            except Exception:
                pass
            快取["時間"] = time.time()   # 失敗也要等 8 秒才再問，不要一直打證交所
            舊 = 快取["資料"] or {}
            return {**舊, "錯誤": f"這次沒拿到資料（{錯}），等一下會自己再試"}
        今天 = next((v["日期"] for v in 資料.values() if v.get("日期")), None)
        if 今天 != 走勢日期:
            走勢.clear()
            走勢日期 = 今天
        for c, v in 資料.items():
            if v["現"] is None or not v["時間"]:
                continue
            點們 = 走勢.setdefault(c, [])
            if not 點們 or 點們[-1][0] != v["時間"]:
                點們.append([v["時間"], v["現"], v.get("量")])
        現在 = datetime.now(台灣時區)
        結果 = {
            "問的時間": f"{現在:%H:%M:%S}",
            "開盤中": 現在.weekday() < 5 and (9, 0) <= (現在.hour, 現在.minute) <= (13, 35),
            "設定": 設定, "報價": 資料, "走勢": 走勢,
        }
        快取.update(時間=time.time(), 資料=結果)
        return 結果


class 處理(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *參數, **選項):
        super().__init__(*參數, directory=專案, **選項)   # 網頁、工具.js、style.css 都從專案最上層拿

    def do_GET(self):
        if self.path.startswith("/api/報價") or self.path.startswith("/api/%E5%A0%B1%E5%83%B9"):
            內容 = json.dumps(報價(), ensure_ascii=False).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(內容)
            return
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")   # 改了網頁重新整理就看得到，不用清快取
        super().end_headers()

    def log_message(self, *參數):
        pass   # 不要每次網頁來問就印一行


if __name__ == "__main__":
    if not os.path.exists(設定路徑):
        raise SystemExit("找不到 即時/設定.json：把 即時/設定範例.json 複製一份改名成 設定.json，填上自己的持股")
    伺服器 = http.server.ThreadingHTTPServer(("127.0.0.1", 連接埠), 處理)
    網址 = f"http://localhost:{連接埠}/%E5%8D%B3%E6%99%82/%E5%8D%B3%E6%99%82.html"
    print(f"即時報價已開在 http://localhost:{連接埠}/即時/即時.html （關掉這個視窗或按 Ctrl+C 結束）")
    if not os.environ.get("即時不開瀏覽器"):
        webbrowser.open(網址)
    try:
        伺服器.serve_forever()
    except KeyboardInterrupt:
        pass
