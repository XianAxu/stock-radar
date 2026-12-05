# 個股走勢圖的資料：每檔股票最近 60 個交易日的收盤價，加上外資、投信每天的買賣超
#   收盤價：每天存一份到 history/行情/，第一次執行會自動往回補抓
#   法人：直接用 法人連續.py 存在 history/法人/ 的紀錄（所以要排在它後面執行）
# 產生的 data-chart.js 比較大，網頁只在打開個股總覽時才載入它
import json
import os
import time
from datetime import datetime, timedelta

from 證交所 import 台灣時區, 抓行情, 存成網頁資料

圖天數 = 60        # 走勢圖畫幾個交易日
保留天數 = 120     # history/行情 最多留幾天
行情資料夾 = os.path.join("history", "行情")
法人資料夾 = os.path.join("history", "法人")

os.makedirs(行情資料夾, exist_ok=True)


def 行情路徑(day):
    return os.path.join(行情資料夾, f"{day:%Y%m%d}.json")


def 法人路徑(day):
    return os.path.join(法人資料夾, f"{day:%Y%m%d}.json")


# 1. 從今天往前找最近 60 個交易日的收盤價：存過的直接用，沒有的才向證交所要
交易日 = []
day = datetime.now(台灣時區).date()
for _ in range(圖天數 * 2 + 20):
    if len(交易日) == 圖天數:
        break
    if day.weekday() < 5:   # 週六日一定沒開盤，不用問
        if os.path.exists(行情路徑(day)):
            交易日.append(day)
        else:
            行情 = 抓行情(day)
            if 行情:
                # 只存收盤價就好：{代號: 收盤}
                收盤們 = {代號: 股票["收盤"] for 代號, 股票 in 行情.items()}
                with open(行情路徑(day), "w", encoding="utf-8", newline="\n") as 檔案:
                    json.dump(收盤們, 檔案, separators=(",", ":"))
                交易日.append(day)
                print(f"補抓 {day} 的收盤價")
            time.sleep(3)   # 對證交所有禮貌一點
    day -= timedelta(days=1)

交易日.reverse()   # 改成舊的在前、新的在後，畫圖時由左到右

# 刪掉太舊的紀錄
所有紀錄 = sorted(f for f in os.listdir(行情資料夾) if f.endswith(".json"))
for 舊檔 in 所有紀錄[:-保留天數]:
    os.remove(os.path.join(行情資料夾, 舊檔))


def 讀檔(路徑):
    if not os.path.exists(路徑):
        return {}   # 那天沒有紀錄（例如法人紀錄還沒累積到那麼久以前）
    with open(路徑, encoding="utf-8") as 檔案:
        return json.load(檔案)


每日收盤 = [讀檔(行情路徑(d)) for d in 交易日]
每日法人 = [讀檔(法人路徑(d)) for d in 交易日]

# 2. 整理成每檔股票三條數列：[收盤們, 外資們, 投信們]
#    那天沒有資料就放 None（網頁上會變成 null，畫圖時跳過）
全部 = {}
for 代號 in 每日收盤[-1]:   # 以最新一天有交易的股票為準
    收盤們 = [當天.get(代號) for 當天 in 每日收盤]
    外資們 = [當天[代號][0] if 代號 in 當天 else None for 當天 in 每日法人]
    投信們 = [當天[代號][1] if 代號 in 當天 else None for 當天 in 每日法人]
    全部[代號] = [收盤們, 外資們, 投信們]

有法人天數 = sum(1 for 當天 in 每日法人 if 當天)
print(f"\n走勢圖資料：{交易日[0]} ～ {交易日[-1]}，共 {len(交易日)} 個交易日（其中 {有法人天數} 天有法人紀錄），{len(全部)} 檔股票")

存成網頁資料("data-chart.js", "走勢資料", {
    "日期們": [f"{d:%Y-%m-%d}" for d in 交易日],
    "全部": 全部,
}, 精簡=True)
