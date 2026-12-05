# 融資融券：每天存一份資料，算出每檔股票的融資、融券增減和券資比
#   融資 = 跟券商借錢買股票（多半是散戶），融資增加代表借錢買的人變多
#   融券 = 跟券商借股票來賣（看壞才會這樣做），之後要買回來還
#   券資比 = 融券餘額 ÷ 融資餘額；很高時，空方之後回補買進可能推升股價（俗稱「軋空」）
# 證交所在「晚上」才公布當天的資料，所以這支程式要晚上跑
import json
import os
import time
from datetime import datetime, timedelta

from 證交所 import 台灣時區, 抓融資, 存成網頁資料

回看天數 = 6       # 要算「5 日增減」，需要今天加上前面 5 個交易日
保留天數 = 60      # history 裡最多留幾天
紀錄資料夾 = os.path.join("history", "融資融券")

os.makedirs(紀錄資料夾, exist_ok=True)


def 紀錄路徑(day):
    return os.path.join(紀錄資料夾, f"{day:%Y%m%d}.json")


# 1. 從今天往前找最近 6 個交易日：存過的直接用，沒有的才向證交所要（跟 法人連續.py 一樣的做法）
交易日 = []
day = datetime.now(台灣時區).date()
for _ in range(回看天數 * 2 + 10):
    if len(交易日) == 回看天數:
        break
    if day.weekday() < 5:   # 週六日一定沒開盤，不用問
        if os.path.exists(紀錄路徑(day)):
            交易日.append(day)
        else:
            資料 = 抓融資(day)
            if 資料:
                with open(紀錄路徑(day), "w", encoding="utf-8", newline="\n") as 檔案:
                    json.dump(資料, 檔案, separators=(",", ":"))
                交易日.append(day)
                print(f"抓到 {day} 的融資融券資料")
            time.sleep(3)   # 對證交所有禮貌一點
    day -= timedelta(days=1)

# 刪掉太舊的紀錄
所有紀錄 = sorted(f for f in os.listdir(紀錄資料夾) if f.endswith(".json"))
for 舊檔 in 所有紀錄[:-保留天數]:
    os.remove(os.path.join(紀錄資料夾, 舊檔))

# 2. 讀進每天的資料（最新的一天在最前面）
每日 = []
for d in 交易日:
    with open(紀錄路徑(d), encoding="utf-8") as 檔案:
        每日.append(json.load(檔案))
今天 = 每日[0]
最舊 = 每日[-1]   # 用來算「幾日增減」的那一天


def 百分比(分子, 分母):
    return round(分子 / 分母 * 100, 2) if 分母 > 0 else 0


# 3. 每檔股票算出要顯示的數字
#    今日增減用「今日餘額 − 前日餘額」，同一天的資料就算得出來
#    5 日增減用「今天的餘額 − 5 個交易日前的餘額」
全部 = {}
for 代號, (資餘, 資前, 資限, 券餘, 券前) in 今天.items():
    舊 = 最舊.get(代號)
    資幾日 = 資餘 - 舊[0] if 舊 else 0
    券幾日 = 券餘 - 舊[3] if 舊 else 0
    全部[代號] = [
        資餘,                    # 0 融資餘額
        資餘 - 資前,             # 1 融資今日增減
        資幾日,                  # 2 融資 5 日增減
        券餘,                    # 3 融券餘額
        券餘 - 券前,             # 4 融券今日增減
        券幾日,                  # 5 融券 5 日增減
        百分比(券餘, 資餘),      # 6 券資比（%）
        百分比(資餘, 資限),      # 7 融資使用率（%）：融資餘額佔可融資上限的比例
    ]

# 整個市場加總：看散戶整體是在加碼還是退場
合計 = [sum(v[i] for v in 全部.values()) for i in range(6)]

# 4. 印出來看看
增幅 = len(交易日) - 1
print(f"\n融資融券（{交易日[0]}，增減比較 {增幅} 個交易日前：{交易日[-1]}）")
print(f"  全市場融資餘額 {合計[0]:,} 張（今日 {合計[1]:+,}、{增幅} 日 {合計[2]:+,}）")
print(f"  全市場融券餘額 {合計[3]:,} 張（今日 {合計[4]:+,}、{增幅} 日 {合計[5]:+,}）")
融資增最多 = sorted(全部.items(), key=lambda x: x[1][1], reverse=True)[:5]
print("  融資今日增加最多：" + "、".join(f"{c}({v[1]:+,})" for c, v in 融資增最多))

存成網頁資料("data-margin.js", "融資資料", {
    "日期": f"{交易日[0]:%Y-%m-%d}",
    "幾日": 增幅,
    "合計": 合計,
    "全部": 全部,
}, 精簡=True)
