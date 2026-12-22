# 共用工具：跟證交所（上市）、櫃買中心（上櫃）要資料的程式都放這裡，其他程式用 import 拿來用
#
# 結構：每種資料都有三個函式
#   抓上市XX(day)：證交所的資料
#   抓上櫃XX(day)：櫃買中心的資料，整理成跟上市「一模一樣的格式」
#   抓XX(day)    ：把上市、上櫃合併起來；其他程式都用這個，就自動包含上櫃股票
import html
import http.client
import json
import os
import re
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

台灣時區 = timezone(timedelta(hours=8))


def 要資料(網址, 重試等待=(10, 30)):
    """向網址要 JSON 資料（大部分交易所的網址都是 JSON）
    主機偶爾回 200 但內容是空的或維護網頁（不是 JSON）：等一下再要一次，跟 5xx 一樣最多再試兩次
    2026-12-21 證交所 OpenAPI 董監質押（t187ap11_L）回了空內容，財報.py 那天沒更新"""
    for 等待 in (*重試等待, None):
        原始 = 要原始(網址, 重試等待)
        try:
            return json.loads(原始)
        except json.JSONDecodeError:
            if 等待 is None:
                raise
            print(f"回應不是 JSON（{len(原始)} bytes：{原始[:40]!r}），{等待} 秒後重試：{網址}")
        time.sleep(等待)


def 要原始(網址, 重試等待=(10, 30)):
    """向網址要原始內容（bytes），不是 JSON 的（例如集保的 CSV）自己再解碼
    網路偶爾會卡住（逾時）或交易所主機暫時出錯（5xx）：等一下再試，最多再試兩次（等 10 秒、30 秒）
    曾經因為一次逾時，ETF.py 整天沒更新（2026-12-12）；4xx（網址錯、沒權限）重試也沒用，直接報錯
    資料傳到一半斷掉（IncompleteRead）、連線被對方切斷也要重試：2026-12-14 櫃買行情傳到一半斷線，ETF 那天沒更新"""
    請求 = urllib.request.Request(網址, headers={"User-Agent": "Mozilla/5.0"})
    for 等待 in (*重試等待, None):
        try:
            return urllib.request.urlopen(請求, timeout=60).read()
        except urllib.error.HTTPError as 錯誤:
            if 錯誤.code < 500 or 等待 is None:
                raise
            print(f"交易所回應 {錯誤.code}，{等待} 秒後重試：{網址}")
        except (TimeoutError, urllib.error.URLError, http.client.HTTPException, ConnectionError) as 錯誤:
            if 等待 is None:
                raise
            print(f"連線失敗（{錯誤}），{等待} 秒後重試：{網址}")
        time.sleep(等待)


def 轉數字(文字):
    """把 "2,260.00" 這種文字換成數字；沒有成交的 "--" 會回傳 None"""
    文字 = 文字.replace(",", "").strip()
    try:
        return float(文字)
    except ValueError:
        return None


def 是個股(代號):
    """只要 4 位數字、不是 00 開頭的代號，也就是排除 ETF"""
    return len(代號) == 4 and 代號.isdigit() and not 代號.startswith("00")


def 是ETF(代號):
    """00 開頭的 ETF：0050（4 碼）、006208（6 碼）、00631L（5 碼數字＋1 個英文字母）都算"""
    return 代號.startswith("00") and re.fullmatch(r"\d{4,6}[A-Z]?", 代號) is not None


def ETF類型(代號):
    """看代號最後的英文字母分類（交易所的命名規則）；沒有字母的是一般股票型（含海外股票）"""
    字母 = 代號[-1]
    if 字母 == "L":
        return "槓桿"
    if 字母 == "R":
        return "反向"
    if 字母 in "BCD":
        return "債券"   # B 債券、C 債券（含期貨）、D 主動式債券
    if 字母 == "A":
        return "主動"
    if 字母 == "U":
        return "期貨"   # 黃金、石油、美元指數等
    if 字母 == "T":
        return "平衡"   # 股票＋債券
    return "股票"


# 下面「抓XX」的函式都有一個 要= 的選項：決定留下哪些代號，預設 是個股（排除 ETF）
#   ETF.py 會傳 要=是ETF，就只留 ETF；其他程式不用改，照舊只拿到個股


def 合併(上市, 上櫃, 名稱):
    """把上市、上櫃兩份 {代號: 資料} 合成一份
    上市沒資料（假日）就回傳 None；上市有、上櫃卻沒有，代表櫃買中心還沒公布，直接報錯，
    避免存下「只有上市」的不完整資料（GitHub Actions 會顯示失敗，健康檢查也會亮燈）"""
    if not 上市:
        return None
    if not 上櫃:
        raise RuntimeError(f"證交所有{名稱}資料，但櫃買中心還沒有，晚一點再試")
    return {**上市, **上櫃}


def 櫃買日期(day):
    """櫃買中心的網址用 2026/12/04 這種日期格式"""
    return f"{day:%Y/%m/%d}"


def 櫃買表(資料):
    """櫃買中心回傳的第一張表；沒資料（假日）就回傳 None"""
    if (資料.get("stat") or "").lower() != "ok":
        return None
    表們 = 資料.get("tables") or []
    if not 表們 or not 表們[0].get("data"):
        return None
    return 表們[0]


# ===== 收盤行情 =====
# 行情暫存：同一天的行情、法人，走勢圖、量能排行、族群輪動、ETF、法人連續 以前各自上網下載一次（一次更新要問好幾遍，
#   櫃買又常斷線要等重試，量能排行曾經一步就花 10 分鐘）。現在第一次下載的原始內容存在 暫存/行情/，
#   之後誰要同一天的行情、法人就直接讀檔。GitHub 上用 actions/cache 把這個資料夾留到下一次，前幾天的也不用重抓。
#   只存「有資料」的回應（假日、還沒公布的不存，下次照樣上網問）；超過 14 天的自動刪掉（量能排行、族群輪動只要最近 6 個交易日）；暫存/ 不上傳（.gitignore）
#   檔名：上市20261204.json、上櫃20261204.json（行情）、上市法人20261204.json、上櫃法人20261204.json
行情暫存資料夾 = os.path.join("暫存", "行情")


def 行情要資料(網址, 檔名, 有資料, day):
    """跟 要資料 一樣，但先看 暫存/行情/檔名 有沒有；沒有才上網，有資料（有資料(回應) 是 True）就存起來
    櫃買傍晚的數字有時還會再改（2026-12-18 力致 17:30 是 275 張、18:20 變 382 張），
    所以「當天就存的」暫存只在當天用；過了那天再用到時重抓一次（之後的就是最後的數字，一直用）"""
    路徑 = os.path.join(行情暫存資料夾, 檔名)
    if os.path.exists(路徑):
        存的那天 = datetime.fromtimestamp(os.path.getmtime(路徑), 台灣時區).date()
        if 存的那天 > day or datetime.now(台灣時區).date() == day:
            with open(路徑, encoding="utf-8") as 檔案:
                return json.load(檔案)
    資料 = 要資料(網址)
    if 有資料(資料):
        os.makedirs(行情暫存資料夾, exist_ok=True)
        # 先寫到暫時檔、寫完再改名：好幾支程式同時跑（update.yml 分路線一起跑）時，別人才不會讀到寫一半的檔案
        暫時 = f"{路徑}.{os.getpid()}.tmp"
        with open(暫時, "w", encoding="utf-8", newline="\n") as 檔案:
            json.dump(資料, 檔案, ensure_ascii=False, separators=(",", ":"))
        os.replace(暫時, 路徑)
        太舊 = f"{datetime.now(台灣時區).date() - timedelta(days=14):%Y%m%d}"
        for 名 in os.listdir(行情暫存資料夾):
            日期 = re.search(r"\d{8}", 名)
            if 日期 and 日期.group() < 太舊:
                try:
                    os.remove(os.path.join(行情暫存資料夾, 名))
                except FileNotFoundError:   # 別的程式剛好也在刪
                    pass
    return 資料


def 行情有暫存(day):
    """上市、上櫃兩份都有可以用的暫存（規則跟 行情要資料 一樣）：抓最近幾天 就不用為了「別太頻繁」休息"""
    今天 = datetime.now(台灣時區).date()
    for 市場 in ("上市", "上櫃"):
        路徑 = os.path.join(行情暫存資料夾, f"{市場}{day:%Y%m%d}.json")
        if not os.path.exists(路徑):
            return False
        if datetime.fromtimestamp(os.path.getmtime(路徑), 台灣時區).date() <= day and 今天 != day:
            return False
    return True


def 抓上市行情(day, 要=是個股):
    """抓某一天所有上市個股的收盤行情；那天沒開盤就回傳 None"""
    資料 = 行情要資料(f"https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX?date={day:%Y%m%d}&type=ALLBUT0999&response=json",
                  f"上市{day:%Y%m%d}.json", lambda 資料: 資料.get("stat") == "OK", day)
    if 資料.get("stat") != "OK":
        return None

    # 回傳的資料裡有好幾張表，找出標題有「每日收盤行情」的那一張
    表 = next(t for t in 資料["tables"] if "每日收盤行情" in (t.get("title") or ""))
    欄 = {名稱: i for i, 名稱 in enumerate(表["fields"])}

    行情 = {}
    for 列 in 表["data"]:
        代號 = 列[欄["證券代號"]].strip()
        if not 要(代號):
            continue

        收盤 = 轉數字(列[欄["收盤價"]])
        價差 = 轉數字(列[欄["漲跌價差"]]) or 0
        if 收盤 is None:   # 今天沒有成交
            continue

        # 漲跌欄長得像 <p style= color:red>+</p>，看裡面是 + 還是 - 決定正負
        # 「X」是「不比價」（例如減資後恢復交易），證交所的價差會寫 0，但股價其實有變
        #   先放 None，等一下由 抓行情 用前一天的收盤價補算（見 補漲跌）
        符號欄 = 列[欄["漲跌(+/-)"]]
        if "X" in 符號欄:
            漲跌 = None
        else:
            漲跌 = 價差 if "+" in 符號欄 else -價差 if "-" in 符號欄 else 0
        行情[代號] = 整理一檔(代號, 列[欄["證券名稱"]], 收盤, 漲跌, 列[欄["成交股數"]], 列[欄["成交金額"]], "上市",
                         [轉數字(列[欄[名]]) for 名 in ("開盤價", "最高價", "最低價")])
    return 行情


def 抓上櫃行情(day, 要=是個股):
    """抓某一天所有上櫃個股的收盤行情，格式跟 抓上市行情 一樣"""
    表 = 櫃買表(行情要資料(f"https://www.tpex.org.tw/www/zh-tw/afterTrading/dailyQuotes?date={櫃買日期(day)}&type=EW&response=json",
                       f"上櫃{day:%Y%m%d}.json", lambda 資料: 櫃買表(資料) is not None, day))
    if not 表:
        return None
    欄 = {名稱: i for i, 名稱 in enumerate(表["fields"])}

    行情 = {}
    for 列 in 表["data"]:
        代號 = 列[欄["代號"]].strip()
        收盤 = 轉數字(列[欄["收盤"]])
        if not 要(代號) or 收盤 is None:
            continue
        # 櫃買的漲跌欄本身就帶正負號，例如 "-0.10 "
        # 除權息那天會寫「除息」這種文字，轉不成數字 → None，等一下由 抓行情 用前一天的收盤價補算
        漲跌 = 轉數字(列[欄["漲跌"]])
        行情[代號] = 整理一檔(代號, 列[欄["名稱"]], 收盤, 漲跌, 列[欄["成交股數"]], 列[欄["成交金額(元)"]], "上櫃",
                         [轉數字(列[欄[名]]) for 名 in ("開盤", "最高", "最低")])
    return 行情


def 算漲幅(收盤, 漲跌):
    昨收 = 收盤 - 漲跌
    return round(漲跌 / 昨收 * 100, 2) if 昨收 > 0 else 0


def 整理一檔(代號, 名稱, 收盤, 漲跌, 股數文字, 金額文字, 市場, 開高低):
    """上市、上櫃共用：把一檔股票整理成固定的樣子
    漲跌是 None 代表交易所沒給（不比價、除權息），漲跌、漲幅先放 None，由 補漲跌 補上
    開高低＝[開盤, 最高, 最低]（回測資料.py 用）；讀不到的放收盤價"""
    開盤, 最高, 最低 = (價 or 收盤 for 價 in 開高低)
    return {
        "代號": 代號,
        "名稱": 名稱.strip(),
        "收盤": 收盤,
        "漲跌": None if 漲跌 is None else round(漲跌, 2),
        "漲幅": None if 漲跌 is None else 算漲幅(收盤, 漲跌),
        "張數": int(轉數字(股數文字) or 0) // 1000,
        "成交金額": int(轉數字(金額文字) or 0),
        "市場": 市場,
        "開盤": 開盤,
        "最高": 最高,
        "最低": 最低,
    }


def 前一天收盤們(day, 種類="行情"):
    """從 history/行情（走勢圖.py 存的；ETF 是 history/ETF行情）找 day 之前最近一天的收盤價：{代號: 收盤}；找不到就回傳 {}"""
    之前 = [d for d in 紀錄日期們(種類) if d < day]
    if not 之前:
        return {}
    return {代號: 值[0] for 代號, 值 in 讀紀錄(種類, 之前[-1]).items()}   # 值＝[收盤, 張數, (開, 高, 低)]


def 補漲跌(行情, day, 種類="行情"):
    """交易所沒給漲跌的股票（不比價、除權息），改用「今天收盤 − 前一天收盤」
    注意：除權息那天的跌幅會包含配掉的股利，跟看盤軟體（用參考價算）可能不一樣
    前一天沒有紀錄就只好當作 0（跟以前一樣）"""
    缺的 = [s for s in 行情.values() if s["漲跌"] is None]
    if not 缺的:
        return 行情
    前收們 = 前一天收盤們(day, 種類)
    for 股票 in 缺的:
        前收 = 前收們.get(股票["代號"])
        漲跌 = round(股票["收盤"] - 前收, 2) if 前收 else 0
        股票["漲跌"] = 漲跌
        股票["漲幅"] = 算漲幅(股票["收盤"], 漲跌)
    print(f"{day}：{len(缺的)} 檔交易所沒給漲跌（不比價、除權息），用前一天收盤補算")
    return 行情


def 抓行情(day, 要=是個股):
    """上市＋上櫃的收盤行情；要=是ETF 時改抓 ETF，補漲跌改用 history/ETF行情"""
    上市 = 抓上市行情(day, 要)
    行情 = 合併(上市, 抓上櫃行情(day, 要) if 上市 else None, "行情")
    return 補漲跌(行情, day, "ETF行情" if 要 is 是ETF else "行情") if 行情 else 行情


# ===== 三大法人 =====
def 抓上市法人(day, 要=是個股):
    """抓某一天上市個股的三大法人買賣超（單位：張）；那天沒資料就回傳 None
    回傳 {代號: [外資, 投信, 自營商, 合計]}"""
    資料 = 行情要資料(f"https://www.twse.com.tw/rwd/zh/fund/T86?date={day:%Y%m%d}&selectType=ALLBUT0999&response=json",
                  f"上市法人{day:%Y%m%d}.json", lambda 資料: 資料.get("stat") == "OK", day)
    if 資料.get("stat") != "OK":
        return None
    欄 = {名稱: i for i, 名稱 in enumerate(資料["fields"])}
    # 2017/12 以前外資沒有分「外資自營商」，欄位叫「外資買賣超股數」（回測資料.py 抓舊資料會用到）
    外資欄 = "外陸資買賣超股數(不含外資自營商)" if "外陸資買賣超股數(不含外資自營商)" in 欄 else "外資買賣超股數"
    欄位們 = [外資欄, "投信買賣超股數", "自營商買賣超股數", "三大法人買賣超股數"]

    法人 = {}
    for 列 in 資料["data"]:
        代號 = 列[欄["證券代號"]].strip()
        if 要(代號):
            法人[代號] = [int(轉數字(列[欄[名]]) or 0) // 1000 for 名 in 欄位們]
    return 法人


def 抓上櫃法人(day, 要=是個股):
    """櫃買中心的三大法人，格式跟 抓上市法人 一樣
    這張表的欄位名稱全部重複（一直是「買進股數、賣出股數、買賣超股數」），只能靠位置：
      外資(不含外資自營商) 2-4、外資自營商 5-7、外資合計 8-10、投信 11-13、
      自營商自行買賣 14-16、自營商避險 17-19、自營商合計 20-22、三大法人合計 23"""
    表 = 櫃買表(行情要資料(f"https://www.tpex.org.tw/www/zh-tw/insti/dailyTrade?type=Daily&sect=EW&date={櫃買日期(day)}&response=json",
                       f"上櫃法人{day:%Y%m%d}.json", lambda 資料: 櫃買表(資料) is not None, day))
    if not 表:
        return None
    # 先確認欄位數量和最後一欄沒變，櫃買哪天改了格式才不會默默算錯
    if len(表["fields"]) != 24 or "合計" not in 表["fields"][23]:
        raise RuntimeError("櫃買中心三大法人的欄位格式變了，要更新 抓上櫃法人")

    法人 = {}
    for 列 in 表["data"]:
        代號 = 列[0].strip()
        if 要(代號):
            法人[代號] = [int(轉數字(列[i]) or 0) // 1000 for i in (4, 13, 22, 23)]
    return 法人


def 抓法人(day, 要=是個股):
    """上市＋上櫃的三大法人"""
    上市 = 抓上市法人(day, 要)
    return 合併(上市, 抓上櫃法人(day, 要) if 上市 else None, "法人")


# ===== 融資融券 =====
def 抓上市融資(day):
    """抓某一天上市個股的融資融券（單位：張）；那天沒資料（假日、晚上還沒公布）就回傳 None
    回傳 {代號: [融資今日餘額, 融資前日餘額, 融資限額, 融券今日餘額, 融券前日餘額]}"""
    資料 = 要資料(f"https://www.twse.com.tw/rwd/zh/marginTrading/MI_MARGN?date={day:%Y%m%d}&selectType=STOCK&response=json")
    if 資料.get("stat") != "OK":
        return None
    表 = next((t for t in 資料.get("tables", []) if "融資融券彙總" in (t.get("title") or "")), None)
    if not 表 or not 表.get("data"):
        return None

    # 這張表的欄位名稱有重複（融資、融券都有「買進」「今日餘額」…），不能只用名稱找。
    # 表上面有一排「分組」：股票佔 2 欄、融資佔 6 欄、融券佔 6 欄，用它算出融資、融券從第幾欄開始
    起點, 位置 = {}, 0
    for 組 in 表["groups"]:
        起點[組["title"]] = 位置
        位置 += 組["span"]
    欄名 = 表["fields"]

    def 找欄(組名, 欄位名稱):
        return 欄名.index(欄位名稱, 起點[組名])   # 從那一組的第一欄開始往後找

    資今, 資前, 資限 = 找欄("融資", "今日餘額"), 找欄("融資", "前日餘額"), 找欄("融資", "次一營業日限額")
    券今, 券前 = 找欄("融券", "今日餘額"), 找欄("融券", "前日餘額")

    融資 = {}
    for 列 in 表["data"]:
        代號 = 列[0].strip()
        if 是個股(代號):
            融資[代號] = [int(轉數字(列[i]) or 0) for i in (資今, 資前, 資限, 券今, 券前)]
    return 融資


def 抓上櫃融資(day):
    """櫃買中心的融資融券，格式跟 抓上市融資 一樣（這張表的欄位名稱沒有重複，可以直接用名稱找）"""
    表 = 櫃買表(要資料(f"https://www.tpex.org.tw/www/zh-tw/margin/balance?date={櫃買日期(day)}&response=json"))
    if not 表:
        return None
    欄 = {名稱: i for i, 名稱 in enumerate(表["fields"])}
    要的欄 = [欄["資餘額"], 欄["前資餘額(張)"], 欄["資限額"], 欄["券餘額"], 欄["前券餘額(張)"]]

    融資 = {}
    for 列 in 表["data"]:
        代號 = 列[0].strip()
        if 是個股(代號):
            融資[代號] = [int(轉數字(列[i]) or 0) for i in 要的欄]
    return 融資


def 抓融資(day):
    """上市＋上櫃的融資融券"""
    上市 = 抓上市融資(day)
    return 合併(上市, 抓上櫃融資(day) if 上市 else None, "融資融券")


# 全市場的融資「金額」（交易所自己算好的，單位：千元）；個股的融資只有張數，金額要看這兩張彙總表
def 抓上市融資金額(day):
    """證交所「信用交易統計」表裡的「融資金額(仟元)」那一列 → [前日餘額, 今日餘額]；沒資料就回傳 None"""
    資料 = 要資料(f"https://www.twse.com.tw/rwd/zh/marginTrading/MI_MARGN?date={day:%Y%m%d}&selectType=MS&response=json")
    if 資料.get("stat") != "OK":
        return None
    for 表 in 資料.get("tables", []):
        欄名 = 表.get("fields") or []
        for 列 in 表.get("data") or []:
            if 列 and 列[0].startswith("融資金額") and "今日餘額" in 欄名:
                return [int(轉數字(列[欄名.index("前日餘額")]) or 0), int(轉數字(列[欄名.index("今日餘額")]) or 0)]
    return None


def 抓上櫃融資金額(day):
    """櫃買中心融資融券表最下面的合計（summary）裡「融資金(仟元)」那一列 → [前日餘額, 今日餘額]"""
    表 = 櫃買表(要資料(f"https://www.tpex.org.tw/www/zh-tw/margin/balance?date={櫃買日期(day)}&response=json"))
    if not 表:
        return None
    欄 = {名稱: i for i, 名稱 in enumerate(表["fields"])}
    for 列 in 表.get("summary") or []:
        if len(列) > 1 and 列[1].startswith("融資金"):
            return [int(轉數字(列[欄["前資餘額(張)"]]) or 0), int(轉數字(列[欄["資餘額"]]) or 0)]
    return None


def 抓融資金額(day):
    """上市＋上櫃的融資金額 → {"上市": [前日, 今日], "上櫃": [前日, 今日]}（千元）
    跟 合併 一樣：上市有、上櫃還沒有就報錯，避免存到不完整的資料"""
    上市 = 抓上市融資金額(day)
    if not 上市:
        return None
    上櫃 = 抓上櫃融資金額(day)
    if not 上櫃:
        raise RuntimeError("證交所有融資金額，但櫃買中心還沒有，晚一點再試")
    return {"上市": 上市, "上櫃": 上櫃}


# ===== 本益比、殖利率、股價淨值比 =====
def 估值數字(文字):
    """本益比等欄位：虧損的公司本益比是 "-" 或 "0.00"，都當作「沒有」（None）"""
    值 = 轉數字(str(文字))
    return 值 if 值 else None


def 抓上市估值(day):
    """證交所「個股日本益比、殖利率及股價淨值比」；那天沒資料就回傳 None
    回傳 {代號: [本益比, 殖利率(%), 股價淨值比]}，本益比、淨值比沒有就是 None"""
    資料 = 要資料(f"https://www.twse.com.tw/rwd/zh/afterTrading/BWIBBU_d?date={day:%Y%m%d}&selectType=ALL&response=json")
    if 資料.get("stat") != "OK" or not 資料.get("data"):
        return None
    欄 = {名稱: i for i, 名稱 in enumerate(資料["fields"])}
    估值 = {}
    for 列 in 資料["data"]:
        代號 = 列[欄["證券代號"]].strip()
        if 是個股(代號):
            估值[代號] = [估值數字(列[欄["本益比"]]), 轉數字(str(列[欄["殖利率(%)"]])) or 0,
                       估值數字(列[欄["股價淨值比"]])]
    return 估值


def 抓上櫃估值(day):
    """櫃買中心的本益比、殖利率、淨值比，格式跟 抓上市估值 一樣"""
    表 = 櫃買表(要資料(f"https://www.tpex.org.tw/www/zh-tw/afterTrading/peQryDate?date={櫃買日期(day)}&response=json"))
    if not 表:
        return None
    欄 = {名稱: i for i, 名稱 in enumerate(表["fields"])}
    估值 = {}
    for 列 in 表["data"]:
        代號 = 列[欄["股票代號"]].strip()
        if 是個股(代號):
            估值[代號] = [估值數字(列[欄["本益比"]]), 轉數字(str(列[欄["殖利率(%)"]])) or 0,
                       估值數字(列[欄["股價淨值比"]])]
    return 估值


def 抓估值(day):
    """上市＋上櫃的本益比、殖利率、股價淨值比"""
    上市 = 抓上市估值(day)
    return 合併(上市, 抓上櫃估值(day) if 上市 else None, "本益比")


# ===== 月營收 =====
# 公開資訊觀測站的「營業收入統計表」：每個月一頁，公司 10 號前陸續公布，這一頁也會每天更新
# 網址用民國年：t21sc03_115_11_0.html = 民國 115 年 11 月；sii = 上市、otc = 上櫃
# 單位：千元
def 抓一頁月營收(市場, 年, 月):
    """回傳 {代號: [當月營收, 上月營收, 去年當月營收, 累計營收, 去年累計營收]}；那個月還沒有資料就回傳 {}"""
    網址 = f"https://mopsov.twse.com.tw/nas/t21/{市場}/t21sc03_{年 - 1911}_{月}_0.html"
    請求 = urllib.request.Request(網址, headers={"User-Agent": "Mozilla/5.0"})
    網頁 = urllib.request.urlopen(請求, timeout=60).read().decode("cp950", errors="replace")   # 這個網站用 Big5 編碼

    營收 = {}
    # 每一列長得像 <tr align=right><td align=center>1101</td><td align=left>台泥</td><td nowrap> 14,321,556</td>…
    # 用「代號那一格」切開，每一段裡依序就是 名稱、當月、上月、去年當月、月增%、年增%、累計、去年累計、累計增%
    for 段 in 網頁.split("<td align=center>")[1:]:
        代號 = 段[:段.find("<")].strip()
        if not 是個股(代號):
            continue
        格們 = [re.sub(r"<[^>]*>", "", 格).strip() for 格 in re.findall(r"<td[^>]*>(.*?)</td>", 段, flags=re.I | re.S)]
        數字們 = [轉數字(x) for x in 格們[1:9]]
        if len(數字們) < 8 or 數字們[0] is None:
            continue
        當月, 上月, 去年當月, _, _, 累計, 去年累計, _ = 數字們   # 三個 _ 是增減 %，月營收.py 會自己算
        營收[代號] = [int(x or 0) for x in (當月, 上月, 去年當月, 累計, 去年累計)]
    return 營收


def 抓月營收(年, 月):
    """上市＋上櫃某個月的月營收；月初公司還沒公布時兩邊都可能是空的，所以這裡不用 合併 的「上櫃沒有就報錯」"""
    上市 = 抓一頁月營收("sii", 年, 月)
    time.sleep(2)
    上櫃 = 抓一頁月營收("otc", 年, 月)
    return {**上市, **上櫃}


# ===== 除權除息預告表 =====
# 證交所、櫃買中心公布「接下來要除權息」的股票；表裡也會留著最近幾天已經除過的
# 回傳 [{"代號", "日期"（2026-12-08）, "類型"（息／權／權息）, "現金"（每股現金股利，還沒公告是 None）, "股票"（每股配幾股）,
#        "現增"（現金增資每股認購幾股）, "認購價"}]
#   「除權」不一定是配股票：公司辦現金增資（要股東拿錢認購新股）也會除權，這時 股票 是 0、現增 有數字
def 預告一筆(代號, 日期, 類型, 現金文字, 配股文字, 現增文字, 認購價文字):
    類型 = 類型.replace("除", "").strip()   # 櫃買寫「除息」、證交所寫「息」，統一成 息／權／權息
    現金 = 轉數字(re.sub(r"<[^>]*>", "", str(現金文字)))   # 還沒公告時會是「待公告…」的文字 → None
    return {"代號": 代號, "日期": f"{日期:%Y-%m-%d}", "類型": 類型,
            "現金": round(現金, 4) if 現金 else None, "股票": round(轉數字(str(配股文字)) or 0, 6),
            "現增": round(轉數字(str(現增文字)) or 0, 6), "認購價": 轉數字(str(認購價文字)) or 0}


def 抓上市除權息(要=是個股):
    資料 = 要資料("https://www.twse.com.tw/rwd/zh/exRight/TWT48U?response=json")
    if 資料.get("stat") != "OK":
        return []
    欄 = {名稱: i for i, 名稱 in enumerate(資料["fields"])}
    結果 = []
    for 列 in 資料.get("data", []):
        代號 = 列[欄["股票代號"]].strip()
        if not 要(代號):
            continue
        年, 月, 日 = (int(x) for x in re.findall(r"\d+", 列[欄["除權除息日期"]]))   # "115年12月08日"
        結果.append(預告一筆(代號, datetime(年 + 1911, 月, 日), 列[欄["除權息"]], 列[欄["現金股利"]], 列[欄["無償配股率"]],
                             列[欄["現金增資配股率"]], 列[欄["現金增資認購價"]]))
    return 結果


def 抓上櫃除權息(要=是個股):
    結果 = []
    for c in 要資料("https://www.tpex.org.tw/openapi/v1/tpex_exright_prepost"):
        代號 = c["SecuritiesCompanyCode"].strip()
        if not 要(代號):
            continue
        文字 = c["ExRrightsExDividendDate"].strip()   # "1151126" = 民國 115 年 11 月 26 日
        日期 = datetime(int(文字[:-4]) + 1911, int(文字[-4:-2]), int(文字[-2:]))
        結果.append(預告一筆(代號, 日期, c["ExRrightsExDividend"], c["CashDividend"], c["StockDividendRatio"],
                             c["SubscriptionRatioToNewSharesIssued"], c["SubscriptionPricePerShare"]))
    return 結果


def 抓除權息(要=是個股):
    """上市＋上櫃的除權除息預告；這份表常常有一邊剛好沒有股票要除權息，所以不用 合併 的「上櫃沒有就報錯」"""
    return 抓上市除權息(要) + 抓上櫃除權息(要)


# ===== 地雷名單：全額交割股、處置股、注意股 =====
# 這幾份名單常常有一邊剛好是空的（例如上櫃今天沒有處置股），所以跟除權息一樣，不用 合併 的「上櫃沒有就報錯」
# 網址打不通會直接報錯（地雷名單.py 在排程裡設 continue-on-error，舊的名單會留著，健康檢查會亮燈）

def 西元日期(文字):
    """把民國日期換成 "2026-12-04"：支援 "115/12/04" 和 "1151204" 兩種寫法"""
    數字們 = re.findall(r"\d+", 文字)
    if len(數字們) == 3:
        年, 月, 日 = (int(x) for x in 數字們)
    else:
        文字 = 數字們[0]
        年, 月, 日 = int(文字[:-4]), int(文字[-4:-2]), int(文字[-2:])
    return f"{年 + 1911:04d}-{月:02d}-{日:02d}"


def 抓全額交割():
    """全額交割股（交易所的正式名稱是「變更交易方法」）：公司財務出狀況，買之前要先把錢交給券商
    回傳 {代號: {"分盤": 是否也是分盤交易}}；分盤交易＝不是隨時撮合，而是每隔一段時間才撮合一次"""
    結果 = {}
    # 上市：證交所 OpenAPI「集中市場證券變更交易」，PeriodicCallAuctionTrading 是 "**" 代表分盤交易
    for c in 要資料("https://openapi.twse.com.tw/v1/exchangeReport/TWT85U"):
        代號 = c["Code"].strip()
        if 是個股(代號):
            結果[代號] = {"分盤": "*" in c.get("PeriodicCallAuctionTrading", "")}
    # 上櫃：櫃買 OpenAPI「變更交易、分盤交易、管理股票與停止交易」，AlteredTrading 是 "Ｙ"（全形）才是變更交易
    #   這份表也有只是「停止交易」的公司（不算全額交割），所以要看欄位
    for c in 要資料("https://www.tpex.org.tw/openapi/v1/tpex_cmode"):
        代號 = c["SecuritiesCompanyCode"].strip()
        if 是個股(代號) and c.get("AlteredTrading", "").strip():
            結果[代號] = {"分盤": bool(c.get("PeriodicTrading", "").strip())}
    return 結果


# 處置內容裡「約每二分鐘撮合一次」「約每2分鐘撮合一次」：抓出幾分鐘（國字、半形、全形數字都可能）
國字數字 = {"一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10, "二十": 20, "二十五": 25}

def 撮合分鐘(內容):
    找到 = re.search(r"每\s*([0-9０-９一二三四五六七八九十]+)\s*分鐘", 內容 or "")
    if not 找到:
        return None
    文字 = 找到.group(1).translate(str.maketrans("０１２３４５６７８９", "0123456789"))
    return int(文字) if 文字.isdigit() else 國字數字.get(文字)


def 抓處置股():
    """處置股：漲跌或成交量太異常，被交易所「管制」：改成每隔幾分鐘才撮合一次，買賣可能要先付錢或先交股票
    回傳 {代號: {"起", "迄", "原因", "次", "分鐘"}}：起迄是 "2026-12-04"；次＝第幾次處置（上櫃沒寫就是 ""）
    名單上會有「已經公布、明天才開始」的處置；同一檔有兩筆時留比較晚結束的那一筆"""
    結果 = {}
    def 加(代號, 一筆):
        if 是個股(代號) and (代號 not in 結果 or 一筆["迄"] > 結果[代號]["迄"]):
            結果[代號] = 一筆
    # 上市：DispositionPeriod "115/12/04～115/12/10"、DispositionMeasures "第一次處置"
    for c in 要資料("https://openapi.twse.com.tw/v1/announcement/punish"):
        起, 迄 = re.split(r"[～~]", c["DispositionPeriod"])
        加(c["Code"].strip(), {"起": 西元日期(起), "迄": 西元日期(迄), "原因": c["ReasonsOfDisposition"].strip(),
                               "次": c.get("DispositionMeasures", "").strip(), "分鐘": 撮合分鐘(c.get("Detail"))})
    # 上櫃：DispositionPeriod "1151204~1151210"；也有轉換公司債（5 碼代號），是個股 會擋掉
    for c in 要資料("https://www.tpex.org.tw/openapi/v1/tpex_disposal_information"):
        起, 迄 = re.split(r"[～~]", c["DispositionPeriod"])
        加(c["SecuritiesCompanyCode"].strip(), {"起": 西元日期(起), "迄": 西元日期(迄), "原因": c["DispositionReasons"].strip(),
                                                 "次": "", "分鐘": 撮合分鐘(c.get("DisposalCondition"))})
    return 結果


def 注意原因(文字):
    """注意股的原因很長（好幾款條件串在一起），只留第一個條件的白話部分，例如「最近六個營業日累積收盤價漲幅達41.35%」"""
    文字 = re.sub(r"<[^>]*>", "", 文字)                 # 有些夾了 <font color=...> 這種 HTML 標籤
    文字 = re.split(r"[（(﹝]第|[。，、；]|且", 文字.strip())[0]   # 只留第一個條件
    文字 = 文字.replace("(含當日)", "").replace("(自當日之前一個營業日起)", "").strip()
    return 文字[:50] + "…" if len(文字) > 50 else 文字


def 抓注意股():
    """注意股：漲跌、成交量、週轉率或本益比異常，被交易所點名提醒（連續被點名幾次就會變成處置股）
    回傳 (日期, {代號: 原因})；日期是 "2026-12-04"
    櫃買的 OpenAPI 只給最新一天，所以先問櫃買、拿它的日期，再用同一天去問證交所，兩邊才會是同一天的資料"""
    櫃買 = 要資料("https://www.tpex.org.tw/openapi/v1/tpex_trading_warning_information")
    日期們 = sorted({c["Date"].strip() for c in 櫃買 if c.get("Date", "").strip()})
    if not 日期們:
        return None, {}
    日期 = 西元日期(日期們[-1])
    結果 = {}
    for c in 櫃買:
        代號 = c["SecuritiesCompanyCode"].strip()
        if 是個股(代號) and 西元日期(c["Date"]) == 日期:
            結果[代號] = 注意原因(c["TradingInformation"])
    # 上市：OpenAPI 只有「當日」（收盤前是空的），所以用網頁版、指定日期
    資料 = 要資料(f"https://www.twse.com.tw/rwd/zh/announcement/notice?response=json&querytype=1"
                  f"&startDate={日期.replace('-', '')}&endDate={日期.replace('-', '')}")
    if 資料.get("stat") == "OK":
        欄 = {名稱: i for i, 名稱 in enumerate(資料["fields"])}
        for 列 in 資料.get("data", []):
            代號 = str(列[欄["證券代號"]]).strip()
            if 是個股(代號):
                結果[代號] = 注意原因(列[欄["注意交易資訊"]])
    return 日期, 結果


# ===== 季報財務指標（排雷第三階段） =====
# 證交所、櫃買 OpenAPI 的季報只有「最新一季」，而且數字是「今年累計」：季別 3＝第 1～3 季加總
# 只抓「一般業」：銀行、保險、證券這些金融業的報表格式不一樣，負債比本來就很高（拿存款去放款），不適合用同一套標準

def 財報代號(列):
    return (列.get("公司代號") or 列.get("SecuritiesCompanyCode") or "").strip()


def 財報季(列):
    """這一列是哪一季：回傳 (西元年, 季)，例如 (2026, 3)；每張表的欄位名稱不一樣（年度／Year、季別／Season）"""
    return int(列.get("年度") or 列.get("Year")) + 1911, int(列.get("季別") or 列.get("Season"))


def 欄值(列, 開頭):
    """欄位名稱證交所和櫃買寫法不一樣（「毛利率(%)(營業毛利)/(營業收入)」和「毛利率」），用開頭的字找"""
    for 名稱, 值 in 列.items():
        if 名稱.startswith(開頭):
            return 轉數字(str(值)) if str(值).strip() else None
    return None


def 抓一份財報(上市網址, 上櫃網址, 名稱):
    """上市＋上櫃各抓一份，回傳 {代號: 那一列}"""
    上市 = {財報代號(列): 列 for 列 in 要資料(上市網址) if 是個股(財報代號(列))}
    上櫃 = {財報代號(列): 列 for 列 in 要資料(上櫃網址) if 是個股(財報代號(列))}
    return 合併(上市, 上櫃, 名稱)


def 抓財報():
    """最新一季的財務指標；回傳 {代號: {"年", "季", "毛利率", "營益率", "純益率", "EPS", "負債比", "流動比", "淨值", "ROE"}}
    比率都是 %；EPS、ROE 是今年累計；ROE 換算成一整年（例如前三季 ×4/3），才能跟別的季比"""
    負債表 = 抓一份財報("https://openapi.twse.com.tw/v1/opendata/t187ap07_L_ci",
                     "https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap07_O_ci", "資產負債表")
    損益表 = 抓一份財報("https://openapi.twse.com.tw/v1/opendata/t187ap06_L_ci",
                     "https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap06_O_ci", "綜合損益表")
    營益 = 抓一份財報("https://openapi.twse.com.tw/v1/opendata/t187ap17_L",
                   "https://www.tpex.org.tw/openapi/v1/mopsfin_187ap17_O", "營益分析")
    除 = lambda a, b: round(a / b * 100, 2) if a is not None and b else None
    結果 = {}
    for 代號, 負 in 負債表.items():
        年, 季 = 財報季(負)
        損 = 損益表.get(代號) if 損益表.get(代號) and 財報季(損益表[代號]) == (年, 季) else {}
        益 = 營益.get(代號) if 營益.get(代號) and 財報季(營益[代號]) == (年, 季) else {}
        母公司淨利 = 欄值(損, "淨利（淨損）歸屬於母公司業主")
        母公司權益 = 欄值(負, "歸屬於母公司業主之權益合計")
        結果[代號] = {
            "年": 年, "季": 季,
            "毛利率": 欄值(益, "毛利率"), "營益率": 欄值(益, "營業利益率"), "純益率": 欄值(益, "稅後純益率"),
            "EPS": 欄值(損, "基本每股盈餘"),
            "負債比": 除(欄值(負, "負債總計"), 欄值(負, "資產總計")),
            "流動比": 除(欄值(負, "流動資產"), 欄值(負, "流動負債")),
            "淨值": 欄值(負, "每股參考淨值"),
            # 權益是負的時候 ROE 沒有意義，留空
            "ROE": round(除(母公司淨利, 母公司權益) * 4 / 季, 2) if 母公司淨利 is not None and 母公司權益 and 母公司權益 > 0 else None,
        }
    return 結果


def 抓董監質押():
    """董監事把股票拿去質押（借錢）的比例：董事、監察人（含法人代表）的設質股數 ÷ 目前持股
    質押比高，代表董監借了很多錢；股價大跌時可能被追繳、被迫賣股，是常見的地雷指標
    回傳 (資料年月 "2026-10", {代號: 質押比 %})；董監沒有持股的公司不列"""
    def 加總(網址, 總):
        年月 = None
        for 列 in 要資料(網址):
            代號 = 列["公司代號"].strip()
            if not 是個股(代號) or not ("董事" in 列["職稱"] or "監察人" in 列["職稱"]):
                continue
            持股 = 轉數字(str(列["目前持股"])) or 0
            設質 = 轉數字(str(列["設質股數"])) or 0
            加 = 總.setdefault(代號, [0, 0])
            加[0] += 持股
            加[1] += 設質
            年月 = 年月 or 列["資料年月"].strip()   # "11510" = 民國 115 年 10 月
        return 年月
    總 = {}
    年月 = 加總("https://openapi.twse.com.tw/v1/opendata/t187ap11_L", 總)
    加總("https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap11_O", 總)
    月份 = f"{int(年月[:-2]) + 1911}-{年月[-2:]}" if 年月 else None
    return 月份, {代號: round(設質 / 持股 * 100, 2) for 代號, (持股, 設質) in 總.items() if 持股 > 0}


# ===== 重大訊息 =====
# 公開資訊觀測站（MOPS）的「即時重大訊息」：公司依規定公布的正式消息（營收、董事會決議、取得資產、澄清報導…）
#   上市、上櫃都在同一份，所以不用 合併；一次問「一天」，週末也可能有訊息
#   注意：某一天的資料包含「前一天 17:30 以後」的訊息，所以相鄰兩天會有重複，用的人要自己去掉重複

def 抓重大訊息(day):
    """某一天的重大訊息；回傳 [[日期 "2026-12-04", 時間 "17:43", 代號, 主旨], ...]，只留上市、上櫃的個股
    marketKind：sii＝上市、otc＝上櫃；rotc（興櫃）、pub（公開發行）不在網站範圍內"""
    請求 = urllib.request.Request(
        "https://mops.twse.com.tw/mops/api/t05st02",
        data=json.dumps({"year": str(day.year - 1911), "month": f"{day.month:02d}", "day": f"{day.day:02d}"}).encode(),
        headers={"User-Agent": "Mozilla/5.0", "Content-Type": "application/json"})
    資料 = json.loads(urllib.request.urlopen(請求, timeout=60).read())
    if 資料.get("code") != 200:
        raise RuntimeError(f"公開資訊觀測站回傳錯誤：{資料.get('message')}")
    結果 = []
    for 日期, 時間, 代號, 名稱, 主旨, 詳細 in (資料.get("result") or {}).get("data") or []:
        代號 = 代號.strip()
        if 是個股(代號) and 詳細["parameters"]["marketKind"] in ("sii", "otc"):
            # 主旨裡常夾著換行，換成一個空白
            結果.append([西元日期(日期), 時間.strip()[:5], 代號, " ".join(主旨.split())])
    return 結果


# ===== 公司基本資料 =====
def 抓公司資料():
    """上市＋上櫃公司的名稱、產業代碼、發行股數
    回傳 {代號: {"名稱", "產業", "股數", "市場"}}；產業是代碼，例如 "24" = 半導體"""
    公司們 = {}
    for c in 要資料("https://openapi.twse.com.tw/v1/opendata/t187ap03_L"):
        代號 = c["公司代號"].strip()
        if 是個股(代號) and c["產業別"] != "91":   # 91 是存託憑證（DR），不算一般個股
            公司們[代號] = {"名稱": c["公司簡稱"].strip(), "產業": c["產業別"],
                         "股數": 轉數字(c["已發行普通股數或TDR原股發行股數"]) or 0, "市場": "上市"}
    for c in 要資料("https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap03_O"):
        代號 = c["SecuritiesCompanyCode"].strip()
        if 是個股(代號) and c["SecuritiesIndustryCode"] != "91":
            公司們[代號] = {"名稱": c["CompanyAbbreviation"].strip(), "產業": c["SecuritiesIndustryCode"],
                         "股數": 轉數字(c["IssueShares"]) or 0, "市場": "上櫃"}
    return 公司們


def 抓產業鏈():
    """櫃買中心「產業價值鏈資訊平台」：每條產業鏈的細分類和裡面的公司（上市＋上櫃都有）
    回傳 [{"代碼": "I000", "名稱": "通信網路", "段們": [["IA00", "光通訊設備(如…)", ["2345", ...]], ...]}]"""
    網站 = "https://ic.tpex.org.tw/"
    首頁 = 要原始(網站).decode("utf-8")
    代碼們 = list(dict.fromkeys(re.findall(r"introduce\.php\?ic=(\w+)", 首頁)))   # 照首頁順序、去掉重複
    產業們 = []
    for 代碼 in 代碼們:
        time.sleep(0.5)   # 一頁一頁慢慢問，不要給網站太大負擔
        頁 = 要原始(f"{網站}introduce.php?ic={代碼}").decode("utf-8")
        標題 = re.search(r"<title>.*?&gt;(.*?)</title>|<title>.*?>(.*?)</title>", 頁, re.S)
        名稱 = re.sub(r"(產業)*產業鏈簡介$", "", (標題[1] or 標題[2]).strip())
        段們 = {}   # 同一段在網頁裡會出現兩次（大螢幕、小螢幕各一份），用代碼去掉重複
        for 塊 in 頁.split('<div id="companyList_')[1:]:
            段碼 = 塊[:塊.index('"')]
            段名 = html.unescape(re.search(r'title="([^"]*)"', 塊)[1]).strip()
            公司們 = re.findall(r"stk_code=(\d{4})\b", 塊.split("company-number")[0])
            段們.setdefault(段碼, [段碼, 段名, set()])[2].update(c for c in 公司們 if 是個股(c))
        產業們.append({"代碼": 代碼, "名稱": 名稱,
                     "段們": [[碼, 名, sorted(公司)] for 碼, 名, 公司 in 段們.values() if 公司]})
    return 產業們


def 抓最近幾天(天數):
    """從今天往前找，收集最近幾個交易日的行情；最新的一天排最前面"""
    每日行情 = []
    day = datetime.now(台灣時區).date()
    休市們 = 休市日們()
    for _ in range(天數 * 3):
        if day.weekday() < 5 and f"{day:%Y-%m-%d}" not in 休市們:   # 週六日、休市日不用問，一定沒開盤
            有暫存 = 行情有暫存(day)
            行情 = 抓行情(day)
            if 行情:
                每日行情.append((day, 行情))
                if len(每日行情) == 天數:
                    break
            if not 有暫存:
                time.sleep(2)   # 有上網問才休息 2 秒，不要太頻繁打擾證交所
        day -= timedelta(days=1)
    return 每日行情


def 抓休市日(年):
    """證交所公布的某一年「市場休市日」；回傳 ["2026-12-25", ...]，還沒公布就回傳 []
    表裡也有「國曆新年開始交易日」「農曆春節前最後交易日」這種有開盤的日子，名稱有「交易日」的要排除
    上櫃跟上市同一天休市，所以只要問證交所"""
    資料 = 要資料(f"https://www.twse.com.tw/rwd/zh/holidaySchedule/holidaySchedule?date={年}0101&response=json")
    if 資料.get("stat") != "ok":
        return []
    return sorted(列[0] for 列 in 資料.get("data", []) if "交易日" not in 列[1] and 列[0].startswith(str(年)))


def 民國日期(文字):
    """把 "115/12/04" 這種民國年日期換成 date（民國年 + 1911 = 西元年）"""
    年, 月, 日 = (int(x) for x in 文字.strip().split("/"))
    return datetime(年 + 1911, 月, 日).date()


def 抓上市指數(day):
    """證交所「每日市場成交資訊」：day 那個月每天的 發行量加權股價指數 收盤；回傳 {date: 指數}"""
    資料 = 要資料(f"https://www.twse.com.tw/rwd/zh/afterTrading/FMTQIK?date={day:%Y%m%d}&response=json")
    if 資料.get("stat") != "OK":
        return {}
    位置 = 資料["fields"].index("發行量加權股價指數")
    return {民國日期(列[0]): 轉數字(列[位置]) for 列 in 資料.get("data", [])}


def 抓上櫃指數(day):
    """櫃買中心「櫃買指數」：day 那個月每天的櫃買指數收盤；回傳 {date: 指數}"""
    表 = 櫃買表(要資料(f"https://www.tpex.org.tw/www/zh-tw/afterTrading/tradingIndex?date={櫃買日期(day)}&response=json"))
    if not 表:
        return {}
    位置 = 表["fields"].index("櫃買指數")
    # 櫃買這張表的指數已經是數字，不是文字；保險起見文字也轉一下
    return {民國日期(列[0]): (列[位置] if isinstance(列[位置], (int, float)) else 轉數字(列[位置]))
            for 列 in 表["data"]}


def 抓大盤(日期們):
    """日期們跨到的每個月都問一次，回傳 {"加權": {date: 指數}, "櫃買": {date: 指數}}"""
    大盤 = {"加權": {}, "櫃買": {}}
    for 年月 in sorted({(d.year, d.month) for d in 日期們}):
        月初 = datetime(*年月, 1).date()
        大盤["加權"].update(抓上市指數(月初))
        time.sleep(2)
        大盤["櫃買"].update(抓上櫃指數(月初))
        time.sleep(2)
    return 大盤


def 抓大盤K(月初):
    """一個月每天的加權指數、櫃買指數 開高低收＋成交金額（億元），給 大盤.py 的 K 線、一年走勢用
    回傳 {"加權": {"2026-12-01": [開, 高, 低, 收, 成交金額億]}, "櫃買": {...}}；某個來源抓不到就是 {}
      加權：證交所 MI_5MINS_HIST（開高低收）＋ FMTQIK（成交金額，元）
      櫃買：櫃買中心 indexInfo/inx（開高低收，日期是西元 2026/12/01）＋ tradingIndex（金額，仟元）"""
    結果 = {"加權": {}, "櫃買": {}}
    日 = lambda d: f"{d:%Y-%m-%d}"

    資料 = 要資料(f"https://www.twse.com.tw/rwd/zh/TAIEX/MI_5MINS_HIST?date={月初:%Y%m%d}&response=json")
    time.sleep(2)
    金額們 = {}
    成交 = 要資料(f"https://www.twse.com.tw/rwd/zh/afterTrading/FMTQIK?date={月初:%Y%m%d}&response=json")
    time.sleep(2)
    if 成交.get("stat") == "OK":
        位置 = 成交["fields"].index("成交金額")
        金額們 = {民國日期(列[0]): 轉數字(列[位置]) for 列 in 成交.get("data", [])}
    if 資料.get("stat") == "OK":
        for 列 in 資料.get("data", []):
            d = 民國日期(列[0])
            開, 高, 低, 收 = (轉數字(x) for x in 列[1:5])
            金額 = 金額們.get(d)
            結果["加權"][日(d)] = [開, 高, 低, 收, round(金額 / 1e8, 1) if 金額 else None]

    表 = 櫃買表(要資料(f"https://www.tpex.org.tw/www/zh-tw/indexInfo/inx?date={櫃買日期(月初)}&response=json"))
    time.sleep(2)
    成交表 = 櫃買表(要資料(f"https://www.tpex.org.tw/www/zh-tw/afterTrading/tradingIndex?date={櫃買日期(月初)}&response=json"))
    time.sleep(2)
    金額們 = {}
    if 成交表:
        位置 = next(i for i, 名 in enumerate(成交表["fields"]) if 名.startswith("金額"))
        數 = lambda x: x if isinstance(x, (int, float)) else 轉數字(x)
        金額們 = {民國日期(列[0]): 數(列[位置]) for 列 in 成交表["data"]}
    if 表:
        for 列 in 表["data"]:
            d = datetime.strptime(列[0].strip(), "%Y/%m/%d").date()
            開, 高, 低, 收 = (x if isinstance(x, (int, float)) else 轉數字(x) for x in 列[1:5])
            金額 = 金額們.get(d)
            結果["櫃買"][日(d)] = [開, 高, 低, 收, round(金額 * 1000 / 1e8, 1) if 金額 else None]
    return 結果


def 本週範圍(日期們):
    """從一串由舊到新的交易日（date）找出「本週」：
    本週們 = 跟最新一天同一週（週一到週五）的交易日
    基準日 = 本週第一天的前一個交易日（上週最後一天），本週漲跌都跟它的收盤比；找不到就是 None
    例如最新一天是週四：本週們 = [週一, 週二, 週三, 週四]，基準日 = 上週五"""
    最新 = 日期們[-1]
    週一 = 最新 - timedelta(days=最新.weekday())
    本週們 = [d for d in 日期們 if d >= 週一]
    之前 = [d for d in 日期們 if d < 週一]
    return (之前[-1] if 之前 else None), 本週們


# ===== history 紀錄 =====
# 每天的資料存一份在 history/種類/20261204.json，下次要用就直接讀，不用再跟證交所要
#   種類（資料夾名稱）：
#     "行情"     {代號: [收盤, 張數, 開盤, 最高, 最低]}（走勢圖.py 存；2026-12 以前的舊檔補過開高低，讀的時候一律用 [0]、[1]… 拿，不要拆成兩個）
#     "法人"     {代號: [外資, 投信, 自營商, 合計]}（法人連續.py 存）
#     "融資融券" 抓融資() 的結果（融資融券.py 存）
#     "月營收"   抓月營收() 的結果（月營收.py 存；每個月一份，檔名用那個月的 1 號，例如 20261101.json）
#     "ETF行情"  {代號: [收盤, 張數, 開盤, 最高, 最低]}（ETF.py 存，格式跟 "行情" 一樣）
#     "ETF法人"  {代號: [外資, 投信, 自營商, 合計]}（ETF.py 存，格式跟 "法人" 一樣）
# 以前每支程式各寫一份「路徑怎麼組、檔案怎麼讀、怎麼往回補抓」，現在都用這裡的

def 紀錄路徑(種類, day):
    return os.path.join("history", 種類, f"{day:%Y%m%d}.json")


def 讀紀錄(種類, day):
    """讀某一天的紀錄；那天沒有紀錄（例如還沒累積到那麼久以前）就回傳 {}"""
    路徑 = 紀錄路徑(種類, day)
    if not os.path.exists(路徑):
        return {}
    with open(路徑, encoding="utf-8") as 檔案:
        return json.load(檔案)


def 存紀錄(種類, day, 資料):
    """把某一天的資料存成紀錄（資料夾不存在會自動建立）"""
    os.makedirs(os.path.join("history", 種類), exist_ok=True)
    with open(紀錄路徑(種類, day), "w", encoding="utf-8", newline="\n") as 檔案:
        json.dump(資料, 檔案, separators=(",", ":"))


def 紀錄日期們(種類):
    """有哪幾天的紀錄：由舊到新的 date；資料夾還沒建立就是 []"""
    資料夾 = os.path.join("history", 種類)
    if not os.path.isdir(資料夾):
        return []
    return sorted(datetime.strptime(f[:8], "%Y%m%d").date() for f in os.listdir(資料夾) if f.endswith(".json"))


def 休市日們():
    """data-holidays.js（休市日.py 每週更新）裡的休市日：{"2026-12-25", ...}；沒有這個檔就是空的（照舊每天都問）
    颱風假不在裡面，那幾天還是會問"""
    try:
        return set(讀網頁資料("data-holidays.js")["日期們"])
    except (OSError, ValueError, KeyError):
        return set()


def 補齊紀錄(種類, 天數, 抓, 保留天數, 名稱):
    """從今天往前找最近 N 個交易日：已經存過的直接用，沒有的才用 抓(day) 向證交所要，抓到就存起來
    第一次執行（history 是空的）會自動往回補抓；最後把超過「保留天數」的舊紀錄刪掉，避免檔案越來越多
    回傳找到的交易日：由新到舊的 date 清單"""
    os.makedirs(os.path.join("history", 種類), exist_ok=True)
    交易日 = []
    day = datetime.now(台灣時區).date()
    休市們 = 休市日們()
    for _ in range(天數 * 2 + 20):   # 最多往回找這麼多天，遇到長假也夠
        if len(交易日) == 天數:
            break
        # 週六日、證交所公布的休市日一定沒開盤，不用問
        #   （以前每次都會把一年內 20 個左右的平日假日再問一遍、每次休息 3 秒，ETF.py 光這樣就多花 1～2 分鐘）
        if day.weekday() < 5 and f"{day:%Y-%m-%d}" not in 休市們:
            if os.path.exists(紀錄路徑(種類, day)):
                交易日.append(day)
            else:
                資料 = 抓(day)
                if 資料:
                    存紀錄(種類, day, 資料)
                    交易日.append(day)
                    print(f"補抓 {day} 的{名稱}")
                time.sleep(3)   # 對證交所有禮貌一點
        day -= timedelta(days=1)

    for 舊日 in 紀錄日期們(種類)[:-保留天數]:
        os.remove(紀錄路徑(種類, 舊日))
    return 交易日


def 還原收盤們(收盤們, 門檻=0.105):
    """減資、分割會讓股價一天跳很多（超過 10% 漲跌停），這種跳空當作「沒漲沒跌」，把以前的價格等比例調整
    收盤們：由舊到新，可以有 None；回傳一樣長的清單，最新一天的價格不變（只調以前的）
    注意：除息（配現金）的小跌不調整"""
    結果 = list(收盤們)
    倍數 = 1.0
    後 = None   # 比較新的那一天的原始收盤
    for k in range(len(收盤們) - 1, -1, -1):
        c = 收盤們[k]
        if c is None:
            continue
        if 後 is not None and abs(後 / c - 1) > 門檻:
            倍數 *= 後 / c   # 這天到下一天跳空：這天以前的價格都乘上跳空的比例
        結果[k] = c * 倍數
        後 = c
    return 結果


def 存成網頁資料(檔名, 變數名稱, 資料, 精簡=False):
    """把資料存成網頁可以直接讀的 .js 檔；資料量大時用 精簡=True，不換行、檔案比較小"""
    # newline="\n"：不管在 Windows 還是 GitHub 的 Linux 主機上執行，換行符號都一樣
    with open(檔名, "w", encoding="utf-8", newline="\n") as 檔案:
        檔案.write(f"const {變數名稱} = ")
        if 精簡:
            json.dump(資料, 檔案, ensure_ascii=False, separators=(",", ":"))
        else:
            json.dump(資料, 檔案, ensure_ascii=False, indent=1)
        檔案.write(";\n")
    print(f"\n已更新 {檔名}")


def 讀網頁資料(檔名):
    """反過來：讀其他程式產生的 data-xxx.js（const 名字 = {...};），拿裡面的 JSON
    （策略.py、消息名單.py、消息存檔.py 用；以前三個檔案各寫一份）"""
    with open(檔名, encoding="utf-8") as 檔案:
        文字 = 檔案.read()
    return json.loads(文字[文字.index("=") + 1: 文字.rindex(";")])


# ===== 期交所：台指期三大法人、選擇權 Put/Call 比、匯率（期貨.py 用） =====
# 期交所的「下載 CSV」網址可以一次問一段日期（POST 表單），不用一天一天問
def 期交所(網址, 起, 迄, 其他=None):
    """回傳 CSV 的每一列（第一列是欄名）；日期是 date
    結束日期如果比「最後一個有資料的日子」晚（例如週末、還沒公布），期交所會回一頁錯誤網頁，
    所以遇到網頁就把結束日期往前一天再問，最多退 10 天"""
    import csv
    import io
    import urllib.parse
    for _ in range(10):
        表單 = {"queryStartDate": f"{起:%Y/%m/%d}", "queryEndDate": f"{迄:%Y/%m/%d}", **(其他 or {})}
        請求 = urllib.request.Request(網址, data=urllib.parse.urlencode(表單).encode(), headers={"User-Agent": "Mozilla/5.0"})
        原始 = urllib.request.urlopen(請求, timeout=60).read()
        try:
            文字 = 原始.decode("utf-8")
        except UnicodeDecodeError:
            文字 = 原始.decode("cp950", errors="replace")   # 期交所有些檔案是 Big5
        if not 文字.lstrip().startswith("<"):
            return [列 for 列 in csv.reader(io.StringIO(文字)) if 列]
        迄 -= timedelta(days=1)
        time.sleep(1)
    return []


def 期交所日期(文字):
    return f"{文字.strip().replace('/', '-')}"


def 抓台指期法人(起, 迄):
    """臺股期貨三大法人 → {日期: {"自營商": [多空未平倉淨口數, 多空交易淨口數], "投信": [...], "外資": [...]}}"""
    列們 = 期交所("https://www.taifex.com.tw/cht/3/futContractsDateDown", 起, 迄, {"commodityId": "TXF"})
    if len(列們) < 2:
        return {}
    欄 = {名稱.strip(): i for i, 名稱 in enumerate(列們[0])}
    結果 = {}
    for 列 in 列們[1:]:
        身份 = 列[欄["身份別"]].strip()
        身份 = "外資" if 身份.startswith("外資") else 身份
        結果.setdefault(期交所日期(列[0]), {})[身份] = [
            int(轉數字(列[欄["多空未平倉口數淨額"]]) or 0), int(轉數字(列[欄["多空交易口數淨額"]]) or 0)]
    return 結果


def 抓選擇權PC比(起, 迄):
    """臺指選擇權 Put/Call 比 → {日期: [成交量比 %, 未平倉量比 %]}"""
    列們 = 期交所("https://www.taifex.com.tw/cht/3/pcRatioDown", 起, 迄)
    if len(列們) < 2:
        return {}
    欄 = {名稱.strip(): i for i, 名稱 in enumerate(列們[0])}
    return {期交所日期(列[0]): [轉數字(列[欄["買賣權成交量比率%"]]), 轉數字(列[欄["買賣權未平倉量比率%"]])] for 列 in 列們[1:]}


def 抓匯率(起, 迄, 幣別="美元"):
    """期交所公布的每日參考匯率 → {日期: 匯率}；幣別：「美元」或「人民幣」（欄名是「美元／新台幣」「人民幣／新台幣」）"""
    列們 = 期交所("https://www.taifex.com.tw/cht/3/dailyFXRateDown", 起, 迄)
    if len(列們) < 2:
        return {}
    i = next(i for i, 名稱 in enumerate(列們[0]) if 名稱.startswith(f"{幣別}／新台幣"))
    return {期交所日期(列[0]): 轉數字(列[i]) for 列 in 列們[1:] if 轉數字(列[i])}


# ===== 借券賣出、外資持股比例、當沖（籌碼補充.py 用） =====
def 百分比數字(文字):
    """"87.79%" → 87.79"""
    return 轉數字(str(文字).replace("%", ""))


def 抓上市借券(day):
    """證交所「信用額度總量管制餘額表」的借券賣出 → {代號: [今日餘額股數, 前日餘額股數]}
    這張表前半段是融券、後半段是借券賣出，欄名重複（兩邊都有「前日餘額」），所以用「第二個」"""
    資料 = 要資料(f"https://www.twse.com.tw/rwd/zh/marginTrading/TWT93U?date={day:%Y%m%d}&response=json")
    if 資料.get("stat") != "OK" or not 資料.get("data"):
        return None
    欄名 = 資料["fields"]
    前 = 欄名.index("前日餘額", 欄名.index("前日餘額") + 1)
    今 = 欄名.index("當日餘額")
    return {列[0].strip(): [int(轉數字(列[今]) or 0), int(轉數字(列[前]) or 0)] for 列 in 資料["data"] if 是個股(列[0].strip())}


def 抓上櫃借券(day):
    表 = 櫃買表(要資料(f"https://www.tpex.org.tw/www/zh-tw/margin/sbl?date={櫃買日期(day)}&response=json"))
    if not 表:
        return None
    欄名 = 表["fields"]
    前 = 欄名.index("前日餘額", 欄名.index("前日餘額") + 1)
    今 = 欄名.index("當日餘額", 前)   # 櫃買的融券也叫「當日餘額」（證交所叫「今日餘額」），要從借券那半段開始找
    return {列[0].strip(): [int(轉數字(列[今]) or 0), int(轉數字(列[前]) or 0)] for 列 in 表["data"] if 是個股(列[0].strip())}


def 抓上市外資持股(day):
    """全體外資及陸資持股比率 → {代號: %}"""
    資料 = 要資料(f"https://www.twse.com.tw/rwd/zh/fund/MI_QFIIS?date={day:%Y%m%d}&selectType=ALLBUT0999&response=json")
    if 資料.get("stat") != "OK" or not 資料.get("data"):
        return None
    i = 資料["fields"].index("全體外資及陸資持股比率")
    return {列[0].strip(): 百分比數字(列[i]) for 列 in 資料["data"] if 是個股(列[0].strip())}


def 抓上櫃外資持股(day):
    表 = 櫃買表(要資料(f"https://www.tpex.org.tw/www/zh-tw/insti/qfii?date={櫃買日期(day)}&response=json"))
    if not 表:
        return None
    欄 = {名稱: i for i, 名稱 in enumerate(表["fields"])}
    i = next(i for 名稱, i in 欄.items() if 名稱.startswith("僑外資及陸資持股比率"))
    return {列[1].strip(): 百分比數字(列[i]) for 列 in 表["data"] if 是個股(列[1].strip())}


def 抓上市當沖(day):
    """→ ({代號: 當沖成交股數}, 當沖佔市場成交股數 %)"""
    資料 = 要資料(f"https://www.twse.com.tw/rwd/zh/dayTrading/TWTB4U?date={day:%Y%m%d}&selectType=All&response=json")
    if 資料.get("stat") != "OK" or len(資料.get("tables") or []) < 2 or not 資料["tables"][1].get("data"):
        return None
    統計, 個股 = 資料["tables"][0], 資料["tables"][1]
    i = 個股["fields"].index("當日沖銷交易成交股數")
    return ({列[0].strip(): int(轉數字(列[i]) or 0) for 列 in 個股["data"] if 是個股(列[0].strip())},
            百分比數字(統計["data"][0][1]))


def 抓上櫃當沖(day):
    資料 = 要資料(f"https://www.tpex.org.tw/www/zh-tw/intraday/stat?type=Daily&date={櫃買日期(day)}&response=json")
    表們 = 資料.get("tables") or []
    if len(表們) < 2 or not 表們[1].get("data"):
        return None
    i = 表們[1]["fields"].index("當日沖銷交易成交股數")
    return ({列[0].strip(): int(轉數字(列[i]) or 0) for 列 in 表們[1]["data"] if 是個股(列[0].strip())},
            百分比數字(表們[0]["data"][0][1]))


def 抓籌碼補充(day):
    """上市＋上櫃的借券賣出、外資持股、當沖，合成一份 → {代號: [借券餘額股, 借券前日餘額股, 外資持股%, 當沖股數], "市場": [上市當沖%, 上櫃當沖%]}
    上市有、上櫃還沒有就報錯（跟 合併 一樣）；某一個代號某一項沒有就是 None"""
    上市借券 = 抓上市借券(day)
    if not 上市借券:
        return None
    上市外資, 上市當沖 = 抓上市外資持股(day), 抓上市當沖(day)
    上櫃借券, 上櫃外資, 上櫃當沖 = 抓上櫃借券(day), 抓上櫃外資持股(day), 抓上櫃當沖(day)
    if not (上市外資 and 上市當沖 and 上櫃借券 and 上櫃外資 and 上櫃當沖):
        raise RuntimeError("證交所有借券資料，但外資持股、當沖或櫃買中心還沒齊，晚一點再試")
    借券 = {**上市借券, **上櫃借券}
    外資 = {**上市外資, **上櫃外資}
    當沖 = {**上市當沖[0], **上櫃當沖[0]}
    結果 = {代號: [*借券.get(代號, [None, None]), 外資.get(代號), 當沖.get(代號, 0)] for 代號 in set(借券) | set(外資)}
    結果["市場"] = [上市當沖[1], 上櫃當沖[1]]
    return 結果


# ===== 舊版公開資訊觀測站（mopsov）：法說會、庫藏股、歷年財報彙總表 =====
# 新版觀測站有些頁面還是轉到舊版；舊版是 POST 表單、回傳 HTML 表格
def 觀測站舊版(頁, 表單):
    """回傳 HTML 裡所有表格的每一列（每列是格子文字的清單）"""
    import urllib.parse
    from html.parser import HTMLParser

    表單 = {"encodeURIComponent": 1, "step": 1, "firstin": 1, "off": 1, **表單}
    請求 = urllib.request.Request(f"https://mopsov.twse.com.tw/mops/web/ajax_{頁}",
                                data=urllib.parse.urlencode(表單).encode(), headers={"User-Agent": "Mozilla/5.0"})
    for 等待 in (10, 30, None):
        try:
            原始 = urllib.request.urlopen(請求, timeout=120).read()
            break
        except (TimeoutError, urllib.error.URLError, http.client.HTTPException, ConnectionError) as 錯誤:
            if 等待 is None:
                raise
            print(f"觀測站連線失敗（{錯誤}），{等待} 秒後重試")
            time.sleep(等待)
    文字 = 原始.decode("utf-8", errors="replace")
    if "查詢過於頻繁" in 文字 or "Overrun" in 文字:
        raise RuntimeError("觀測站說查詢太頻繁，晚一點再試")

    class 解析(HTMLParser):
        def __init__(self):
            super().__init__()
            self.列們, self.列, self.格 = [], None, None

        def handle_starttag(self, 標籤, 屬性):
            if 標籤 == "tr":
                self.列 = []
            elif 標籤 in ("td", "th") and self.列 is not None:
                self.格 = []

        def handle_endtag(self, 標籤):
            if 標籤 in ("td", "th") and self.格 is not None and self.列 is not None:
                self.列.append(" ".join("".join(self.格).split()))
                self.格 = None
            elif 標籤 == "tr" and self.列 is not None:
                if self.列:
                    self.列們.append(self.列)
                self.列 = None

        def handle_data(self, 資料):
            if self.格 is not None:
                self.格.append(資料)

    p = 解析()
    p.feed(文字)
    return p.列們


def 抓法說會(年, 月):
    """某年某月的法人說明會（上市＋上櫃）→ [[代號, 日期 "2026-12-15", 時間, 地點, 摘要], ...]"""
    結果 = []
    for 市場 in ("sii", "otc"):
        for 列 in 觀測站舊版("t100sb02_1", {"TYPEK": 市場, "year": str(年 - 1911), "month": f"{月:02d}", "co_id": ""}):
            if len(列) >= 6 and 是個股(列[0].strip()) and re.fullmatch(r"\d+/\d+/\d+", 列[2].strip()):
                結果.append([列[0].strip(), 西元日期(列[2]), 列[3].strip(), 列[4].strip(), 列[5].strip()])
        time.sleep(3)
    return 結果


def 抓庫藏股(起, 迄):
    """董事會在 起～迄 之間決議的買回自家股份（上市＋上櫃）
    → [[代號, 決議日, 目的, 預定買回股數, 價格下限, 價格上限, 期間起, 期間迄, 執行完畢 Y/N, 已買回股數（還在買是 None）], ...]
    目的：1＝轉讓給員工、2＝股權轉換、3＝維護公司信用及股東權益"""
    民國 = lambda d: f"{d.year - 1911}{d:%m%d}"
    結果 = []
    for 市場 in ("sii", "otc"):
        for 列 in 觀測站舊版("t35sc09", {"TYPEK": 市場, "d1": 民國(起), "d2": 民國(迄), "RD": "1", "co_id": ""}):
            # 第 13 格是「買回達一定標準資料」（連結），第 14 格才是已買回股數
            if len(列) >= 14 and 列[0].strip().isdigit() and 是個股(列[1].strip()):
                已買 = 轉數字(列[13]) if 列[13].strip() else None
                結果.append([列[1].strip(), 西元日期(列[3]), 列[4].strip(), int(轉數字(列[6]) or 0),
                           轉數字(列[7]), 轉數字(列[8]), 西元日期(列[9]), 西元日期(列[10]), 列[11].strip(),
                           int(已買) if 已買 is not None else None])
        time.sleep(3)
    return 結果


def 抓營益分析(年, 季):
    """某一季的營益分析彙總表（上市＋上櫃一般業，數字是今年累計到這一季）
    → {代號: [營收（百萬元）, 毛利率%, 營益率%, 稅前純益率%, 稅後純益率%]}；還沒公布就是 {}"""
    結果 = {}
    for 市場 in ("sii", "otc"):
        for 列 in 觀測站舊版("t163sb06", {"TYPEK": 市場, "year": str(年 - 1911), "season": f"{季:02d}", "isQuery": "Y"}):
            if len(列) >= 7 and 是個股(列[0].strip()) and 轉數字(列[2]) is not None:
                結果[列[0].strip()] = [轉數字(x) for x in 列[2:7]]
        time.sleep(3)
    return 結果


def 抓季EPS(年, 季):
    """綜合損益表彙總表的「基本每股盈餘」（今年累計，各行業都有）→ {代號: EPS}
    這份表依行業分成好幾張，每張欄位不一樣，所以每張都先找表頭裡「基本每股盈餘」在第幾欄"""
    結果 = {}
    for 市場 in ("sii", "otc"):
        欄 = None
        for 列 in 觀測站舊版("t163sb04", {"TYPEK": 市場, "year": str(年 - 1911), "season": f"{季:02d}", "isQuery": "Y"}):
            if any("基本每股盈餘" in 格 for 格 in 列):
                欄 = next(i for i, 格 in enumerate(列) if "基本每股盈餘" in 格)
            elif 欄 is not None and len(列) > 欄 and 是個股(列[0].strip()):
                結果[列[0].strip()] = 轉數字(列[欄])
        time.sleep(3)
    return 結果
