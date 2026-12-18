# 美股指數：費城半導體、那斯達克、S&P 500、道瓊，最近約 1 年每天的開高低收＋成交量（放大走勢圖的 K 線用）
#   台灣、美國的官方網站都沒有免費又包含費半的資料，所以用 Yahoo 財經的走勢圖網址（不用申請金鑰）
#   它不是正式公開的服務，偶爾可能擋掉或改格式：update.yml 裡設 continue-on-error，失敗就沿用舊檔，健康檢查會亮燈
#   美股在台灣時間清晨 4～5 點收盤：us.yml 週二到週六 06:00 跑（週六早上＝美國週五收盤），update.yml 17:30 再跑一次當備用
#   首頁大盤卡片下面的「美股」小卡（美股.js）用這份資料
import urllib.parse
from datetime import datetime, timedelta, timezone

from 證交所 import 台灣時區, 要資料, 存成網頁資料

# 代號 → 網頁上顯示的名字；順序就是網頁上小卡的順序（費半跟台股關係最大，放第一個）
指數們 = {
    "^SOX": "費城半導體",
    "^IXIC": "那斯達克",
    "^GSPC": "S&P 500",
    "^DJI": "道瓊工業",
}
區間 = "1y"   # 抓近 1 年


def 抓一個指數(代號):
    """回傳 {日期字串: [開, 高, 低, 收, 成交量]}；日期用美國紐約當地的日期；費半的成交量 Yahoo 給 0，存 None"""
    網址 = f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(代號)}?range={區間}&interval=1d"
    結果 = 要資料(網址)["chart"]["result"][0]
    # 每個時間點是「秒數」，加上紐約跟世界標準時間的時差（夏令時間 -4 小時、冬令 -5 小時），換成紐約的日期
    紐約時區 = timezone(timedelta(seconds=結果["meta"]["gmtoffset"]))
    報價 = 結果["indicators"]["quote"][0]
    收盤們 = list(報價["close"])
    紐約現在 = datetime.now(紐約時區)
    # Yahoo 的日線常常「最後一天的收盤」是空的（開高低、量都有），要隔一兩天才補上；
    # 這時用 meta 裡的 regularMarketPrice（最新成交價）補，但只補「最後一筆」，
    # 而且那筆的日期要跟 regularMarketTime 同一天（才確定是同一天的價格），盤中的那筆下面還是會跳過
    meta = 結果["meta"]
    if 收盤們 and 收盤們[-1] is None and meta.get("regularMarketPrice") and meta.get("regularMarketTime"):
        最後一天 = datetime.fromtimestamp(結果["timestamp"][-1], 紐約時區).date()
        if datetime.fromtimestamp(meta["regularMarketTime"], 紐約時區).date() == 最後一天:
            收盤們[-1] = meta["regularMarketPrice"]
    每天 = {}
    for k, (秒, 收) in enumerate(zip(結果["timestamp"], 收盤們)):
        if 收 is None:
            continue   # 偶爾某天沒有數字，跳過
        日 = datetime.fromtimestamp(秒, 紐約時區)
        # 如果美股今天還在交易（還沒收盤），那一筆是盤中價，不要
        if 日.date() == 紐約現在.date() and 紐約現在.hour * 60 + 紐約現在.minute < 16 * 60 + 15:
            continue
        取 = lambda 名: round(報價[名][k], 2) if 報價.get(名) and 報價[名][k] is not None else None
        量 = 報價.get("volume") and 報價["volume"][k]
        每天[f"{日:%Y-%m-%d}"] = [取("open"), 取("high"), 取("low"), round(收, 2), 量 or None]
    if len(每天) < 20:
        raise RuntimeError(f"{代號} 只拿到 {len(每天)} 天的資料，可能 Yahoo 改格式了")
    return 每天


# 1. 每個指數都抓；用所有指數的日期聯集當作共同的日期，某個指數那天沒有就放 null
資料們 = {代號: 抓一個指數(代號) for 代號 in 指數們}
日期們 = sorted(set().union(*資料們.values()))

print(f"美股：{日期們[0]} ～ {日期們[-1]}，共 {len(日期們)} 個交易日")
for 代號, 名稱 in 指數們.items():
    值們 = [(資料們[代號].get(d) or [None] * 5)[3] for d in 日期們]
    漲跌 = 值們[-1] - 值們[-2]
    print(f"  {名稱} {值們[-1]:,.2f}（{漲跌:+,.2f} 點，{漲跌 / 值們[-2] * 100:+.2f}%）")

# 2. 存檔
#   日期 = 台灣這邊「抓的那天」（給健康檢查看有沒有每天更新；美國的假日跟台灣不一樣，不能用美股日期檢查）
#   美股日期 = 最新一筆美股收盤是美國哪一天
存成網頁資料("data-us.js", "美股資料", {
    "日期": f"{datetime.now(台灣時區):%Y-%m-%d}",
    "美股日期": 日期們[-1],
    "日期們": 日期們,
    "指數們": [
        {"代號": 代號, "名稱": 名稱, **{欄名: [(資料們[代號].get(d) or [None] * 5)[第幾] for d in 日期們]
                                         for 第幾, 欄名 in enumerate(["開們", "高們", "低們", "收盤們", "量們"])}}
        for 代號, 名稱 in 指數們.items()
    ],
}, 精簡=True)
