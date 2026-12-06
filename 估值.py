# 本益比、殖利率、股價淨值比（上市＋上櫃）：證交所、櫃買中心每天收盤後公布
#   本益比   = 股價 ÷ 近四季每股盈餘（EPS）；虧損的公司沒有本益比
#   殖利率   = 最近一年的現金股利 ÷ 股價（%）
#   股價淨值比 = 股價 ÷ 每股淨值（公司帳上的價值）
# 產生 data-value.js（估值資料），給個股總覽和選股篩選用
from datetime import datetime, timedelta
import time

from 證交所 import 抓估值, 存成網頁資料, 台灣時區

# 從今天往前找最近一個有資料的交易日（週末、假日、還沒公布就再往前一天）
day = datetime.now(台灣時區).date()
估值 = None
for _ in range(10):
    if day.weekday() < 5:
        估值 = 抓估值(day)
        if 估值:
            break
        time.sleep(2)
    day -= timedelta(days=1)
if not 估值:
    raise RuntimeError("最近 10 天都找不到本益比資料")

有本益比 = [v[0] for v in 估值.values() if v[0]]
print(f"{day}：{len(估值)} 檔，有本益比 {len(有本益比)} 檔（其他多半是虧損）")
for 代號 in ["2330", "2317", "2454"]:
    if 代號 in 估值:
        print(f"  {代號} 本益比 {估值[代號][0]}、殖利率 {估值[代號][1]}%、淨值比 {估值[代號][2]}")

存成網頁資料("data-value.js", "估值資料", {
    "日期": f"{day:%Y-%m-%d}",
    # {代號: [本益比, 殖利率 %, 股價淨值比]}；本益比、淨值比沒有就是 null
    "全部": 估值,
}, 精簡=True)
