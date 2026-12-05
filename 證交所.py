# 共用工具：跟證交所要資料的程式都放這裡，其他程式用 import 拿來用
import json
import time
import urllib.request
from datetime import datetime, timedelta, timezone

台灣時區 = timezone(timedelta(hours=8))


def 要資料(網址):
    """向網址要 JSON 資料"""
    請求 = urllib.request.Request(網址, headers={"User-Agent": "Mozilla/5.0"})
    return json.loads(urllib.request.urlopen(請求).read())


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


def 抓行情(day):
    """抓某一天所有個股的收盤行情；那天沒開盤就回傳 None"""
    資料 = 要資料(f"https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX?date={day:%Y%m%d}&type=ALLBUT0999&response=json")
    if 資料.get("stat") != "OK":
        return None

    # 回傳的資料裡有好幾張表，找出標題有「每日收盤行情」的那一張
    表 = next(t for t in 資料["tables"] if "每日收盤行情" in (t.get("title") or ""))
    欄 = {名稱: i for i, 名稱 in enumerate(表["fields"])}

    行情 = {}
    for 列 in 表["data"]:
        代號 = 列[欄["證券代號"]].strip()
        if not 是個股(代號):
            continue

        收盤 = 轉數字(列[欄["收盤價"]])
        價差 = 轉數字(列[欄["漲跌價差"]]) or 0
        if 收盤 is None:   # 今天沒有成交
            continue

        # 漲跌欄長得像 <p style= color:red>+</p>，看裡面是 + 還是 - 決定正負
        符號欄 = 列[欄["漲跌(+/-)"]]
        漲跌 = 價差 if "+" in 符號欄 else -價差 if "-" in 符號欄 else 0
        昨收 = 收盤 - 漲跌

        行情[代號] = {
            "代號": 代號,
            "名稱": 列[欄["證券名稱"]].strip(),
            "收盤": 收盤,
            "漲跌": round(漲跌, 2),
            "漲幅": round(漲跌 / 昨收 * 100, 2) if 昨收 > 0 else 0,
            "張數": int(轉數字(列[欄["成交股數"]]) or 0) // 1000,
            "成交金額": int(轉數字(列[欄["成交金額"]]) or 0),
        }
    return 行情


def 抓法人(day):
    """抓某一天所有個股的三大法人買賣超（單位：張）；那天沒資料就回傳 None
    回傳 {代號: [外資, 投信, 自營商, 合計]}"""
    資料 = 要資料(f"https://www.twse.com.tw/rwd/zh/fund/T86?date={day:%Y%m%d}&selectType=ALLBUT0999&response=json")
    if 資料.get("stat") != "OK":
        return None
    欄 = {名稱: i for i, 名稱 in enumerate(資料["fields"])}
    欄位們 = ["外陸資買賣超股數(不含外資自營商)", "投信買賣超股數", "自營商買賣超股數", "三大法人買賣超股數"]

    法人 = {}
    for 列 in 資料["data"]:
        代號 = 列[欄["證券代號"]].strip()
        if 是個股(代號):
            法人[代號] = [int(轉數字(列[欄[名]]) or 0) // 1000 for 名 in 欄位們]
    return 法人


def 抓融資(day):
    """抓某一天所有個股的融資融券（單位：張）；那天沒資料（假日、晚上還沒公布）就回傳 None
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
        i = 欄名.index(欄位名稱, 起點[組名])   # 從那一組的第一欄開始往後找
        return i

    資今, 資前, 資限 = 找欄("融資", "今日餘額"), 找欄("融資", "前日餘額"), 找欄("融資", "次一營業日限額")
    券今, 券前 = 找欄("融券", "今日餘額"), 找欄("融券", "前日餘額")

    融資 = {}
    for 列 in 表["data"]:
        代號 = 列[0].strip()
        if 是個股(代號):
            融資[代號] = [int(轉數字(列[i]) or 0) for i in (資今, 資前, 資限, 券今, 券前)]
    return 融資


def 抓最近幾天(天數):
    """從今天往前找，收集最近幾個交易日的行情；最新的一天排最前面"""
    每日行情 = []
    day = datetime.now(台灣時區).date()
    for _ in range(天數 * 3):
        if day.weekday() < 5:   # 週六日不用問，一定沒開盤
            行情 = 抓行情(day)
            if 行情:
                每日行情.append((day, 行情))
                if len(每日行情) == 天數:
                    break
            time.sleep(2)   # 每次問完休息 2 秒，不要太頻繁打擾證交所
        day -= timedelta(days=1)
    return 每日行情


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
