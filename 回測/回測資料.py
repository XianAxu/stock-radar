# 回測資料：抓過去一段時間（預設 2013 年起）每天的行情和三大法人，存在 backtest/ 資料夾
#
# 跟網站用的 history/ 分開：
#   - history/ 只留最近幾十天（給網站畫圖），而且會自動刪舊檔
#   - backtest/ 只給回測用，不會刪、不會被網站讀，也不上傳 GitHub（寫在 .gitignore）
#
# 存的格式（每個交易日一個檔案，檔名＝日期，例如 backtest/行情/20261204.json）：
#   backtest/行情/  {代號: [開盤, 最高, 最低, 收盤, 張數]}
#   backtest/法人/  {代號: [外資, 投信, 自營商, 合計]}（單位：張，跟 history/法人 一樣）
#                   櫃買中心的法人只有 2018 年起，2017 年以前只有上市的法人
#   backtest/名稱.json  {代號: [名稱, 市場]}（最新一天的，回測結果顯示名字用）
#   backtest/大盤.json  {日期: [加權指數, 櫃買指數]}（回測的比較基準）
#   backtest/月營收/  每個月一個檔；backtest/產業.json  {代號: 產業代碼}
#   backtest/估值/  每個月最後一個交易日的 {代號: [本益比, 殖利率, 淨值比]}
#
# 可以中斷：已經存過的日子會跳過，下次執行只補還沒抓的
# 注意：價格是「沒有還原權值」的原始價格，除權息那天會看起來像大跌，回測時要留意
import contextlib
import io
import json
import os
import sys

# 這支程式放在 回測/ 資料夾裡（2026-12 從專案最上層搬進來）：
#   backtest/、history/ 和 證交所.py 都在上一層（專案最上層），
#   所以先切到上一層、也讓 import 找得到上一層的檔案；不管從哪裡執行都一樣
根目錄 = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(根目錄)
sys.path.insert(0, 根目錄)
import time
from datetime import date, datetime, timedelta

from 證交所 import 台灣時區, 抓行情, 抓法人, 抓上市法人, 抓大盤, 抓月營收, 抓公司資料, 抓估值, 紀錄路徑

# ===== 可以自己調整的設定 =====
從哪天開始 = date(2013, 1, 1)
每天休息秒數 = 3   # 每抓完一天停一下，太快會被證交所暫時封鎖

資料夾 = "backtest"


def 回測路徑(種類, day):
    return os.path.join(資料夾, 種類, f"{day:%Y%m%d}.json")


def 存檔(路徑, 資料):
    os.makedirs(os.path.dirname(路徑), exist_ok=True)
    with open(路徑, "w", encoding="utf-8", newline="\n") as 檔案:
        json.dump(資料, 檔案, ensure_ascii=False, separators=(",", ":"))


def 多試幾次(抓, day):
    """網路不穩或被證交所擋的時候，等久一點再試，最多 3 次"""
    for 第幾次 in range(3):
        try:
            return 抓(day)
        except Exception as 錯誤:
            等 = 30 * (第幾次 + 1)
            print(f"  {day} 出錯（{錯誤}），{等} 秒後再試")
            time.sleep(等)
    raise RuntimeError(f"{day} 試了 3 次都失敗，先停下來，晚一點再執行一次就會從這裡接著抓")


今天 = datetime.now(台灣時區).date()
開始日 = 從哪天開始
上櫃法人開始 = date(2018, 1, 1)   # 櫃買中心的法人資料從這天開始才有
print(f"抓 {開始日} ～ {今天} 的回測資料")

# 已經抓過的範圍裡、沒有檔案的平日＝休市日（之前問過了），不用再問一次
已有日期們 = sorted(f[:8] for f in os.listdir(os.path.join(資料夾, "行情"))) if os.path.isdir(os.path.join(資料夾, "行情")) else []


def 安靜地(抓, *參數):
    """抓行情 會印「幾檔沒給漲跌」，抓很多天時太吵，先收起來不印"""
    with contextlib.redirect_stdout(io.StringIO()):
        return 抓(*參數)

def 抓回測法人(day):
    """2018 年以前只有上市法人；2018 年初櫃買中心也有幾天沒資料（例如 2018/1/12），舊日子遇到就只存上市的"""
    if day < 上櫃法人開始:
        return 抓上市法人(day)
    try:
        return 抓法人(day)
    except Exception as 錯誤:
        if "櫃買中心還沒有" in str(錯誤) and (今天 - day).days > 30:   # 很久以前的日子，等再久也不會有
            print(f"  {day} 櫃買中心沒有法人資料，只存上市的")
            return 抓上市法人(day)
        raise


最新行情 = None   # 這次執行抓到的最新一天
day = 今天 if datetime.now(台灣時區).hour >= 20 else 今天 - timedelta(days=1)   # 晚上 8 點前，今天的資料可能還沒齊，從昨天開始
新抓天數 = 0
while day >= 開始日:
    if day.weekday() < 5:   # 週六日一定沒開盤
        行情路徑 = 回測路徑("行情", day)
        法人路徑 = 回測路徑("法人", day)
        有問 = False

        已知休市 = 已有日期們 and 已有日期們[0] < f"{day:%Y%m%d}" < 已有日期們[-1]
        if not os.path.exists(行情路徑) and not 已知休市:
            行情 = 多試幾次(lambda d: 安靜地(抓行情, d), day)
            有問 = True
            if 行情:   # None＝那天沒開盤（國定假日）
                存檔(行情路徑, {代號: [x["開盤"], x["最高"], x["最低"], x["收盤"], x["張數"]] for 代號, x in 行情.items()})
                if 最新行情 is None and (not 已有日期們 or f"{day:%Y%m%d}" > 已有日期們[-1]):   # 抓到比現有更新的一天，才更新名稱表
                    最新行情 = 行情
                    存檔(os.path.join(資料夾, "名稱.json"), {代號: [x["名稱"], x["市場"]] for 代號, x in 行情.items()})

        # 有開盤才需要法人；history/法人 已經有的直接拿來用，不用再問證交所
        if os.path.exists(行情路徑) and not os.path.exists(法人路徑):
            if os.path.exists(紀錄路徑("法人", day)):
                with open(紀錄路徑("法人", day), encoding="utf-8") as 檔案:
                    存檔(法人路徑, json.load(檔案))
            else:
                法人 = 多試幾次(抓回測法人, day)
                有問 = True
                if 法人:
                    存檔(法人路徑, 法人)

        if 有問:
            新抓天數 += 1
            if 新抓天數 % 20 == 1:   # 每 20 天才印一次，查進度時比較好讀
                print(f"{day} 完成（這次已抓 {新抓天數} 天）")
            time.sleep(每天休息秒數)
    day -= timedelta(days=1)

# 大盤（回測的比較基準、大盤濾網用；比個股多抓 1 年）：一次問一整個月，已經抓過的月份跳過，只重抓最新一個月
大盤路徑 = os.path.join(資料夾, "大盤.json")
大盤 = {}
if os.path.exists(大盤路徑):
    with open(大盤路徑, encoding="utf-8") as 檔案:
        大盤 = json.load(檔案)   # {"20261204": [加權, 櫃買]}
有的月份 = {日[:6] for 日 in 大盤}
月 = (開始日 - timedelta(days=366)).replace(day=1)   # 多抓 1 年，算 200 日線用
while 月 <= 今天:
    if f"{月:%Y%m}" not in 有的月份 or f"{月:%Y%m}" == f"{今天:%Y%m}":
        指數們 = 抓大盤([月])
        for d, 加權 in 指數們["加權"].items():
            大盤[f"{d:%Y%m%d}"] = [加權, 指數們["櫃買"].get(d)]
        print(f"大盤 {月:%Y-%m} 完成")
    月 = (月 + timedelta(days=32)).replace(day=1)
存檔(大盤路徑, dict(sorted(大盤.items())))

# 月營收：每個月一個檔（backtest/月營收/202611.json＝2026 年 11 月，格式跟 抓月營收 一樣：
#   {代號: [當月營收, 上月營收, 去年當月營收, 累計營收, 去年累計營收]}）
#   比個股多抓 1 年（算「創 12 個月新高」用）；最近 2 個月每次重抓（公司陸續公布、會更正）
#   注意：月營收要到下個月 10 號前才公布，回測時只能在公布之後才用（回測.py 會處理）
最近月 = (今天.replace(day=1) - timedelta(days=1)).replace(day=1)   # 上個月
月 = (開始日 - timedelta(days=400)).replace(day=1)
while 月 <= 最近月:
    路徑 = os.path.join(資料夾, "月營收", f"{月:%Y%m}.json")
    if not os.path.exists(路徑) or 月 >= (最近月 - timedelta(days=1)).replace(day=1):
        營收 = 多試幾次(lambda m: 抓月營收(m.year, m.month), 月)
        if 營收:
            存檔(路徑, 營收)
            print(f"月營收 {月:%Y-%m}：{len(營收)} 家")
        time.sleep(2)
    月 = (月 + timedelta(days=32)).replace(day=1)

# 估值（測價值因子用）：只抓每個月最後一個交易日（價值策略每月換一次股，不用每天的）
#   backtest/估值/{日期}.json＝{代號: [本益比, 殖利率(%), 股價淨值比]}；本益比用的是那天已經公布的財報，不會偷看未來
日期們 = sorted(f[:8] for f in os.listdir(os.path.join(資料夾, "行情")))
月底們 = [d for d, 下一天 in zip(日期們, 日期們[1:]) if d[:6] != 下一天[:6]]
for d in 月底們:
    路徑 = os.path.join(資料夾, "估值", f"{d}.json")
    if not os.path.exists(路徑):
        估值 = 多試幾次(抓估值, date(int(d[:4]), int(d[4:6]), int(d[6:])))
        if 估值:
            存檔(路徑, 估值)
            if d[4:6] == "12":   # 一年印一次進度
                print(f"估值 {d}：{len(估值)} 檔")
        time.sleep(每天休息秒數)

# 產業別（測產業動能用）：只有「現在」的分類，已下市的公司查不到
存檔(os.path.join(資料夾, "產業.json"), {代號: c["產業"] for 代號, c in 多試幾次(lambda _: 抓公司資料(), None).items()})

行情天數 = len(os.listdir(os.path.join(資料夾, "行情")))
法人天數 = len(os.listdir(os.path.join(資料夾, "法人")))
print(f"\n這次新抓 {新抓天數} 天；backtest/ 現在有行情 {行情天數} 天、法人 {法人天數} 天")
