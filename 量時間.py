# 量時間：量證交所、櫃買中心、期交所每種盤後資料「當天幾點才查得到」
#   目的：決定每天最早幾點可以跑更新（量完的結果：傍晚 17:50、晚上 21:30）
#   做法：從現在開始，每 10 分鐘問一次每個來源「有沒有今天的資料」，第一次有的時間記下來；
#         全部都有、或過了 23:00 就結束。已經有的來源不再問，對交易所比較客氣
#   紀錄：量時間/紀錄.csv（日期, 資料, 第一次查到的時間），跑幾天後執行 python 量時間.py 報告 看整理
#   只在本機跑、只讀資料，不會改到網站；週末直接結束
# 用法：交易日下午 2 點前執行 python 量時間.py，讓它開著到晚上（電腦不能睡著）
import csv
import json
import os
import ssl
import sys
import time
import urllib.parse
import urllib.request
from collections import defaultdict
from datetime import datetime, timedelta

from 證交所 import 台灣時區

間隔分鐘 = 10
結束時間 = "23:00"
紀錄檔 = os.path.join("量時間", "紀錄.csv")


def 現在():
    return datetime.now(台灣時區)


# python 量時間.py 測試 2026-12-15 ：每個來源只問一次、不記錄，用來檢查會不會誤判（例如問明天應該全部「還沒」）
測試 = len(sys.argv) > 1 and sys.argv[1] == "測試"
今天 = datetime.strptime(sys.argv[2], "%Y-%m-%d").date() if 測試 and len(sys.argv) > 2 else 現在().date()
西元 = f"{今天:%Y%m%d}"
櫃買 = f"{今天:%Y/%m/%d}"
民國 = f"{今天.year - 1911}/{今天:%m/%d}"


# Python 3.13 以後預設用「嚴格模式」檢查憑證，證交所、櫃買的憑證少了 Subject Key Identifier 會被擋
# （2026-12-15 排程用 3.14 跑，證交所、櫃買整天都問不到）。這裡關掉嚴格模式：還是會檢查憑證可不可信，跟 3.12 一樣
憑證設定 = ssl.create_default_context()
憑證設定.verify_flags &= ~ssl.VERIFY_X509_STRICT


def 要(網址, 表單=None):
    """回傳文字；表單有值就用 POST（期交所）"""
    資料 = urllib.parse.urlencode(表單).encode() if 表單 else None
    請求 = urllib.request.Request(網址, data=資料, headers={"User-Agent": "Mozilla/5.0"})
    原始 = urllib.request.urlopen(請求, timeout=60, context=憑證設定).read()
    try:
        return 原始.decode("utf-8")
    except UnicodeDecodeError:
        return 原始.decode("cp950", errors="replace")


def 證交所有(網址):
    """證交所 rwd：stat 是 OK、有資料、日期是今天"""
    d = json.loads(要(網址))
    if d.get("stat") != "OK" or d.get("date", 西元) != 西元:
        return False
    return bool(d.get("data")) or any(t.get("data") for t in d.get("tables") or [])


def 櫃買有(網址):
    """櫃買 www：stat 是 ok、第一張表有資料、日期是今天（櫃買沒資料時也回 ok，只是表是空的）"""
    d = json.loads(要(網址))
    if (d.get("stat") or "").lower() != "ok" or d.get("date", 西元) != 西元:
        return False
    return any(t.get("data") for t in d.get("tables") or [])


def 期交所有(網址, 其他=None):
    """期交所 CSV：起訖都設今天，還沒公布會回一頁錯誤網頁"""
    文字 = 要(網址, {"queryStartDate": 櫃買, "queryEndDate": 櫃買, **(其他 or {})})
    return not 文字.lstrip().startswith("<") and 櫃買 in 文字


# 名稱 → 怎麼檢查；名稱前面的字是對應的程式，方便之後決定排程
來源們 = {
    "上市行情": lambda: 證交所有(f"https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX?date={西元}&type=ALLBUT0999&response=json"),
    "上櫃行情": lambda: 櫃買有(f"https://www.tpex.org.tw/www/zh-tw/afterTrading/dailyQuotes?date={櫃買}&type=EW&response=json"),
    "上市法人": lambda: 證交所有(f"https://www.twse.com.tw/rwd/zh/fund/T86?date={西元}&selectType=ALLBUT0999&response=json"),
    "上櫃法人": lambda: 櫃買有(f"https://www.tpex.org.tw/www/zh-tw/insti/dailyTrade?type=Daily&sect=EW&date={櫃買}&response=json"),
    "加權指數": lambda: 民國 in 要(f"https://www.twse.com.tw/rwd/zh/afterTrading/FMTQIK?date={西元}&response=json"),
    "櫃買指數": lambda: 民國 in 要(f"https://www.tpex.org.tw/www/zh-tw/afterTrading/tradingIndex?date={櫃買}&response=json"),
    "上市估值": lambda: 證交所有(f"https://www.twse.com.tw/rwd/zh/afterTrading/BWIBBU_d?date={西元}&selectType=ALL&response=json"),
    "上櫃估值": lambda: 櫃買有(f"https://www.tpex.org.tw/www/zh-tw/afterTrading/peQryDate?date={櫃買}&response=json"),
    "期貨法人": lambda: 期交所有("https://www.taifex.com.tw/cht/3/futContractsDateDown", {"commodityId": "TXF"}),
    "選擇權PC比": lambda: 期交所有("https://www.taifex.com.tw/cht/3/pcRatioDown"),
    "匯率": lambda: 期交所有("https://www.taifex.com.tw/cht/3/dailyFXRateDown"),
    "上市當沖": lambda: 證交所有(f"https://www.twse.com.tw/rwd/zh/dayTrading/TWTB4U?date={西元}&selectType=All&response=json"),
    "上櫃當沖": lambda: 櫃買有(f"https://www.tpex.org.tw/www/zh-tw/intraday/stat?type=Daily&date={櫃買}&response=json"),
    "上市外資持股": lambda: 證交所有(f"https://www.twse.com.tw/rwd/zh/fund/MI_QFIIS?date={西元}&selectType=ALLBUT0999&response=json"),
    "上櫃外資持股": lambda: 櫃買有(f"https://www.tpex.org.tw/www/zh-tw/insti/qfii?date={櫃買}&response=json"),
    "上市融資": lambda: 證交所有(f"https://www.twse.com.tw/rwd/zh/marginTrading/MI_MARGN?date={西元}&selectType=STOCK&response=json"),
    "上櫃融資": lambda: 櫃買有(f"https://www.tpex.org.tw/www/zh-tw/margin/balance?date={櫃買}&response=json"),
    "上市借券": lambda: 證交所有(f"https://www.twse.com.tw/rwd/zh/marginTrading/TWT93U?date={西元}&response=json"),
    "上櫃借券": lambda: 櫃買有(f"https://www.tpex.org.tw/www/zh-tw/margin/sbl?date={櫃買}&response=json"),
}


def 讀紀錄():
    if not os.path.exists(紀錄檔):
        return []
    with open(紀錄檔, encoding="utf-8", newline="") as 檔案:
        return list(csv.reader(檔案))[1:]


def 記(名稱, 時間):
    新檔 = not os.path.exists(紀錄檔)
    os.makedirs("量時間", exist_ok=True)
    with open(紀錄檔, "a", encoding="utf-8", newline="\n") as 檔案:
        寫 = csv.writer(檔案, lineterminator="\n")
        if 新檔:
            寫.writerow(["日期", "資料", "第一次查到"])
        寫.writerow([f"{今天}", 名稱, 時間])


def 報告():
    """把每天的紀錄整理成：每種資料最早、最晚幾點查得到"""
    每種 = defaultdict(dict)
    for 日期, 名稱, 時間 in 讀紀錄():
        每種[名稱][日期] = 時間
    日期們 = sorted({d for v in 每種.values() for d in v})
    print(f"共 {len(日期們)} 天：{', '.join(日期們)}\n")
    print(f"{'資料':<8}  最晚    最早    每天")
    for 名稱 in 來源們:
        時間們 = 每種.get(名稱, {})
        if not 時間們:
            print(f"{名稱:<8}  （還沒查到過）")
            continue
        print(f"{名稱:<8}  {max(時間們.values())}  {min(時間們.values())}  " + " ".join(時間們.get(d, "--:--") for d in 日期們))
    print("\n「最晚」那一欄最重要：排程要排在最晚那天之後，才不會遇到還沒公布的情況")


if len(sys.argv) > 1 and sys.argv[1] == "報告":
    報告()
    sys.exit()

if 測試:
    for 名稱, 檢查 in 來源們.items():
        try:
            print(f"{名稱}：{'有' if 檢查() else '還沒'}")
        except Exception as 錯誤:
            print(f"{名稱}：問不到（{錯誤}）")
        time.sleep(3)
    sys.exit()

if 今天.weekday() >= 5:
    sys.exit("今天是週末，不用量")

已有 = {名稱 for 日期, 名稱, _ in 讀紀錄() if 日期 == f"{今天}"}   # 今天重跑時，已經記過的不再問
print(f"{今天} 開始量，每 {間隔分鐘} 分鐘問一次，到 {結束時間} 結束（Ctrl+C 可以中斷，記過的不會不見）")
# 第一輪就查到的資料，是「程式開始前就公布了」，不知道真正幾點出來，所以不記時間
# （例如電腦睡著或沒網路，排程晚上才補跑；2026-12-17 就是 18:03 才開始）。
# 問不到（沒網路、連線失敗）的那幾輪不算第一輪，要等真的問到過才算
第一輪 = True
# 斷網或電腦睡著一段時間後，資料可能是那段時間就出來了，記「網路回來的時間」會太晚、不準。
# 所以離上一次真的問到超過「間隔＋5 分鐘」，這一輪查到的也不記時間（2026-12-21 19:36～22:26 斷網）
上次問到 = None
while True:
    這輪開始 = 現在()
    時間 = f"{這輪開始:%H:%M}"
    中斷過 = 上次問到 is not None and 這輪開始 - 上次問到 > timedelta(minutes=間隔分鐘 + 5)
    if 中斷過:
        print(f"  {時間} 上次問到是 {上次問到:%H:%M}（中間斷網或睡著），這輪查到的不記時間")
    問到 = False
    for 名稱, 檢查 in 來源們.items():
        if 名稱 in 已有:
            continue
        try:
            有 = 檢查()
            問到 = True
        except Exception as 錯誤:   # 連線失敗之類的，下一輪再問
            print(f"  {時間} {名稱}：問不到（{錯誤}）")
            有 = False
        if 有:
            已有.add(名稱)
            if 第一輪:
                print(f"  {時間} {名稱} 開始前就有了（不記時間）")
            elif 中斷過:
                print(f"  {時間} {名稱} 有了，但中間斷過，不知道真正幾點出來（不記時間）")
            else:
                記(名稱, 時間)
                print(f"  {時間} {名稱} 有了")
        time.sleep(3)   # 每個請求間隔 3 秒，避免被交易所擋
    if 問到:
        第一輪 = False
        上次問到 = 這輪開始
    還沒 = [n for n in 來源們 if n not in 已有]
    if not 還沒:
        print("全部都查到了")
        break
    if f"{現在():%H:%M}" >= 結束時間:
        print(f"到 {結束時間} 了，還沒查到：{'、'.join(還沒)}（今天可能休市，或這些資料今天沒公布）")
        break
    print(f"{時間} 還沒有：{'、'.join(還沒)}")
    time.sleep(間隔分鐘 * 60)
