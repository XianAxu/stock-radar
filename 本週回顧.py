# 本週回顧：這一週（週一到最新一個交易日）每檔股票漲跌多少、外資和投信累計買賣多少
#   不用上網抓資料，全部用 history/ 裡已經存好的紀錄：
#     收盤價、成交張數：history/行情/（走勢圖.py 存的）
#     法人買賣超：history/法人/（法人連續.py 存的）
#   所以要排在 走勢圖.py 後面執行
#   大盤（加權、櫃買指數）在 大盤.py 抓，網頁上一起用
#   全市場和族群的本週漲跌在 族群輪動.py 算（要用到每家公司的股數），網頁上兩份資料一起用
#   週中執行時就是「本週至今」，例如週三跑 = 週一到週三
import json
import os
from datetime import datetime

from 證交所 import 是個股, 本週範圍, 存成網頁資料

行情資料夾 = os.path.join("history", "行情")
法人資料夾 = os.path.join("history", "法人")


def 讀紀錄(資料夾, day):
    路徑 = os.path.join(資料夾, f"{day:%Y%m%d}.json")
    if not os.path.exists(路徑):
        return {}
    with open(路徑, encoding="utf-8") as 檔案:
        return json.load(檔案)


def 收盤張數(值):
    """history/行情 的格式是 {代號: [收盤, 張數]}；很舊的紀錄只有收盤價一個數字"""
    return (值[0], 值[1]) if isinstance(值, list) else (值, 0)


# 1. 找出本週有哪幾個交易日，和上週最後一天（基準日）
日期們 = sorted(datetime.strptime(f[:8], "%Y%m%d").date()
             for f in os.listdir(行情資料夾) if f.endswith(".json"))
基準日, 本週們 = 本週範圍(日期們)
if 基準日 is None:
    raise RuntimeError("history/行情 找不到上週的收盤價，算不出本週漲跌")

基準 = 讀紀錄(行情資料夾, 基準日)
每日行情 = [讀紀錄(行情資料夾, d) for d in 本週們]
每日法人 = [讀紀錄(法人資料夾, d) for d in 本週們]
法人天數 = sum(1 for 當天 in 每日法人 if 當天)

# 2. 每檔股票：本週漲幅、本週平均每天成交張數、外資和投信本週累計買賣超（張）
全部 = {}
for 代號, 值 in 每日行情[-1].items():   # 以最新一天有交易的股票為準
    if not 是個股(代號) or 代號 not in 基準:
        continue   # ETF、或上週還沒上市的股票不算
    收盤, _ = 收盤張數(值)
    上週收盤, _ = 收盤張數(基準[代號])
    if not 收盤 or not 上週收盤:
        continue
    張數們 = [收盤張數(當天[代號])[1] for 當天 in 每日行情 if 代號 in 當天]
    外資 = sum(當天[代號][0] for 當天 in 每日法人 if 代號 in 當天)
    投信 = sum(當天[代號][1] for 當天 in 每日法人 if 代號 in 當天)
    全部[代號] = [
        round((收盤 / 上週收盤 - 1) * 100, 2),
        round(sum(張數們) / len(張數們)),
        外資,
        投信,
        收盤,
    ]

上漲 = sum(1 for v in 全部.values() if v[0] > 0)
下跌 = sum(1 for v in 全部.values() if v[0] < 0)
print(f"本週回顧：{基準日} 收盤 → {本週們[-1]}，共 {len(本週們)} 個交易日（法人 {法人天數} 天）")
print(f"{len(全部)} 檔股票，上漲 {上漲} 檔、下跌 {下跌} 檔")

存成網頁資料("data-week.js", "週資料", {
    "日期": f"{本週們[-1]:%Y-%m-%d}",
    "基準日": f"{基準日:%Y-%m-%d}",
    "本週日期們": [f"{d:%Y-%m-%d}" for d in 本週們],
    "法人天數": 法人天數,
    # {代號: [本週漲幅 %, 本週日均張數, 外資本週累計（張）, 投信本週累計（張）, 最新收盤]}
    "全部": 全部,
}, 精簡=True)
