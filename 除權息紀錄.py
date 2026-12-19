# 除權息紀錄（上市＋上櫃，個股＋ETF）：過去一年「已經除過」的每一次除權、除息
#   除權息.py 抓的是「預告表」（接下來要除的），這裡抓的是「計算結果表」（已經除完的），兩份不一樣
#   給 定期定額.js 算「這段期間領到多少配息」用
#   證交所 TWT49U、櫃買 exDailyQ 都可以一次問一整年（跟 回測/回測除權息.py 一樣）；去年的存在 history/除權息紀錄/，每天只問今年的 2 次
# 每股價值用「權值＋息值」：除息就是現金股利；除權（配股票）換算成每股值多少錢
#   例：0056 2026/10/22 除息 1.72 元 → 前一天持有 1,000 股就領 1,720 元
# 產生 data-dividend-past.js（除權息紀錄資料）：{日期, 紀錄: {代號: [[除權息日, 每股價值, 類型（息／權／權息）], ...]}}
import os
import time
from datetime import date, datetime, timedelta

from 證交所 import 要資料, 轉數字, 西元日期, 是個股, 是ETF, 存成網頁資料, 台灣時區, 讀紀錄, 存紀錄, 紀錄日期們, 紀錄路徑

保留天數 = 400   # 走勢圖最長 1 年（250 個交易日），留多一點

今天 = datetime.now(台灣時區).date()
最早 = f"{今天 - timedelta(days=保留天數):%Y-%m-%d}"
紀錄 = {}


def 加(代號, 日期, 每股, 類型):
    代號, 類型 = 代號.strip(), 類型.strip()
    每股 = 轉數字(每股)
    if not (是個股(代號) or 是ETF(代號)) or not 每股 or 日期 < 最早:
        return
    紀錄.setdefault(代號, []).append([日期, round(每股, 6), 類型])


def 抓一年(年):
    """某一年上市＋上櫃所有已經除過的除權息：{"上市": [[代號, 日期, 每股價值, 類型], ...], "上櫃": [...]}（還沒過濾）"""
    結果 = {"上市": [], "上櫃": []}
    # 上市：資料日期 "115年10月22日"，「權值+息值」合在一欄
    上市 = 要資料(f"https://www.twse.com.tw/rwd/zh/exRight/TWT49U?startDate={年}0101&endDate={年}1231&response=json")
    欄 = {名稱: k for k, 名稱 in enumerate(上市.get("fields") or [])}
    for 列 in 上市.get("data") or []:
        結果["上市"].append([列[欄["股票代號"]], 西元日期(列[欄["資料日期"]]), 列[欄["權值+息值"]], 列[欄["權/息"]]])
    time.sleep(3)
    # 上櫃：除權息日期 "115/10/01"
    上櫃 = 要資料(f"https://www.tpex.org.tw/www/zh-tw/bulletin/exDailyQ?startDate={年}/01/01&endDate={年}/12/31&response=json")
    表 = (上櫃.get("tables") or [{}])[0]
    欄 = {名稱: k for k, 名稱 in enumerate(表.get("fields") or [])}
    for 列 in 表.get("data") or []:
        結果["上櫃"].append([列[欄["代號"]], 西元日期(列[欄["除權息日期"]]), 列[欄["權值+息值"]], 列[欄["權/息"]]])
    time.sleep(3)
    return 結果


# 去年的除權息已經全部除完、不會再變：第一次抓到就存在 history/除權息紀錄/（檔名＝那年 1 月 1 日），之後直接讀，
#   每天只要問今年的 2 次（以前每天把去年也重抓一遍，這支程式要 1～2 分鐘）
for 年 in sorted({今天.year - 1, 今天.year}):
    哪天 = date(年, 1, 1)
    這年 = 讀紀錄("除權息紀錄", 哪天) if 年 < 今天.year else {}
    if not 這年:
        這年 = 抓一年(年)
        if 年 < 今天.year and 這年["上市"] and 這年["上櫃"]:
            存紀錄("除權息紀錄", 哪天, 這年)
    for 列 in 這年["上市"] + 這年["上櫃"]:
        加(*列)
    print(f"{年} 年：上市 {len(這年['上市'])} 筆、上櫃 {len(這年['上櫃'])} 筆")

for 舊 in 紀錄日期們("除權息紀錄"):   # 前年以前的用不到了
    if 舊.year < 今天.year - 1:
        os.remove(紀錄路徑("除權息紀錄", 舊))

if not 紀錄:
    raise SystemExit("一筆除權息紀錄都沒有，可能是網址或格式改了，不存檔")

for 代號 in 紀錄:
    紀錄[代號] = sorted({tuple(x) for x in 紀錄[代號]})   # 兩年的表接在一起，用 set 去掉重複
    紀錄[代號] = [list(x) for x in 紀錄[代號]]

print(f"除權息紀錄：{len(紀錄)} 檔、{sum(len(v) for v in 紀錄.values())} 次（{最早} 以後）")
for 代號 in ("0056", "00878", "00919", "2330"):
    print(f"  {代號}：{紀錄.get(代號, [])[-4:]}")

存成網頁資料("data-dividend-past.js", "除權息紀錄資料", {
    "日期": f"{今天:%Y-%m-%d}",   # 哪一天抓的（健康檢查用）
    "紀錄": 紀錄,
}, 精簡=True)
