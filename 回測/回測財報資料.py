# 回測財報資料：抓 2013 年第 1 季起每一季的毛利率、營益率、稅後純益率、EPS，存在 backtest/財報/（.gitignore，不上傳）
#   來源跟 財報趨勢.py 一樣（舊版公開資訊觀測站的彙總表），存的格式也一樣：
#   {代號: [營收百萬, 毛利率%, 營益率%, 稅後純益率%, EPS]}，都是「今年累計到這一季」，要單季得自己減上一季
#   2013 年起才有（那年開始用 IFRS，表格格式不同）；金融業不在營益分析表裡
# 回測要注意：
#   1. 季報公布後才能用：第 1 季 5/15、第 2 季 8/14、第 3 季 11/14、年報隔年 3/31，提早用等於偷看未來
#   2. 觀測站給的是「現在」的數字，公司後來更正過的話，會跟當時看到的不一樣
# 可以中斷：抓過的會跳過；最近 2 季每次重抓（還有公司陸續申報、更正）
# 執行：python 回測/回測財報資料.py
import json
import os
import sys
import time
from datetime import datetime

根目錄 = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(根目錄)
sys.path.insert(0, 根目錄)

from 證交所 import 抓營益分析, 抓季EPS, 台灣時區

資料夾 = os.path.join("backtest", "財報")
os.makedirs(資料夾, exist_ok=True)

今天 = datetime.now(台灣時區).date()
季們 = [(年, 季) for 年 in range(2013, 今天.year + 1) for 季 in (1, 2, 3, 4) if (年, 季 * 3) < (今天.year, 今天.month)]
沒抓到 = []
for k, (年, 季) in enumerate(季們):
    路徑 = os.path.join(資料夾, f"{年}Q{季}.json")
    if os.path.exists(路徑) and k < len(季們) - 2:
        continue
    try:
        營益們 = 抓營益分析(年, 季)
        eps = 抓季EPS(年, 季) if len(營益們) >= 500 else {}
    except Exception as 錯誤:
        print(f"{年}Q{季} 失敗（{錯誤}）", flush=True)
        沒抓到.append(f"{年}Q{季}")
        time.sleep(60)
        continue
    # 還沒公布，或只拿到一部分：不存，免得回測少算公司
    #   只看總家數擋不住「上市整頁沒拿到」（2015Q4 發生過，750 家沒有 EPS），所以再看有幾家對不到 EPS（正常不到 10 家）
    沒EPS = sum(eps.get(代號) is None for 代號 in 營益們)
    if len(營益們) < 500 or 沒EPS > len(營益們) * 0.05:
        print(f"{年}Q{季} 沒存：營益分析 {len(營益們)} 家、其中 {沒EPS} 家沒有 EPS", flush=True)
        沒抓到.append(f"{年}Q{季}")
        continue
    資料 = {代號: [營收, 毛利, 營益, 稅後, eps.get(代號)] for 代號, (營收, 毛利, 營益, _, 稅後) in 營益們.items()}
    with open(路徑 + ".tmp", "w", encoding="utf-8", newline="\n") as 檔案:   # 先寫暫時檔再改名：中斷時不會留下半個檔
        json.dump(資料, 檔案, ensure_ascii=False, separators=(",", ":"))
    os.replace(路徑 + ".tmp", 路徑)
    print(f"{年}Q{季}：{len(資料)} 家", flush=True)
print(f"完成，共 {len(季們)} 季；沒抓到：{'、'.join(沒抓到) or '沒有'}")
