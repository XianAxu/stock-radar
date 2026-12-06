# 回測資料：抓過去一段時間（預設 5 年）每天的行情和三大法人，存在 backtest/ 資料夾
#
# 跟網站用的 history/ 分開：
#   - history/ 只留最近幾十天（給網站畫圖），而且會自動刪舊檔
#   - backtest/ 只給回測用，不會刪、不會被網站讀，也不上傳 GitHub（寫在 .gitignore）
#
# 存的格式（每個交易日一個檔案，檔名＝日期，例如 backtest/行情/20261204.json）：
#   backtest/行情/  {代號: [開盤, 最高, 最低, 收盤, 張數]}
#   backtest/法人/  {代號: [外資, 投信, 自營商, 合計]}（單位：張，跟 history/法人 一樣）
#   backtest/名稱.json  {代號: [名稱, 市場]}（最新一天的，回測結果顯示名字用）
#   backtest/大盤.json  {日期: [加權指數, 櫃買指數]}（回測的比較基準）
#
# 可以中斷：已經存過的日子會跳過，下次執行只補還沒抓的
# 注意：價格是「沒有還原權值」的原始價格，除權息那天會看起來像大跌，回測時要留意
import json
import os
import time
from datetime import datetime, timedelta

from 證交所 import 台灣時區, 抓行情, 抓法人, 抓大盤, 紀錄路徑

# ===== 可以自己調整的設定 =====
抓幾個月 = 60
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
開始日 = 今天 - timedelta(days=抓幾個月 * 30)
print(f"抓 {開始日} ～ {今天} 的回測資料")

最新行情 = None   # 這次執行抓到的最新一天
day = 今天
新抓天數 = 0
while day >= 開始日:
    if day.weekday() < 5:   # 週六日一定沒開盤
        行情路徑 = 回測路徑("行情", day)
        法人路徑 = 回測路徑("法人", day)
        有問 = False

        if not os.path.exists(行情路徑):
            行情 = 多試幾次(抓行情, day)
            有問 = True
            if 行情:   # None＝那天沒開盤（國定假日）
                存檔(行情路徑, {代號: [x["開盤"], x["最高"], x["最低"], x["收盤"], x["張數"]] for 代號, x in 行情.items()})
                if 最新行情 is None:   # 第一個抓到的就是最新的一天，順便存名稱表
                    最新行情 = 行情
                    存檔(os.path.join(資料夾, "名稱.json"), {代號: [x["名稱"], x["市場"]] for 代號, x in 行情.items()})

        # 有開盤才需要法人；history/法人 已經有的直接拿來用，不用再問證交所
        if os.path.exists(行情路徑) and not os.path.exists(法人路徑):
            if os.path.exists(紀錄路徑("法人", day)):
                with open(紀錄路徑("法人", day), encoding="utf-8") as 檔案:
                    存檔(法人路徑, json.load(檔案))
            else:
                法人 = 多試幾次(抓法人, day)
                有問 = True
                if 法人:
                    存檔(法人路徑, 法人)

        if 有問:
            新抓天數 += 1
            print(f"{day} 完成")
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

行情天數 = len(os.listdir(os.path.join(資料夾, "行情")))
法人天數 = len(os.listdir(os.path.join(資料夾, "法人")))
print(f"\n這次新抓 {新抓天數} 天；backtest/ 現在有行情 {行情天數} 天、法人 {法人天數} 天")
