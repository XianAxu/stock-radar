# 消息名單：從今天收盤後的資料，挑出「值得查新聞」的股票（10 檔），給雲端排程的 AI 去查消息
#   不上網、不花 AI 額度：只讀其他程式產生的 data-xxx.js
#   挑選規則（每一類有上限，避免全部被同一種情況佔滿）：
#     大漲（漲幅 ≥ 7%）3 檔、大跌（跌幅 ≥ 7%）2 檔：成交金額大的優先
#     權值股（市值前 20 大）大漲大跌 ≥ 3%：2 檔
#     爆量（成交量是 5 日均量 3 倍以上、漲跌 ≥ 4%）：1 檔
#     法人合計買超、賣超金額最大的各 1 檔
#   都要 1000 張以上（太冷門的股票通常查不到新聞）
# 產生 消息/待查.json（.gitignore，不上傳），雲端排程的 AI 讀它來決定查哪幾檔
import json
import os

最多 = 10
最少張數 = 1000


def 讀網頁資料(檔名):
    """讀其他程式產生的 data-xxx.js（const 名字 = {...};），拿裡面的 JSON"""
    with open(檔名, encoding="utf-8") as 檔案:
        文字 = 檔案.read()
    return json.loads(文字[文字.index("=") + 1: 文字.rindex(";")])


量能 = 讀網頁資料("data-volume.js")
法人 = 讀網頁資料("data.js")
族群 = 讀網頁資料("data-sector.js")
訊息 = 讀網頁資料("data-news.js")["訊息"]
日期 = 量能["日期"]

# 名稱、市值、族群：族群輪動.py 存在 data-sector.js 的成分股裡
名稱, 市值, 所屬 = {}, {}, {}
for g in 族群["族群"]:
    for s in g["成分股"]:
        名稱[s["代號"]] = s["名稱"]
        所屬[s["代號"]] = g["名稱"]
        if s.get("市值億") is not None:
            市值[s["代號"]] = s["市值億"]

# 量能資料.全部 {代號: [收盤, 漲跌, 漲幅, 張數, 均量, 倍數]}
行情 = {c: v for c, v in 量能["全部"].items() if v[3] >= 最少張數 and c in 名稱}
成交值 = lambda c: 行情[c][0] * 行情[c][3]   # 收盤 × 張數（單位：千元），比大小用

挑到 = {}   # 代號 → 挑選原因們（保留順序：先挑到的比較重要）


def 挑(代號們, 原因, 上限):
    放了 = 0
    for c in 代號們:
        if 放了 >= 上限 or len(挑到) >= 最多:
            break
        if c in 挑到:
            挑到[c].append(原因)
            continue
        挑到[c] = [原因]
        放了 += 1


權值 = set(sorted(市值, key=市值.get, reverse=True)[:20])
挑(sorted((c for c in 行情 if c in 權值 and abs(行情[c][2]) >= 3), key=lambda c: -abs(行情[c][2])), "權值股大漲大跌", 2)
挑(sorted((c for c in 行情 if 行情[c][2] >= 7), key=成交值, reverse=True), "大漲", 3)
挑(sorted((c for c in 行情 if 行情[c][2] <= -7), key=成交值, reverse=True), "大跌", 2)
挑(sorted((c for c in 行情 if 行情[c][5] >= 3 and abs(行情[c][2]) >= 4), key=lambda c: -行情[c][5]), "爆量", 1)
# 法人：data.js 的 全部 {代號: [外資, 投信, 自營商, 合計]}（張），乘收盤換成金額比
法人金額 = {c: v[3] * 行情[c][0] for c, v in 法人["全部"].items() if c in 行情}
挑(sorted(法人金額, key=法人金額.get, reverse=True), "法人大買", 1)
挑(sorted(法人金額, key=法人金額.get), "法人大賣", 1)

名單 = []
for c, 原因們 in 挑到.items():
    收盤, 漲跌, 漲幅, 張數, 均量, 倍數 = 行情[c]
    名單.append({
        "代號": c, "名稱": 名稱[c], "族群": 所屬.get(c, ""), "挑選原因": "、".join(原因們),
        "收盤": 收盤, "漲幅": 漲幅, "張數": 張數, "量倍數": 倍數,
        "法人合計張": 法人["全部"].get(c, [0, 0, 0, 0])[3],
        # 最近的重大訊息主旨（公開資訊觀測站，官方來源），最多 3 則
        "重大訊息": [f"{d} {t} {主旨}" for d, t, 主旨 in 訊息.get(c, [])[:3]],
    })

os.makedirs("消息", exist_ok=True)
with open(os.path.join("消息", "待查.json"), "w", encoding="utf-8", newline="\n") as 檔案:
    json.dump({"日期": 日期, "名單": 名單}, 檔案, ensure_ascii=False, indent=1)

print(f"{日期} 挑出 {len(名單)} 檔要查消息：")
for x in 名單:
    print(f"  {x['代號']} {x['名稱']}（{x['挑選原因']}）漲幅 {x['漲幅']:+.2f}%")
