# 大戶持股：用集保結算所每週公布的「股權分散表」，看大戶、中實戶、散戶的持股比例和變化
import csv
import io
import json
import os
import urllib.request

from 證交所 import 要資料, 是個股, 存成網頁資料

紀錄資料夾 = os.path.join("history", "大戶持股")   # 每週存一份，下週才能比較變化

# 集保把持股張數分成 15 級（第 16 級是調整、第 17 級是合計），這裡把它們歸成三群
千張大戶級距 = {15}                          # 1,000 張以上
散戶級距 = {1, 2, 3, 4, 5, 6, 7, 8}          # 50 張以下；剩下的 9～14 級（50～1,000 張）就是中實戶
合計級距 = 17

# 1. 上市公司名單：只看上市個股，順便拿股票名稱
上市公司 = {
    c["公司代號"].strip(): c["公司簡稱"].strip()
    for c in 要資料("https://openapi.twse.com.tw/v1/opendata/t187ap03_L")
    if 是個股(c["公司代號"].strip()) and c["產業別"] != "91"   # 91 是存託憑證（DR），不算一般個股
}

# 2. 下載集保的股權分散表（CSV 格式，一列 = 一檔股票的一個級距）
請求 = urllib.request.Request("https://opendata.tdcc.com.tw/getOD.ashx?id=1-5", headers={"User-Agent": "Mozilla/5.0"})
文字 = urllib.request.urlopen(請求).read().decode("utf-8-sig")
列們 = list(csv.reader(io.StringIO(文字)))[1:]   # 第一列是標題，跳過

# 3. 把同一檔股票的每個級距整理起來
各股 = {}
資料日期 = 列們[0][0]
for 日期, 代號, 級距, 人數, 股數, _ in 列們:
    代號 = 代號.strip()
    if 代號 not in 上市公司:
        continue
    級距, 人數, 股數 = int(級距), int(人數), int(股數)
    s = 各股.setdefault(代號, {"級距股數": [0] * 15, "總股數": 0, "人數": 0})
    if 1 <= 級距 <= 15:
        s["級距股數"][級距 - 1] = 股數
    if 級距 == 合計級距:
        s["總股數"] = 股數
        s["人數"] = 人數

本週 = {}
for 代號, s in 各股.items():
    總 = s["總股數"]
    if 總 == 0:
        continue
    級距比例 = [round(股數 / 總 * 100, 2) for 股數 in s["級距股數"]]
    千張 = sum(s["級距股數"][i - 1] for i in 千張大戶級距) / 總 * 100
    散戶 = sum(s["級距股數"][i - 1] for i in 散戶級距) / 總 * 100
    本週[代號] = {
        "千張": round(千張, 2),
        "散戶": round(散戶, 2),
        "中實": round(100 - 千張 - 散戶, 2),
        "人數": s["人數"],
        "級距": 級距比例,
    }

# 4. 把這週的結果存進紀錄資料夾（不存級距，檔案比較小），再找出上一週的紀錄
os.makedirs(紀錄資料夾, exist_ok=True)
with open(os.path.join(紀錄資料夾, f"{資料日期}.json"), "w", encoding="utf-8") as 檔案:
    紀錄 = {代號: {k: v for k, v in 本.items() if k != "級距"} for 代號, 本 in 本週.items()}
    json.dump(紀錄, 檔案, ensure_ascii=False, separators=(",", ":"))

過去紀錄 = sorted(f for f in os.listdir(紀錄資料夾) if f.endswith(".json") and f[:8] < 資料日期)
上週 = {}
上週日期 = None
if 過去紀錄:
    上週日期 = 過去紀錄[-1][:8]
    with open(os.path.join(紀錄資料夾, 過去紀錄[-1]), encoding="utf-8") as 檔案:
        上週 = json.load(檔案)

# 5. 每檔股票都存起來，排行交給網頁去排（網頁也要能查任何一檔股票）
股票們 = []
for 代號, 本 in 本週.items():
    股票 = {"代號": 代號, "名稱": 上市公司[代號], **本}
    if 代號 in 上週:
        上 = 上週[代號]
        股票["千張變化"] = round(本["千張"] - 上["千張"], 2)
        股票["散戶變化"] = round(本["散戶"] - 上["散戶"], 2)
        股票["人數變化"] = round((本["人數"] / 上["人數"] - 1) * 100, 2) if 上["人數"] else 0
    股票們.append(股票)

# 6. 印出千張大戶比例最高的幾檔看看
def 轉日期(文字):
    return f"{文字[:4]}-{文字[4:6]}-{文字[6:]}" if 文字 else None

print(f"大戶持股（{轉日期(資料日期)}），共 {len(股票們)} 檔，比較對象：{轉日期(上週日期) or '無（第一週）'}")
for s in sorted(股票們, key=lambda s: s["千張"], reverse=True)[:5]:
    print(f"  {s['代號']} {s['名稱']:<8} 大戶 {s['千張']:>6.2f}%  中實 {s['中實']:>6.2f}%  散戶 {s['散戶']:>6.2f}%")

存成網頁資料("data-holders.js", "大戶資料", {
    "日期": 轉日期(資料日期),
    "上週日期": 轉日期(上週日期),
    "股票": 股票們,
}, 精簡=True)
