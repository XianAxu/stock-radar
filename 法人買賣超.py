# 抓證交所「三大法人買賣超」資料，分別印出外資、投信、自營商、合計的買超前 10 名
import json
import urllib.request
from datetime import datetime, timedelta, timezone

# 1. 決定要抓哪一天：從今天開始往前找，遇到假日或還沒公布就再往前一天
#    用台灣時間算「今天」，因為之後自動更新會在國外的 GitHub 主機上執行
台灣時區 = timezone(timedelta(hours=8))   # 台灣是 UTC+8，沒有日光節約時間
day = datetime.now(台灣時區).date()
for _ in range(10):
    網址 = f"https://www.twse.com.tw/rwd/zh/fund/T86?date={day:%Y%m%d}&selectType=ALLBUT0999&response=json"

    # 2. 向證交所要資料
    請求 = urllib.request.Request(網址, headers={"User-Agent": "Mozilla/5.0"})
    資料 = json.loads(urllib.request.urlopen(請求).read())

    if 資料.get("stat") == "OK":   # 有資料就停下來
        break
    day -= timedelta(days=1)       # 沒資料就往前一天

# 3. 整理資料：每一列是一檔股票
欄位 = 資料["fields"]
代號欄 = 欄位.index("證券代號")
名稱欄 = 欄位.index("證券名稱")

# 要看的法人：左邊是我們取的簡稱，右邊是證交所資料裡的欄位名稱
法人欄位 = {
    "外資": "外陸資買賣超股數(不含外資自營商)",
    "投信": "投信買賣超股數",
    "自營商": "自營商買賣超股數",
    "合計": "三大法人買賣超股數",
}


def 轉張數(文字):
    """把 "29,918,000" 這種股數文字換成張數（1 張 = 1000 股）"""
    return int(文字.replace(",", "")) // 1000


股票們 = []
for 列 in 資料["data"]:
    代號 = 列[代號欄].strip()
    if len(代號) != 4 or not 代號.isdigit() or 代號.startswith("00"):   # 只留 4 位數字的個股，跳過 ETF
        continue

    股票 = {"代號": 代號, "名稱": 列[名稱欄].strip()}
    for 簡稱, 欄名 in 法人欄位.items():
        股票[簡稱] = 轉張數(列[欄位.index(欄名)])
    股票們.append(股票)


# 4. 印出排行：同一段程式，換一個法人就能重複用
def 印出排行(法人,買或賣="買超",名次數=10):
    排好 = sorted(股票們, key=lambda s: s[法人], reverse=(買或賣 == "買超"))
    print(f"\n【{法人}】{買或賣}前 {名次數} 名（{day:%Y-%m-%d}）")
    for 名次, s in enumerate(排好[:名次數], start=1):
        print(f"{名次:>2}. {s['代號']} {s['名稱']:<8} {s[法人]:>10,} 張")


for 法人 in 法人欄位:
    印出排行(法人)
    印出排行(法人, "賣超")


# 5. 存成網頁要用的資料檔 data.js
#    每個法人存買超、賣超各前 20 名，網頁打開時會讀這個檔案
網頁資料 = {"日期": f"{day:%Y-%m-%d}", "排行": {}}
for 法人 in 法人欄位:
    由大到小 = sorted(股票們, key=lambda s: s[法人], reverse=True)
    網頁資料["排行"][法人] = {
        "買超": [s for s in 由大到小[:20] if s[法人] > 0],
        "賣超": [s for s in 由大到小[::-1][:20] if s[法人] < 0],
    }

# 每檔個股的四個數字也都存起來，給「個股總覽」用：[外資, 投信, 自營商, 合計]
網頁資料["全部"] = {s["代號"]: [s[法人] for 法人 in 法人欄位] for s in 股票們}

with open("data.js", "w", encoding="utf-8", newline="\n") as 檔案:   # 統一用 \n 換行
    檔案.write("const 雷達資料 = ")
    json.dump(網頁資料, 檔案, ensure_ascii=False, separators=(",", ":"))   # 資料變多了，用精簡格式
    檔案.write(";\n")
print("\n已更新 data.js，打開 index.html 就能看到網頁")