# 回測融資資料：抓 2013 年起的融資融券餘額（每 5 個交易日一筆），存在 backtest/融資/（.gitignore，不上傳）
#   融資餘額是累積的數字，隔幾天抓一次、兩次相減就是這段時間增加多少，所以不用每天抓；約 680 天、45 分鐘
#   哪幾天：backtest/行情/ 的交易日由舊到新，第 0、5、10…個（要先跑過 回測資料.py）
#   存的格式跟 history/融資融券 一樣：{代號: [融資今日餘額, 融資前日餘額, 融資限額, 融券今日餘額, 融券前日餘額]}（張）
# 可以中斷：抓過的會跳過。上市、上櫃是不同網站，所以兩邊同時問；每天之間停 3 秒，太快會被擋
# 執行：python 回測/回測融資資料.py            全部抓
#       python 回測/回測融資資料.py 試 3        只抓 3 天試試看
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

根目錄 = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(根目錄)
sys.path.insert(0, 根目錄)

from 證交所 import 抓上市融資, 抓上櫃融資, 讀紀錄

每幾天 = 5
休息秒數 = 3
資料夾 = os.path.join("backtest", "融資")
os.makedirs(資料夾, exist_ok=True)

交易日 = sorted(f[:8] for f in os.listdir(os.path.join("backtest", "行情")) if f.endswith(".json"))[::每幾天]
要抓 = [d for d in 交易日 if not os.path.exists(os.path.join(資料夾, f"{d}.json"))]
if "試" in sys.argv:
    要抓 = 要抓[:int(sys.argv[sys.argv.index("試") + 1])]
print(f"共 {len(交易日)} 天，還要抓 {len(要抓)} 天", flush=True)


def 抓兩邊(day):
    with ThreadPoolExecutor(2) as 池:
        市, 櫃 = 池.submit(抓上市融資, day), 池.submit(抓上櫃融資, day)
        return 市.result(), 櫃.result()


缺 = []
連續失敗 = 0
for k, d in enumerate(要抓, 1):
    day = datetime.strptime(d, "%Y%m%d").date()
    資料 = 讀紀錄("融資融券", day)
    if not 資料:
        try:
            市, 櫃 = 抓兩邊(day)
            連續失敗 = 0
        except Exception as 錯誤:
            連續失敗 += 1
            print(f"{d} 失敗（{錯誤}）", flush=True)
            if 連續失敗 >= 3:   # 可能被擋了：不要一直問，先停，晚一點再執行會接著抓
                sys.exit("連續 3 天失敗，先停下來，晚一點再執行一次就會接著抓")
            time.sleep(60)
            缺.append(d)
            continue
        if not 市 or not 櫃:   # 只有一邊有資料就不存，免得回測以為另一邊的融資是 0
            print(f"{d} 沒存：上市 {len(市 or {})} 檔、上櫃 {len(櫃 or {})} 檔", flush=True)
            缺.append(d)
            time.sleep(休息秒數)
            continue
        資料 = {**市, **櫃}
        time.sleep(休息秒數)
    路徑 = os.path.join(資料夾, f"{d}.json")
    with open(路徑 + ".tmp", "w", encoding="utf-8", newline="\n") as 檔案:   # 先寫暫時檔再改名：中斷時不會留下半個檔
        json.dump(資料, 檔案, ensure_ascii=False, separators=(",", ":"))
    os.replace(路徑 + ".tmp", 路徑)
    if k % 25 == 0 or k == len(要抓):
        print(f"{k}/{len(要抓)} 天，抓到 {d}（{len(資料)} 檔）", flush=True)
print(f"完成；沒抓到 {len(缺)} 天：{'、'.join(缺) or '沒有'}")
