# 個股走勢圖的資料：每檔股票最近 60 個交易日的收盤價、成交量，加上外資、投信買賣超和融資餘額
#   收盤價、成交量：每天存一份到 history/行情/，第一次執行會自動往回補抓
#   法人：直接用 法人連續.py 存在 history/法人/ 的紀錄（所以要排在它後面執行）
#   融資：直接用 融資融券.py 存在 history/融資融券/ 的紀錄
#         融資晚上才公布，傍晚跑的時候最新一天還沒有；晚上 margin.yml 會再跑一次補上
# 產生的 data-chart.js 比較大，網頁只在打開個股總覽時才載入它
# 另外產生一個小的 data-ma.js（均線距離、60 日價格位置），給選股篩選用
import json
import os
import time
from datetime import datetime, timedelta

from 證交所 import 台灣時區, 抓行情, 存成網頁資料

圖天數 = 60        # 走勢圖畫幾個交易日
保留天數 = 120     # history/行情 最多留幾天
行情資料夾 = os.path.join("history", "行情")
法人資料夾 = os.path.join("history", "法人")
融資資料夾 = os.path.join("history", "融資融券")

os.makedirs(行情資料夾, exist_ok=True)


def 行情路徑(day):
    return os.path.join(行情資料夾, f"{day:%Y%m%d}.json")


def 法人路徑(day):
    return os.path.join(法人資料夾, f"{day:%Y%m%d}.json")


def 融資路徑(day):
    return os.path.join(融資資料夾, f"{day:%Y%m%d}.json")


# 1. 從今天往前找最近 60 個交易日的收盤價和成交量：存過的直接用，沒有的才向證交所要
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
                # 只存收盤價和成交張數：{代號: [收盤, 張數]}
                當天 = {代號: [股票["收盤"], 股票["張數"]] for 代號, 股票 in 行情.items()}
                with open(行情路徑(day), "w", encoding="utf-8", newline="\n") as 檔案:
                    json.dump(當天, 檔案, separators=(",", ":"))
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


每日行情 = [讀檔(行情路徑(d)) for d in 交易日]
每日法人 = [讀檔(法人路徑(d)) for d in 交易日]
每日融資 = [讀檔(融資路徑(d)) for d in 交易日]


def 第幾個(當天, 代號, 位置):
    """從某一天的紀錄拿出某檔股票的第幾個數字；那天沒有這檔就回傳 None"""
    值 = 當天.get(代號)
    if 值 is None:
        return None
    if not isinstance(值, list):   # 舊格式的行情紀錄只存收盤價（一個數字），沒有成交量
        return 值 if 位置 == 0 else None
    return 值[位置]


# 2. 整理成每檔股票五條數列：[收盤們, 外資們, 投信們, 張數們, 融資們]
#    融資們是每天的「融資餘額」（張），網頁上前後兩天相減就是每天的增減
#    那天沒有資料就放 None（網頁上會變成 null，畫圖時跳過）
全部 = {}
for 代號 in 每日行情[-1]:   # 以最新一天有交易的股票為準
    全部[代號] = [
        [第幾個(當天, 代號, 0) for 當天 in 每日行情],
        [第幾個(當天, 代號, 0) for 當天 in 每日法人],
        [第幾個(當天, 代號, 1) for 當天 in 每日法人],
        [第幾個(當天, 代號, 1) for 當天 in 每日行情],
        [第幾個(當天, 代號, 0) for 當天 in 每日融資],
    ]

有法人天數 = sum(1 for 當天 in 每日法人 if 當天)
有融資天數 = sum(1 for 當天 in 每日融資 if 當天)
print(f"\n走勢圖資料：{交易日[0]} ～ {交易日[-1]}，共 {len(交易日)} 個交易日"
      f"（法人 {有法人天數} 天、融資 {有融資天數} 天），{len(全部)} 檔股票")

存成網頁資料("data-chart.js", "走勢資料", {
    "日期們": [f"{d:%Y-%m-%d}" for d in 交易日],
    "全部": 全部,
}, 精簡=True)


# 3. 均線資料：給「選股篩選」和「個股標籤」用
#    data-chart.js 很大、要等打開個股總覽才載入，篩選器拿不到，所以把需要的幾個數字另外存成一個小檔案
def 算均線(收盤們, 天):
    """每一天往前找 N 個有收盤價的日子取平均；不滿 N 天就是 None（跟網頁 chart.js 的算法一樣）"""
    結果 = []
    for i, v in enumerate(收盤們):
        if v is None:
            結果.append(None)
            continue
        最近 = [x for x in 收盤們[: i + 1] if x is not None][-天:]
        結果.append(sum(最近) / 天 if len(最近) == 天 else None)
    return 結果


def 距離(收, 均):
    """收盤價比均線高（低）幾 %"""
    return round((收 / 均 - 1) * 100, 2)


均線們 = {}
for 代號, (收盤們, *_) in 全部.items():
    月線們 = 算均線(收盤們, 20)
    週線 = 算均線(收盤們, 5)[-1]
    if 收盤們[-1] is None or 月線們[-1] is None or 週線 is None:
        continue   # 剛上市不滿 20 天，算不出來

    # 站上 20 日線幾天：從最新一天往回數，收盤一直在月線之上（正數）或之下（負數）連續幾天
    方向 = 1 if 收盤們[-1] >= 月線們[-1] else -1
    天數 = 0
    for 收, 月 in zip(reversed(收盤們), reversed(月線們)):
        if 收 is None or 月 is None or (收 >= 月) != (方向 == 1):
            break
        天數 += 1

    # 價格位置：今天收盤落在近 60 日（用收盤價，沒有盤中高低點）最低～最高之間的哪裡
    #   0 = 在最低點、100 = 在最高點（創新高）；再加上離最高、最低各差幾 %
    有價 = [x for x in 收盤們 if x is not None]
    最高, 最低 = max(有價), min(有價)
    位置 = round((收盤們[-1] - 最低) / (最高 - 最低) * 100, 1) if 最高 > 最低 else 50

    均線們[代號] = [距離(收盤們[-1], 週線), 距離(收盤們[-1], 月線們[-1]), 天數 * 方向,
                位置, 距離(收盤們[-1], 最高), 距離(收盤們[-1], 最低)]

站上 = sum(1 for v in 均線們.values() if v[1] >= 0)
新高 = sum(1 for v in 均線們.values() if v[3] >= 100)
print(f"均線資料：{len(均線們)} 檔，站上 20 日線 {站上} 檔（{站上 / len(均線們) * 100:.0f}%），收在 {len(交易日)} 日新高 {新高} 檔")

存成網頁資料("data-ma.js", "均線資料", {
    "日期": f"{交易日[-1]:%Y-%m-%d}",
    # {代號: [距 5 日線 %, 距 20 日線 %, 站上 20 日線天數（負數＝跌破幾天）,
    #        60 日價格位置（0～100）, 距 60 日高點 %, 距 60 日低點 %]}
    "全部": 均線們,
}, 精簡=True)
