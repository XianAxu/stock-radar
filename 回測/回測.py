# 回測：用 backtest/ 的資料（2013 年起）（回測資料.py 抓的），測各種選股策略
#
# 兩種策略：
#   事件型：某一天出現訊號（例如投信連買 3 天）就買，抱固定天數賣出
#   排名型：每個月（或每週）幫所有股票打分數，買分數最高（或最低）的 20 檔
#
# 兩種算法：
#   事件研究：每個訊號都假裝買一次，算平均報酬、勝率，再跟「同一天隨便買一檔」比（超額報酬）
#   組合模擬：真的拿一筆錢照規則買賣，算資產曲線、年化報酬、最大回落
#
# 避免作弊的規則：
#   - 收盤後才看訊號，隔天開盤價買賣；開盤漲停買不到、開盤跌停賣不掉
#   - 扣手續費 0.1425%（買賣各一次）＋證交稅 0.3%
#   - 只用「當天以前」的資料；下市的股票照算（用最後收盤再打 9 折）
#   - 減資、股票股利這類「股價突然跳很大」（超過漲跌停 10%）的那天，當作沒漲沒跌
#     （還原權值的簡化版）
#   - 有 backtest/除權息.json 時，現金股利、股票股利會還原進報酬（見下面「股利還原」）；
#     回測結果1～8 是還沒還原股利時跑的
import json
import math
import os
import sys

# 這支程式放在 回測/ 資料夾裡（2026-12 從專案最上層搬進來）：
#   backtest/、history/ 和 證交所.py 都在上一層（專案最上層），
#   所以先切到上一層、也讓 import 找得到上一層的檔案；不管從哪裡執行都一樣
根目錄 = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(根目錄)
sys.path.insert(0, 根目錄)
import pickle
import statistics
from array import array

# ===== 可以自己調整的設定 =====
買進手續費 = 0.001425
賣出成本 = 0.001425 + 0.003   # 手續費＋證交稅
最少均量 = 500       # 近 20 日平均成交量少於這個張數的不買（冷門股實際上買不到）
最低股價 = 10        # 低於 10 元的不買
下市折價 = 0.10      # 持有的股票下市，用最後收盤價再打 9 折賣掉
事件持有天數們 = [5, 10, 20]
事件組合持有 = 10    # 事件型組合模擬：每筆抱幾天
事件組合檔數 = 10    # 事件型組合模擬：最多同時抱幾檔（每檔 1/10 資金）
排名組合檔數 = 20    # 排名型：每次買幾檔
訓練期結束 = "20211231"   # 2013～2021 當訓練期（AI 行情以前），2022～2026 當驗證期

資料夾 = "backtest"
NaN = float("nan")


def 有(x):
    return x == x   # NaN 不等於自己


# ========== 1. 讀資料（第一次比較慢，之後用快取） ==========
def 讀資料():
    日期們 = sorted(f[:8] for f in os.listdir(os.path.join(資料夾, "行情")))
    # 快取用 pickle（Python 內建的存檔格式）：只讀這支程式自己存的檔，不要拿別人給的 .pickle 來讀
    快取路徑 = os.path.join(資料夾, "快取.pickle")
    if os.path.exists(快取路徑):
        with open(快取路徑, "rb") as 檔案:
            快取 = pickle.load(檔案)
        if 快取["日期們"] == 日期們:
            return 快取
    print("第一次讀資料，大約幾分鐘……")
    T = len(日期們)
    欄們 = ("開", "高", "低", "收", "量", "外", "投")
    股票 = {}   # 代號 → {欄: array}
    for t, 日 in enumerate(日期們):
        with open(os.path.join(資料夾, "行情", f"{日}.json"), encoding="utf-8") as 檔案:
            行情 = json.load(檔案)
        for 代號, (開, 高, 低, 收, 量) in 行情.items():
            s = 股票.get(代號)
            if s is None:
                s = 股票[代號] = {欄: array("f", [NaN]) * T for 欄 in 欄們}
            s["開"][t], s["高"][t], s["低"][t], s["收"][t], s["量"][t] = 開, 高, 低, 收, 量
        路徑 = os.path.join(資料夾, "法人", f"{日}.json")
        if os.path.exists(路徑):
            with open(路徑, encoding="utf-8") as 檔案:
                for 代號, (外, 投, _, _) in json.load(檔案).items():
                    if 代號 in 股票:
                        股票[代號]["外"][t], 股票[代號]["投"][t] = 外, 投
    with open(os.path.join(資料夾, "大盤.json"), encoding="utf-8") as 檔案:
        大盤 = json.load(檔案)
    快取 = {"日期們": 日期們, "股票": 股票, "大盤": 大盤}
    with open(快取路徑, "wb") as 檔案:
        pickle.dump(快取, 檔案)
    return 快取


資料 = 讀資料()
日期們 = 資料["日期們"]
T = len(日期們)
代號們 = sorted(資料["股票"])
N = len(代號們)
開 = [資料["股票"][c]["開"] for c in 代號們]
高 = [資料["股票"][c]["高"] for c in 代號們]
低 = [資料["股票"][c]["低"] for c in 代號們]
收 = [資料["股票"][c]["收"] for c in 代號們]
量 = [資料["股票"][c]["量"] for c in 代號們]
外 = [資料["股票"][c]["外"] for c in 代號們]
投 = [資料["股票"][c]["投"] for c in 代號們]
原收 = [array("f", 收[i]) for i in range(N)]   # 沒還原的收盤價（判斷股價門檻用）


# ========== 2. 還原：股價一天跳超過漲跌停（＋0.5%），當作減資／配股，那天當作沒漲沒跌 ==========
# 台股漲跌幅限制：2015/6/1 以前是 7%，之後是 10%
漲跌幅 = [0.07 if 日 < "20150601" else 0.10 for 日 in 日期們]

# 股利還原（backtest/除權息.json，回測除權息.py 抓的）：除權息那天的漲跌幅除以「參考價 ÷ 前一天收盤」，
# 現金股利、股票股利都算進報酬，就像領到的股利又拿去買同一檔股票
# 想看「沒有股利」的舊算法：執行前設環境變數 回測股利=0（PowerShell：$env:回測股利="0"）
還原股利 = os.environ.get("回測股利", "1") != "0" and os.path.exists(os.path.join(資料夾, "除權息.json"))
除權息們 = {}
if 還原股利:
    with open(os.path.join(資料夾, "除權息.json"), encoding="utf-8") as 檔案:
        除權息們 = json.load(檔案)
調整次數 = 0
第一日 = [T] * N
最後日 = [-1] * N
for i in range(N):
    前 = None
    觀測 = 0
    除息 = 除權息們.get(代號們[i], {})
    for t in range(T):
        c = 原收[i][t]
        if not 有(c):
            continue
        觀測 += 1
        if 前 is None:
            第一日[i] = t
            還原收 = c
        else:
            比 = c / 原收[i][前]
            # 上次有成交到今天之間的除權息（通常就是今天；停牌期間除權息就算在復牌那天）
            for 日 in 日期們[前 + 1:t + 1] if 除息 else ():
                比 /= 除息.get(日, 1)
            if 觀測 > 5 and abs(比 - 1) > 漲跌幅[t] + 0.005:   # 新上市前 5 天沒有漲跌幅限制，不算
                調整次數 += 1
                還原收 = 收[i][前]   # 當作沒漲沒跌
            else:
                還原收 = 收[i][前] * 比
        倍數 = 還原收 / c
        收[i][t] = 還原收
        開[i][t] *= 倍數
        高[i][t] *= 倍數
        低[i][t] *= 倍數
        前 = t
        最後日[i] = t
print(f"{N} 檔個股、{T} 個交易日（{日期們[0]}～{日期們[-1]}）；股價跳空超過漲跌停、當作減資／配股處理 {調整次數} 次；"
      f"{'有還原股利' if 還原股利 else '沒有還原股利'}")

# 大盤：加權指數；空頭＝收盤在 200 日線之下
大盤全部 = sorted(資料["大盤"].items())
大盤日期位置 = {日: k for k, (日, _) in enumerate(大盤全部)}
大盤收 = [資料["大盤"][日][0] for 日 in 日期們]
大盤空頭 = []
for 日 in 日期們:
    k = 大盤日期位置[日]
    近200 = [v[0] for _, v in 大盤全部[max(0, k - 199):k + 1]]
    大盤空頭.append(len(近200) == 200 and 大盤全部[k][1][0] < sum(近200) / 200)


# ========== 3. 共用計算 ==========
# 股票池：當天有成交、股價 ≥ 10、近 20 日均量 ≥ 500 張、上市滿 60 個交易日
股票池們 = [[] for _ in range(T)]
for i in range(N):
    加總 = 0.0   # 近 20 天成交量加總（每天加今天、減掉 20 天前）
    for t in range(T):
        加總 += 量[i][t] if 有(量[i][t]) else 0
        if t >= 20 and 有(量[i][t - 20]):
            加總 -= 量[i][t - 20]
        if 有(收[i][t]) and 原收[i][t] >= 最低股價 and t - 第一日[i] >= 60 and 加總 / 20 >= 最少均量:
            股票池們[t].append(i)


def 前收(i, t):
    """t 之前最近一個有成交的收盤價"""
    for k in range(t - 1, max(-1, t - 30), -1):
        if 有(收[i][k]):
            return 收[i][k]
    return NaN


def 報酬(i, 從, 到):
    a, b = 收[i][從], 收[i][到]
    return b / a - 1 if 從 >= 0 and 有(a) and 有(b) else None


def 期間(日):
    return 日[:4]


# ========== 4. 事件研究 ==========
def 一筆事件(i, t, H):
    """t 收盤出訊號 → t+1 開盤買 → 抱 H 天，第 t+H 天收盤賣；回傳扣成本的報酬（買不到回傳 None）"""
    進 = t + 1
    出 = t + H
    if 出 >= T or not 有(開[i][進]):
        return None
    買價 = 開[i][進]
    if 買價 / 收[i][t] - 1 >= 漲跌幅[進] - 0.005:   # 開盤漲停，買不到
        return None
    if 有(收[i][出]):
        賣價 = 收[i][出]
    else:
        往前 = [收[i][k] for k in range(出, 進 - 1, -1) if 有(收[i][k])]
        賣價 = 往前[0] if 往前 else 買價
        if 最後日[i] < 出:   # 下市了
            賣價 *= 1 - 下市折價
    return 賣價 / 買價 * (1 - 賣出成本) / (1 + 買進手續費) - 1


基準快取 = {}


def 基準(t, H):
    """同一天把股票池每一檔都買一次的平均報酬＝「隨便買」"""
    if (t, H) not in 基準快取:
        值 = [r for i in 股票池們[t] if (r := 一筆事件(i, t, H)) is not None]
        基準快取[(t, H)] = sum(值) / len(值) if 值 else 0
    return 基準快取[(t, H)]


def 事件研究(訊號們):
    """訊號們：[(t, i, 分數)]；回傳 {H: {期間: [筆數, 平均報酬, 勝率, 平均超額]}}"""
    結果 = {}
    for H in 事件持有天數們:
        分組 = {}
        for t, i, _ in 訊號們:
            r = 一筆事件(i, t, H)
            if r is None:
                continue
            超額 = r - 基準(t, H)
            日 = 日期們[t]
            for 組 in (期間(日), "訓練" if 日 <= 訓練期結束 else "驗證", "全部"):
                分組.setdefault(組, []).append((r, 超額))
        結果[H] = {組: [len(v), sum(r for r, _ in v) / len(v), sum(r > 0 for r, _ in v) / len(v),
                       sum(x for _, x in v) / len(v)] for 組, v in 分組.items()}
    return 結果


# ========== 5. 組合模擬 ==========
def 模擬(決定, 開始, 份數=None, 濾網=False):
    """真的拿 1 塊錢照規則買賣
    決定(t, 持有) → (要賣的代號們, 要買的代號們)，t 收盤時決定，t+1 開盤執行
    份數：每檔買總資產的 1/份數（事件型）；None＝把現金平分給要買的（排名型）
    濾網：True＝大盤在 200 日線之下就全部賣掉、不買；也可以給自己的清單（每天 True＝空頭）"""
    空頭們 = 濾網 if isinstance(濾網, list) else 大盤空頭 if 濾網 else None
    現金 = 1.0
    持有 = {}   # i → [目前價值, 上次價格, 進場日, 進場金額]
    淨值們 = []
    交易們 = []
    待賣, 待買 = set(), []

    def 賣出(i, 價值):
        nonlocal 現金
        實拿 = 價值 * (1 - 賣出成本)
        現金 += 實拿
        交易們.append(實拿 / 持有[i][3] - 1)
        del 持有[i]
        待賣.discard(i)

    for t in range(開始, T):
        # 開盤：先處理下市、再賣、再買
        for i in list(持有):
            if t > 最後日[i]:
                賣出(i, 持有[i][0] * (1 - 下市折價))
        for i in list(待賣):
            if i not in 持有:
                待賣.discard(i)
            elif 有(開[i][t]) and 開[i][t] / 持有[i][1] - 1 > -(漲跌幅[t] - 0.005):   # 開盤跌停賣不掉，明天再試
                賣出(i, 持有[i][0] * 開[i][t] / 持有[i][1])
        if 待買:
            總資產 = 現金 + sum(v[0] for v in 持有.values())
            每檔 = 總資產 / 份數 if 份數 else 現金 / len(待買)
            for i in 待買:
                if i in 持有 or not 有(開[i][t]) or 開[i][t] / 前收(i, t) - 1 >= 漲跌幅[t] - 0.005:
                    continue   # 已經有、沒成交、開盤漲停買不到
                金額 = min(每檔, 現金)
                if 金額 < 1e-9:
                    break
                現金 -= 金額
                持有[i] = [金額 / (1 + 買進手續費), 開[i][t], t, 金額]
        # 收盤：照收盤價算市值
        for i, v in 持有.items():
            if 有(收[i][t]):
                v[0] *= 收[i][t] / v[1]
                v[1] = 收[i][t]
        淨值們.append(現金 + sum(v[0] for v in 持有.values()))
        # 收盤後：決定明天要做什麼
        if 空頭們 and 空頭們[t]:
            待賣, 待買 = set(持有), []
        else:
            賣, 買 = 決定(t, 持有)
            待賣 = set(賣) | 待賣
            待買 = [i for i in 買 if i not in 持有 or i in 待賣]
    return 淨值們, 交易們


def 事件決定(訊號表, 持有天數=事件組合持有, 檔數=事件組合檔數, 出場=None):
    """出場(i, t, 進場日) → True 就賣；沒給就是抱滿 持有天數"""
    def 決定(t, 持有):
        if 出場:
            賣 = [i for i, v in 持有.items() if 出場(i, t, v[2])]
        else:
            賣 = [i for i, v in 持有.items() if t >= v[2] + 持有天數 - 1]
        空位 = 檔數 - len(持有) + len(賣)
        候選 = sorted(訊號表.get(t, []), key=lambda x: -x[1])
        買 = [i for i, _ in 候選 if i not in 持有][:max(0, 空位)]
        return 賣, 買
    return 決定


def 換股日們(頻率):
    """每個月（或每週）最後一個交易日"""
    from datetime import date
    def 鍵(日):
        d = date(int(日[:4]), int(日[4:6]), int(日[6:]))
        return (d.year, d.month) if 頻率 == "月" else d.isocalendar()[:2]
    return {t for t in range(T - 1) if 鍵(日期們[t]) != 鍵(日期們[t + 1])}


def 排名決定(分數函式, 方向, 頻率="月", 檔數=排名組合檔數):
    換股日 = 換股日們(頻率)
    def 決定(t, 持有):
        if t not in 換股日:
            return [], []
        分數們 = [(s, i) for i in 股票池們[t] if (s := 分數函式(i, t)) is not None]
        分數們.sort(reverse=(方向 == "高"))
        目標 = [i for _, i in 分數們[:檔數]]
        return [i for i in 持有 if i not in 目標], [i for i in 目標 if i not in 持有]
    return 決定


def 績效(淨值們, 開始, 交易們=None):
    日們 = 日期們[開始:]
    年數 = len(日們) / 244
    總 = 淨值們[-1] / 1.0
    年化 = 總 ** (1 / 年數) - 1
    高點, 回落 = 0, 0
    for v in 淨值們:
        高點 = max(高點, v)
        回落 = min(回落, v / 高點 - 1)
    日報酬 = [淨值們[k] / 淨值們[k - 1] - 1 for k in range(1, len(淨值們))]
    夏普 = statistics.mean(日報酬) / statistics.pstdev(日報酬) * math.sqrt(244) if statistics.pstdev(日報酬) > 0 else 0
    每年 = {}
    上 = 1.0
    for k, 日 in enumerate(日們):
        if k == len(日們) - 1 or 日們[k + 1][:4] != 日[:4]:
            每年[日[:4]] = 淨值們[k] / 上 - 1
            上 = 淨值們[k]
    結果 = {"總報酬": 總 - 1, "年化": 年化, "最大回落": 回落, "夏普": 夏普, "每年": 每年}
    分界 = sum(日 <= 訓練期結束 for 日 in 日們)   # 訓練期有幾天
    if 30 < 分界 < len(日們) - 30:
        結果["訓練"] = 淨值們[分界 - 1] ** (244 / 分界) - 1
        結果["驗證"] = (淨值們[-1] / 淨值們[分界 - 1]) ** (244 / (len(日們) - 分界)) - 1
    if 交易們:
        結果["交易數"] = len(交易們)
        結果["勝率"] = sum(r > 0 for r in 交易們) / len(交易們)
    return 結果


def 基準淨值(開始, 種類):
    if 種類 == "大盤":
        return [大盤收[t] / 大盤收[開始 - 1] for t in range(開始, T)]
    # 全市場：每個月把股票池「全部」買一次（每檔一樣多），跟策略一樣隔天開盤買、扣成本，比較才公平
    return 模擬(排名決定(lambda i, t: 0.0, "高", "月", 檔數=10 ** 6), 開始, 濾網=(種類 == "全市場＋濾網"))[0]


# ========== 6. 策略：事件型訊號 ==========
def 做訊號(條件):
    """條件(i, t) → 分數或 None；只在股票池裡找"""
    return [(t, i, s) for t in range(T - 1) for i in 股票池們[t] if (s := 條件(i, t)) is not None]


def 連買天數表(法人):
    表 = [array("h", [0]) * T for _ in range(N)]
    for i in range(N):
        連 = 0
        for t in range(T):
            x = 法人[i][t]
            連 = 連 + 1 if 有(x) and x > 0 else 0
            表[i][t] = min(連, 999)
    return 表


投連 = 連買天數表(投)
外連 = 連買天數表(外)


def 佔量(x, i, t):
    v = 量[i][t]
    return x / v if 有(x) and 有(v) and v > 0 else 0


def 投信連買(i, t):
    return 佔量(投[i][t], i, t) if 投連[i][t] == 3 else None


def 外資連買(i, t):
    return 佔量(外[i][t], i, t) if 外連[i][t] == 3 else None


def 土洋合買(i, t):
    f, s = 外[i][t], 投[i][t]
    if 有(f) and 有(s) and f > 0 and s > 0 and 佔量(f + s, i, t) >= 0.05:
        return 佔量(f + s, i, t)
    return None


def 投信大買(i, t):
    比 = 佔量(投[i][t], i, t)
    return 比 if 比 >= 0.10 else None


def 爆量長紅(i, t):
    r = 報酬(i, t - 1, t)
    前5 = [量[i][k] for k in range(t - 5, t) if 有(量[i][k])]
    if r is None or r < 0.03 or len(前5) < 5:
        return None
    倍 = 量[i][t] / (sum(前5) / 5) if sum(前5) > 0 else 0
    return 倍 if 倍 >= 2 else None


def 突破20日高(i, t):
    """海龜：收盤創近 20 日新高（不含今天）"""
    前20 = [收[i][k] for k in range(t - 20, t) if 有(收[i][k])]
    if len(前20) < 18 or 收[i][t] <= max(前20):
        return None
    return 收[i][t] / max(前20)


def 突破加法人(i, t):
    """雙因子：突破 20 日新高，而且當天外資＋投信合計買超"""
    s = 突破20日高(i, t)
    f, 投信 = 外[i][t], 投[i][t]
    return s if s and 有(f) and 有(投信) and f + 投信 > 0 else None


# ========== 7. 策略：排名型分數 ==========
def 動能(長, 短=21):
    return lambda i, t: 報酬(i, t - 長, t - 短)


def 新高距離(i, t):
    值 = [收[i][k] for k in range(t - 251, t + 1) if 有(收[i][k])]
    return 收[i][t] / max(值) if len(值) >= 200 else None


def 近期報酬(天數):
    return lambda i, t: 報酬(i, t - 天數, t)


def 日報酬們(i, t, 天數):
    return [r for k in range(t - 天數 + 1, t + 1) if (r := 報酬(i, k - 1, k)) is not None]


def 波動度(i, t):
    值 = 日報酬們(i, t, 60)
    return statistics.pstdev(值) if len(值) >= 50 else None


def 最大單日(i, t):
    值 = 日報酬們(i, t, 20)
    return max(值) if len(值) >= 15 else None


# ========== 8. 印報告（回測進階.py 也共用） ==========
年們 = sorted({日[:4] for 日 in 日期們})
事件開始 = 61    # 上市滿 60 天才進股票池
排名開始 = 253   # 要一年資料的因子（動能 12-1、52 週新高）


def 百分比(x):
    return f"{x * 100:+.2f}%"


def 年份列(p):
    return " | ".join(百分比(p["每年"][y]) if y in p["每年"] else "—" for y in 年們)


class 報告:
    """一邊印在畫面上、一邊記下來，最後存成 .md 檔"""
    def __init__(self, 標題):
        self.列們 = []
        self.印(f"# {標題}")
        self.印()
        self.印(f"資料：{日期們[0]}～{日期們[-1]}，{N} 檔個股；股票池＝股價 ≥ {最低股價}、20 日均量 ≥ {最少均量} 張、上市滿 60 天")
        self.印(f"成本：買 {買進手續費 * 100:.4f}%、賣 {賣出成本 * 100:.4f}%（含證交稅）；隔天開盤買、開盤漲停買不到")
        self.印()
        self.組合結果 = []

    def 印(self, 文字=""):
        print(文字)
        self.列們.append(文字)

    def 事件研究(self, 名稱, 訊號):
        結果 = 事件研究(訊號)
        self.印(f"### {名稱}（{len(訊號)} 個訊號）")
        self.印("| 抱幾天 | 筆數 | 平均報酬 | 勝率 | 平均超額 | 訓練期超額 | 驗證期超額 | " + " | ".join(f"{y}超額" for y in 年們) + " |")
        self.印("|---" * (7 + len(年們)) + "|")
        for H in 事件持有天數們:
            r = 結果[H]
            if "全部" not in r:
                continue
            全 = r["全部"]
            self.印(f"| {H} 天 | {全[0]} | {百分比(全[1])} | {全[2] * 100:.0f}% | {百分比(全[3])} | "
                   f"{百分比(r['訓練'][3]) if '訓練' in r else '—'} | {百分比(r['驗證'][3]) if '驗證' in r else '—'} | "
                   + " | ".join(百分比(r[y][3]) if y in r else "—" for y in 年們) + " |")
        self.印()

    def 組合(self, 名稱, 決定, 開始, 份數=None, 濾網=False):
        淨值, 交易 = 模擬(決定, 開始, 份數, 濾網)
        self.組合結果.append((名稱, 開始, 績效(淨值, 開始, 交易)))

    def 一列(self, 名稱, 開始, p):
        勝率文字 = f"{p['勝率'] * 100:.0f}%" if "勝率" in p else "—"
        self.印(f"| {名稱} | {日期們[開始]} | {百分比(p['年化'])} | {百分比(p['訓練']) if '訓練' in p else '—'} | "
               f"{百分比(p['驗證']) if '驗證' in p else '—'} | {百分比(p['最大回落'])} | {p['夏普']:.2f} | "
               f"{p.get('交易數', '—')} | {勝率文字} | {年份列(p)} |")

    def 組合表(self, 標題):
        self.印(f"## {標題}")
        self.印()
        self.印("| 策略 | 起始 | 年化 | 訓練期年化 | 驗證期年化 | 最大回落 | 夏普 | 交易數 | 勝率 | " + " | ".join(年們) + " |")
        self.印("|---" * (9 + len(年們)) + "|")
        for 開始 in sorted({x[1] for x in self.組合結果}):
            for 種類, 說明 in (("大盤", "加權指數"), ("全市場", "每月買全部股票池"), ("全市場＋濾網", "【濾網】每月買全部股票池")):
                self.一列(f"〔基準〕{說明}", 開始, 績效(基準淨值(開始, 種類), 開始))
        for 名稱, 開始, p in self.組合結果:
            self.一列(名稱, 開始, p)
        self.印()

    def 存檔(self, 檔名):
        with open(os.path.join(資料夾, 檔名), "w", encoding="utf-8", newline="\n") as 檔案:
            檔案.write("\n".join(self.列們) + "\n")
        print(f"\n已存成 {資料夾}/{檔名}")


def 訊號表(訊號):
    """[(t, i, 分數)] → {t: [(i, 分數)]}，給 事件決定 用"""
    表 = {}
    for t, i, s in 訊號:
        表.setdefault(t, []).append((i, s))
    return 表


# ========== 9. 跑全部 ==========
def 跑全部():
    r = 報告("回測結果")
    事件策略們 = [
        ("投信連買3天", 投信連買), ("外資連買3天", 外資連買), ("土洋合買", 土洋合買),
        ("投信買超佔量≥10%", 投信大買), ("爆量長紅", 爆量長紅), ("突破20日新高", 突破20日高),
        ("雙因子：突破＋法人買超", 突破加法人),
    ]
    表們 = {}
    r.印("## 一、事件研究（每個訊號都買一次；超額＝比同一天隨便買一檔多賺多少）")
    r.印()
    for 名稱, 條件 in 事件策略們:
        訊號 = [x for x in 做訊號(條件) if x[0] >= 事件開始 - 1]
        r.事件研究(名稱, 訊號)
        表們[名稱] = 訊號表(訊號)
        r.組合(f"{名稱}（抱{事件組合持有}天、最多{事件組合檔數}檔）", 事件決定(表們[名稱]), 事件開始, 份數=事件組合檔數)

    排名策略們 = [
        ("動能12-1", 動能(252), "月", 排名開始),
        ("動能6-1", 動能(126), "月", 事件開始 + 65),
        ("52週新高距離", 新高距離, "月", 排名開始),
        ("近20日報酬（反轉）", 近期報酬(20), "月", 事件開始),
        ("近5日報酬（每週換）", 近期報酬(5), "週", 事件開始),
        ("60日波動度", 波動度, "月", 事件開始),
        ("20日最大單日漲幅（樂透）", 最大單日, "月", 事件開始),
    ]
    for 名稱, 函式, 頻率, 開始 in 排名策略們:
        for 方向, 說明 in (("高", "最高"), ("低", "最低")):
            r.組合(f"{名稱}{說明}{排名組合檔數}檔", 排名決定(函式, 方向, 頻率), 開始)

    # 第三輪：大盤濾網（加權指數跌破 200 日線就全部賣掉、不買）
    for 名稱 in ("突破20日新高", "雙因子：突破＋法人買超", "土洋合買"):
        r.組合(f"【濾網】{名稱}（抱{事件組合持有}天、最多{事件組合檔數}檔）", 事件決定(表們[名稱]), 事件開始,
              份數=事件組合檔數, 濾網=True)
    for 名稱, 函式, 頻率, 開始 in 排名策略們[:4]:
        r.組合(f"【濾網】{名稱}最高{排名組合檔數}檔", 排名決定(函式, "高", 頻率), 開始, 濾網=True)

    r.組合表("二、組合模擬（1 元照規則買賣，扣成本）")
    r.存檔("回測結果.md")


if __name__ == "__main__":
    跑全部()
