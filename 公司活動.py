# 公司活動：庫藏股（公司買回自家股票）、法人說明會（公司向法人報告營運）
#   資料來自舊版公開資訊觀測站（證交所.py 的 抓庫藏股、抓法說會）
#   庫藏股：留「預定買回期間」還沒結束、或結束不到 30 天的；法說會：留 14 天前到下個月底的（檔案才不會太大）
from datetime import date, datetime, timedelta

from 證交所 import 抓庫藏股, 抓法說會, 存成網頁資料, 台灣時區

今天 = datetime.now(台灣時區).date()
最早 = f"{今天 - timedelta(days=30):%Y-%m-%d}"
法說最早 = f"{今天 - timedelta(days=14):%Y-%m-%d}"

# 法說會：上個月、這個月、下個月
月們 = []
for 位移 in (-1, 0, 1):
    月 = 今天.month + 位移
    年 = 今天.year + (月 - 1) // 12
    月們.append((年, (月 - 1) % 12 + 1))
法說會 = {}
for 年, 月 in 月們:
    for 代號, 日期, 時間, 地點, 摘要 in 抓法說會(年, 月):
        if 日期 >= 法說最早:
            法說會.setdefault(代號, set()).add((日期, 時間, 地點[:30], 摘要[:60]))
法說會 = {代號: sorted(map(list, 筆們), reverse=True) for 代號, 筆們 in sorted(法說會.items())}

# 庫藏股：董事會最近 5 個月內決議的（預定買回期間最長 2 個月）
庫藏股 = {}
for 代號, 決議, 目的, 預定股, 低, 高, 起, 迄, 完畢, 已買股 in 抓庫藏股(今天 - timedelta(days=150), 今天):
    if 迄 >= 最早 or 完畢 != "Y":
        庫藏股.setdefault(代號, []).append(
            [決議, 目的, round(預定股 / 1000), 低, 高, 起, 迄, 完畢, round(已買股 / 1000) if 已買股 is not None else None])
庫藏股 = {代號: sorted(筆們, reverse=True) for 代號, 筆們 in sorted(庫藏股.items())}

今天字 = f"{今天:%Y-%m-%d}"
print(f"法說會：{len(法說會)} 家（今天以後 {sum(any(x[0] >= 今天字 for x in v) for v in 法說會.values())} 家）")
print(f"庫藏股：{len(庫藏股)} 家（還在買 {sum(any(x[5] <= 今天字 <= x[6] and x[7] != 'Y' for x in v) for v in 庫藏股.values())} 家）")

存成網頁資料("data-events.js", "公司活動資料", {
    "日期": 今天字,
    # {代號: [[日期, 時間, 地點, 摘要], ...]}，新的在前
    "法說會": 法說會,
    # {代號: [[董事會決議日, 目的（1 轉讓員工／2 股權轉換／3 維護股東權益）, 預定買回張數, 價格下限, 價格上限, 期間起, 期間迄, 執行完畢 Y/N, 已買回張數（還在買是 null）], ...]}
    "庫藏股": 庫藏股,
}, 精簡=True)
