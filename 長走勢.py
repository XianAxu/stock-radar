# 個股走勢圖「6 個月／1 年」用的長資料：每檔股票一個小檔案，按了按鈕才下載那一檔
#   為什麼不跟 data-chart.js 放一起：data-chart.js 60 天就 2.7 MB，拉長到一年會變好幾倍，打開總覽會變慢
#   分成每檔一個檔案，看哪一檔就只下載那一檔（幾 KB）
#
# 放收盤價、成交張數、開高低（K 線用）、外資和投信買賣超（融資的紀錄沒有存一年那麼久，所以沒放）
# ETF 也有：讀 ETF.py 存的 history/ETF行情（日期跟個股一樣，用同一份 dates.json）
# 每週六跑一次就好（weekly.yml）：網頁上會把這裡的舊資料，接上 data-chart.js 每天更新的最近 60 天
#   所以這裡就算晚幾天也不會缺；每天跑的話，上千個檔案天天都變，GitHub 上的紀錄會長得很快
#
# 產生：
#   chart-long/dates.json   ＝ ["2025-12-08", ...]（由舊到新的交易日，所有股票共用）
#   chart-long/{代號}.json   ＝ [收盤們, 張數們, 開們, 高們, 低們, 外資們, 投信們]（跟 dates.json 一天對一格；那天沒交易是 null）
# 資料夾名稱用英文：這些檔案會被網頁直接下載，網址裡沒有中文比較保險
import json
import os

from 證交所 import 讀紀錄, 紀錄日期們

天數 = 300          # 「1 年」按鈕要 250 天，多存 50 天讓年線（240 日均線）在最近約 60 天算得出來（history/行情 也只留 300 天）
資料夾 = "chart-long"


def 存json(路徑, 資料):
    with open(路徑, "w", encoding="utf-8", newline="\n") as 檔案:
        json.dump(資料, 檔案, ensure_ascii=False, separators=(",", ":"))


日期們 = 紀錄日期們("行情")[-天數:]
每日行情 = [{**讀紀錄("行情", d), **讀紀錄("ETF行情", d)} for d in 日期們]   # 個股、ETF 併在一起
每日法人 = [{**讀紀錄("法人", d), **讀紀錄("ETF法人", d)} for d in 日期們]   # {代號: [外資, 投信, 自營商, 合計]}（張）；沒有那天就是 {}
# 最近 20 個交易日有成交過的才留：只看最新一天的話，冷門股剛好那天沒成交就會被當成下市、整個檔案刪掉
#   （2026-12-24 發現：12/23 有 40 檔這樣被刪）
代號們 = sorted({代號 for 當天 in 每日行情[-20:] for 代號 in 當天})

os.makedirs(資料夾, exist_ok=True)
存json(os.path.join(資料夾, "dates.json"), [f"{d:%Y-%m-%d}" for d in 日期們])
for 代號 in 代號們:
    # 第幾個：0 收盤、1 張數、2 開盤、3 最高、4 最低（很舊的紀錄沒有開高低，就是 null）
    數列 = [[當天[代號][k] if 代號 in 當天 and len(當天[代號]) > k else None for 當天 in 每日行情] for k in range(5)]
    # 第 5 外資、第 6 投信（網頁 chart.js 的 走勢接長 用）
    數列 += [[當天[代號][k] if 代號 in 當天 else None for 當天 in 每日法人] for k in range(2)]
    存json(os.path.join(資料夾, f"{代號}.json"), 數列)

# 已經下市、改名換代號的股票：刪掉它的舊檔案，資料夾才不會越來越大
要留 = {f"{代號}.json" for 代號 in 代號們} | {"dates.json"}
刪掉 = [f for f in os.listdir(資料夾) if f.endswith(".json") and f not in 要留]
for f in 刪掉:
    os.remove(os.path.join(資料夾, f))

print(f"長走勢：{日期們[0]} ～ {日期們[-1]}，共 {len(日期們)} 個交易日，{len(代號們)} 檔股票（含 ETF）"
      f"{f'，刪掉 {len(刪掉)} 個舊檔' if 刪掉 else ''}")
