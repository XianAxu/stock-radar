# 法人連續買賣超：每天存一份法人資料，算出每檔股票外資、投信「連續買（賣）超幾天」
import json
import os
import time
from datetime import datetime, timedelta

from 證交所 import 台灣時區, 抓法人, 存成網頁資料

回看天數 = 20      # 至少要有最近幾個交易日的資料；第一次執行會自動往回補抓
保留天數 = 120     # history 裡最多留幾天，太舊的刪掉，避免檔案越來越多
名次數 = 20
紀錄資料夾 = os.path.join("history", "法人")
法人名稱 = ["外資", "投信", "自營商", "合計"]

os.makedirs(紀錄資料夾, exist_ok=True)


def 紀錄路徑(day):
    return os.path.join(紀錄資料夾, f"{day:%Y%m%d}.json")


# 1. 從今天往前找最近 20 個交易日：已經存過的直接用，沒有的才向證交所要
交易日 = []
day = datetime.now(台灣時區).date()
for _ in range(回看天數 * 2 + 10):
    if len(交易日) == 回看天數:
        break
    if day.weekday() < 5:   # 週六日一定沒開盤，不用問
        if os.path.exists(紀錄路徑(day)):
            交易日.append(day)
        else:
            法人 = 抓法人(day)
            if 法人:
                with open(紀錄路徑(day), "w", encoding="utf-8") as 檔案:
                    json.dump(法人, 檔案, separators=(",", ":"))
                交易日.append(day)
                print(f"補抓 {day} 的法人資料")
            time.sleep(3)   # 對證交所有禮貌一點
    day -= timedelta(days=1)

# 刪掉太舊的紀錄
所有紀錄 = sorted(f for f in os.listdir(紀錄資料夾) if f.endswith(".json"))
for 舊檔 in 所有紀錄[:-保留天數]:
    os.remove(os.path.join(紀錄資料夾, 舊檔))

# 2. 讀進最近的每日資料（最新的一天在最前面）
每日 = []
for d in 交易日:
    with open(紀錄路徑(d), encoding="utf-8") as 檔案:
        每日.append(json.load(檔案))
今天 = 每日[0]


def 算連續(代號, 欄):
    """從最新一天往回數，同一個方向（買或賣）連續了幾天，順便加總這段期間的張數
    回傳 (天數, 累計張數)：天數是正的代表連買、負的代表連賣"""
    第一天 = 今天[代號][欄]
    if 第一天 == 0:
        return 0, 0
    方向 = 1 if 第一天 > 0 else -1
    天數, 累計 = 0, 0
    for 資料 in 每日:
        值 = 資料.get(代號, [0, 0, 0, 0])[欄]
        if 值 * 方向 <= 0:   # 方向變了或沒買賣，連續就斷了
            break
        天數 += 1
        累計 += 值
    return 天數 * 方向, 累計


# 3. 每檔股票算外資、投信的連續天數
連續 = {}
for 代號 in 今天:
    外資天數, 外資累計 = 算連續(代號, 0)
    投信天數, 投信累計 = 算連續(代號, 1)
    連續[代號] = [外資天數, 投信天數, 外資累計, 投信累計]


# 4. 排行：連買（賣）天數多的在前面，天數一樣就比累計張數
def 排行(欄, 方向):
    天數欄, 累計欄 = 欄, 欄 + 2
    符合 = [(c, v) for c, v in 連續.items() if v[天數欄] * 方向 >= 2]   # 至少連續 2 天才算
    符合.sort(key=lambda x: (abs(x[1][天數欄]), abs(x[1][累計欄])), reverse=True)
    return [{"代號": c, "天數": abs(v[天數欄]), "累計": v[累計欄], "今日": 今天[c][欄]} for c, v in 符合[:名次數]]


排行們 = {
    "投信連買": 排行(1, 1),
    "投信連賣": 排行(1, -1),
    "外資連買": 排行(0, 1),
    "外資連賣": 排行(0, -1),
}

# 5. 印出來看看
print(f"\n法人連續買賣超（{交易日[0]}，回看 {len(交易日)} 個交易日：{交易日[-1]} ～ {交易日[0]}）")
for 名稱, 清單 in 排行們.items():
    文字 = "、".join(f"{s['代號']}({s['天數']}天)" for s in 清單[:5])
    print(f"  {名稱}：{文字}")

存成網頁資料("data-streak.js", "連續資料", {
    "日期": f"{交易日[0]:%Y-%m-%d}",
    "回看天數": len(交易日),
    "起始日": f"{交易日[-1]:%Y-%m-%d}",
    "排行": 排行們,
    "全部": 連續,
}, 精簡=True)
