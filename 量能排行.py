# 抓證交所「每日收盤行情」，算出強勢（漲幅）、弱勢（跌幅）、量增三種排行
import json
import time
import urllib.request
from datetime import datetime, timedelta, timezone

# ===== 可以自己調整的設定 =====
最少張數 = 1000    # 今天成交量少於這個張數的股票不列入排行，避免冷門股干擾
均量天數 = 5       # 量增倍數 = 今天成交量 ÷ 前幾天的平均成交量
名次數 = 20        # 每個排行存幾名

台灣時區 = timezone(timedelta(hours=8))


def 轉數字(文字):
    """把 "2,260.00" 這種文字換成數字；沒有成交的 "--" 會回傳 None"""
    文字 = 文字.replace(",", "").strip()
    try:
        return float(文字)
    except ValueError:
        return None


def 抓行情(day):
    """抓某一天所有個股的收盤行情；那天沒開盤就回傳 None"""
    網址 = f"https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX?date={day:%Y%m%d}&type=ALLBUT0999&response=json"
    請求 = urllib.request.Request(網址, headers={"User-Agent": "Mozilla/5.0"})
    資料 = json.loads(urllib.request.urlopen(請求).read())
    if 資料.get("stat") != "OK":
        return None

    # 回傳的資料裡有好幾張表，找出標題有「每日收盤行情」的那一張
    表 = next(t for t in 資料["tables"] if "每日收盤行情" in (t.get("title") or ""))
    欄 = {名稱: i for i, 名稱 in enumerate(表["fields"])}

    行情 = {}
    for 列 in 表["data"]:
        代號 = 列[欄["證券代號"]].strip()
        if len(代號) != 4 or not 代號.isdigit() or 代號.startswith("00"):   # 跟法人排行一樣，只看個股
            continue

        收盤 = 轉數字(列[欄["收盤價"]])
        價差 = 轉數字(列[欄["漲跌價差"]]) or 0
        if 收盤 is None:   # 今天沒有成交
            continue

        # 漲跌欄長得像 <p style= color:red>+</p>，看裡面是 + 還是 - 決定正負
        符號欄 = 列[欄["漲跌(+/-)"]]
        漲跌 = 價差 if "+" in 符號欄 else -價差 if "-" in 符號欄 else 0
        昨收 = 收盤 - 漲跌

        行情[代號] = {
            "代號": 代號,
            "名稱": 列[欄["證券名稱"]].strip(),
            "收盤": 收盤,
            "漲跌": round(漲跌, 2),
            "漲幅": round(漲跌 / 昨收 * 100, 2) if 昨收 > 0 else 0,
            "張數": int(轉數字(列[欄["成交股數"]]) or 0) // 1000,
        }
    return 行情


# 1. 從今天往前找，收集「今天 + 前 5 個交易日」的行情
每日行情 = []   # 最新的一天排最前面
day = datetime.now(台灣時區).date()
for _ in range(20):
    if day.weekday() < 5:   # 週六日不用問，一定沒開盤
        行情 = 抓行情(day)
        if 行情:
            每日行情.append((day, 行情))
            if len(每日行情) == 均量天數 + 1:
                break
        time.sleep(2)   # 每次問完休息 2 秒，不要太頻繁打擾證交所
    day -= timedelta(days=1)

今天日期, 今天 = 每日行情[0]
過去幾天 = [行情 for _, 行情 in 每日行情[1:]]

# 2. 算每檔股票的均量和量增倍數
股票們 = []
for 代號, 股票 in 今天.items():
    if 股票["張數"] < 最少張數:
        continue
    過去張數 = [行情[代號]["張數"] for 行情 in 過去幾天 if 代號 in 行情]
    均量 = sum(過去張數) // len(過去張數) if 過去張數 else 0
    股票["均量"] = 均量
    股票["倍數"] = round(股票["張數"] / 均量, 2) if 均量 > 0 else 0
    股票們.append(股票)

# 3. 排出三種排行
強勢 = sorted(股票們, key=lambda s: s["漲幅"], reverse=True)
弱勢 = sorted(股票們, key=lambda s: s["漲幅"])
量增 = sorted(股票們, key=lambda s: s["倍數"], reverse=True)

排行 = {
    "強勢": [s for s in 強勢[:名次數] if s["漲幅"] > 0],
    "弱勢": [s for s in 弱勢[:名次數] if s["漲幅"] < 0],
    "量增": 量增[:名次數],
}

# 4. 印出前 10 名看看
for 名稱, 清單 in 排行.items():
    print(f"\n【{名稱}】前 10 名（{今天日期:%Y-%m-%d}）")
    for 名次, s in enumerate(清單[:10], start=1):
        print(f"{名次:>2}. {s['代號']} {s['名稱']:<8} {s['漲幅']:>+7.2f}%  {s['張數']:>8,} 張  量增 {s['倍數']:.1f} 倍")

# 5. 存成網頁要用的資料檔 data-volume.js
網頁資料 = {
    "日期": f"{今天日期:%Y-%m-%d}",
    "條件": {"最少張數": 最少張數, "均量天數": 均量天數},
    "排行": 排行,
}
with open("data-volume.js", "w", encoding="utf-8") as 檔案:
    檔案.write("const 量能資料 = ")
    json.dump(網頁資料, 檔案, ensure_ascii=False, indent=1)
    檔案.write(";\n")
print("\n已更新 data-volume.js")
