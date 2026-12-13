# 回測除權息：抓 2013 年起每一次除權、除息（上市＋上櫃），給 回測.py 把現金股利、股票股利「還原」進股價
#   以前回測沒有算股利：除息那天股價變低，被當成「跌了」，高殖利率的股票每年都少算 4～6%
#   還原的方法：除權息那天的報酬 ＝ 收盤價 ÷ 除權息參考價 − 1（參考價＝前一天收盤扣掉股利後的價格）
#   所以只要存「參考價 ÷ 前一天收盤」這個比例，回測時把那天的漲跌幅除以它就好
# 存在 backtest/除權息.json＝{代號: {"20140716": 比例, ...}}；比例小於 1，例如 0.96＝除息 4%
# 一次問一整年（證交所 TWT49U、櫃買 exDailyQ），只有 14 年×2 次，很快；不在自動更新裡，要手動執行
import json
import os
import sys

# 這支程式放在 回測/ 資料夾裡（2026-12 從專案最上層搬進來）：
#   backtest/、history/ 和 證交所.py 都在上一層（專案最上層），
#   所以先切到上一層、也讓 import 找得到上一層的檔案；不管從哪裡執行都一樣
根目錄 = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(根目錄)
sys.path.insert(0, 根目錄)
import time
from datetime import datetime

from 證交所 import 要資料, 轉數字, 西元日期, 是個股, 台灣時區

資料夾 = "backtest"
結果 = {}


def 加(代號, 日期, 前收, 參考價):
    代號 = 代號.strip()
    前收, 參考價 = 轉數字(前收), 轉數字(參考價)
    if not 是個股(代號) or not 前收 or not 參考價 or 參考價 >= 前收:
        return   # 參考價沒有比較低（例如只有現金增資、認購價比市價高）就不用還原
    結果.setdefault(代號, {})[日期.replace("-", "")] = round(參考價 / 前收, 6)


今年 = datetime.now(台灣時區).year
for 年 in range(2013, 今年 + 1):
    # 上市：資料日期 "103年01月16日"
    上市 = 要資料(f"https://www.twse.com.tw/rwd/zh/exRight/TWT49U?startDate={年}0101&endDate={年}1231&response=json")
    欄 = {名稱: k for k, 名稱 in enumerate(上市.get("fields") or [])}
    for 列 in 上市.get("data") or []:
        加(列[欄["股票代號"]], 西元日期(列[欄["資料日期"]]), 列[欄["除權息前收盤價"]], 列[欄["除權息參考價"]])
    time.sleep(3)
    # 上櫃：除權息日期 "103/01/08"
    上櫃 = 要資料(f"https://www.tpex.org.tw/www/zh-tw/bulletin/exDailyQ?startDate={年}/01/01&endDate={年}/12/31&response=json")
    表 = (上櫃.get("tables") or [{}])[0]
    欄 = {名稱: k for k, 名稱 in enumerate(表.get("fields") or [])}
    for 列 in 表.get("data") or []:
        加(列[欄["代號"]], 西元日期(列[欄["除權息日期"]]), 列[欄["除權息前收盤價"]], 列[欄["除權息參考價"]])
    print(f"{年} 年：上市 {len(上市.get('data') or [])} 筆、上櫃 {len(表.get('data') or [])} 筆")
    time.sleep(3)

with open(os.path.join(資料夾, "除權息.json"), "w", encoding="utf-8", newline="\n") as 檔案:
    json.dump(結果, 檔案, ensure_ascii=False, separators=(",", ":"))
print(f"\n已存成 {資料夾}/除權息.json：{len(結果)} 檔、{sum(len(v) for v in 結果.values())} 次除權息")
