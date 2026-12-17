"""
財經影片解析：找今天的財經節目影片，交給 Gemini 看完，寫出詳細解析

節目（--節目 選一個，沒寫就是 游庭皓）：
  游庭皓：「游庭皓的財經皓角」的【早晨財經速解讀】直播（約 08:30～09:05）
  陳昆仁：「陳昆仁分析師-摩爾證券投顧」的盤前 #財經早點名（約 09:00～09:15 上片）
  元大：「元大投顧財金頻道-理財最錢線」的《元大看盤室》（約 17:30 上片）

流程：
  1. 讀頻道的公開更新清單（RSS，不用金鑰），找標題有今天日期的那集
  2. 確認影片已經可以看（直播要結束、首播要開始）
  3. 把 YouTube 網址直接交給 Gemini API（不用下載影片），請它寫詳細解析
  4. 存到 消息/影片/YYYY-MM-DD-節目.md（消息/ 在 .gitignore，不會上傳：別人影片的詳細內容不放公開 repo），也印出來

雲端排程「早晨直播解析」（游庭皓＋陳昆仁）、「盤後影片解析」（元大）跑完這支，Claude 再讀解析、整理重點推播給使用者
（提示在 早晨直播排程.md、盤後影片排程.md）

金鑰（Google AI Studio 免費申請）兩種放法，**都不能寫進任何檔案**，repo 是公開的：
  - 雲端環境的「Network secrets」（建議）：連到 generativelanguage.googleapis.com 時自動加上 x-goog-api-key，
    程式和 AI 都看不到金鑰；這時不用設環境變數，程式會直接送出要求
  - 環境變數 GEMINI_API_KEY（本機測試也用這個）
模型照「模型順序」一個一個試（3.5 Flash Lite → 4 Hydrogen → 3.8 Flash → 3.1 Flash Lite），太忙或沒有這個模型就換下一個
可選：GEMINI_MODELS（逗號分隔）換掉順序

用法：
  python 影片解析.py --節目 陳昆仁   找今天那個節目的影片、解析（沒寫 --節目 就是 游庭皓）
  python 影片解析.py --只找        只找影片、不呼叫 Gemini（測試用，不用金鑰）
  python 影片解析.py --日期 2026-12-15   找某一天的直播（測試用）
  python 影片解析.py --影片 5buf2yZ8TKM  直接指定影片

結束代碼：0＝成功；2＝今天沒有這集（休市或還沒上傳）；3＝直播還沒結束（或首播還沒開始）；1＝其他錯誤
只用標準函式庫
"""

import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

台灣時區 = timezone(timedelta(hours=8))   # 固定 UTC+8（Windows 沒有 tzdata）

# 每個節目：頻道、標題要有的字（{y} 年、{m}/{d} 不補 0 的月日、{mm}/{dd} 補 0 的月日）、主持人、是不是直播
節目們 = {
    "游庭皓": {"頻道": "UC0lbAQVpenvfA2QqzsRtL_g", "標題": ["{y}/{m}/{d}(", "早晨財經速解讀"],
             "主持人": "游庭皓", "名稱": "早晨財經速解讀", "直播": True},
    "陳昆仁": {"頻道": "UCiBLyIFu3KjG2opa7uQHZbQ", "標題": ["{y}.{mm}.{dd} 台股盤前", "財經早點名"],
             "主持人": "陳昆仁（摩爾證券投顧分析師）", "名稱": "財經早點名", "直播": False},
    "元大": {"頻道": "UCS1bMmw249R7R0wDjAmE6CA", "標題": ["《{y}{mm}{dd}元大看盤室》"],
            "主持人": "元大投顧的分析師", "名稱": "元大看盤室", "直播": False},
}
存檔資料夾 = os.path.join(os.path.dirname(os.path.abspath(__file__)), "消息", "影片")
瀏覽器標頭 = {"User-Agent": "Mozilla/5.0", "Accept-Language": "zh-TW"}
GEMINI網址 = "https://generativelanguage.googleapis.com/v1beta"


def 抓網頁(網址):
    要求 = urllib.request.Request(網址, headers=瀏覽器標頭)
    with urllib.request.urlopen(要求, timeout=30) as 回應:
        return 回應.read().decode("utf-8", "ignore")


# ===== 1. 找今天的影片 =====
def 找影片(節目, 日期):
    """日期：datetime.date。回傳 (影片ID, 標題)，找不到回傳 None"""
    xml = 抓網頁(f"https://www.youtube.com/feeds/videos.xml?channel_id={節目['頻道']}")
    要有 = [字.format(y=日期.year, m=日期.month, d=日期.day, mm=f"{日期.month:02d}", dd=f"{日期.day:02d}")
          for 字 in 節目["標題"]]
    for 項 in re.findall(r"<entry>(.*?)</entry>", xml, re.S):
        標題 = html.unescape(re.search(r"<title>(.*?)</title>", 項).group(1))   # RSS 裡 " 會寫成 &quot;
        if all(字 in 標題 for 字 in 要有):
            return re.search(r"<yt:videoId>(.*?)<", 項).group(1), 標題
    return None


def 可以看了(節目, 影片):
    """直播要結束、首播要開始；一般影片都可以看"""
    try:
        網頁 = 抓網頁(f"https://www.youtube.com/watch?v={影片}")
    except Exception as 錯誤:
        # 雲端主機有時被 YouTube 導到 Google 驗證頁（連不上）：看不到影片頁就用時間判斷。
        # 直播通常 09:05 左右結束，09:10 以後當作結束了（真的還在播，Gemini 也會回錯誤）；不是直播的直接當作可以看
        print(f"看不到影片頁（{錯誤}），改用時間判斷")
        if not 節目["直播"]:
            return True
        現在 = datetime.now(台灣時區)
        return (現在.hour, 現在.minute) >= (9, 10)
    if '"isUpcoming":true' in 網頁:        # 排定的首播、直播還沒開始
        return False
    if '"isLiveContent":true' not in 網頁:
        return True
    return '"endTimestamp"' in 網頁


# ===== 2. Gemini =====
解析提示 = """你是台灣財經節目的逐條整理員。請完整看完這支財經節目《{名稱}》（主持人：{主持人}），用繁體中文（台灣用語）寫一份「詳細解析」，給之後要整理成重點的人使用。
這集的標題是「{標題}」，日期是 {日期}（影片裡說的「今天」就是這天，不要自己推測年份）。

規則：
- 只寫影片裡真的講到的內容，不要補充影片沒提到的背景或數字；聽不清楚、不確定的地方要寫出來。
- 每一段重要內容後面標時間點（例如［12:34］），方便回去對照。
- 數字（指數點數、漲跌幅、金額、利率、日期）照主持人說的寫；「主持人的看法」和「新聞事實」要分開寫。
- 不要加上你自己的投資建議。

請依照這個格式（Markdown）：

# 影片標題與日期

## 一、今天的主題（3～5 句）

## 二、國際新聞與總經（逐條）
每一條：事件 → 主持人提到的數字 → 主持人怎麼解讀 → 他認為對市場的影響（時間點）

## 三、美股與科技股
指數、族群、個股（例如輝達、蘋果、記憶體、AI 相關），講了什麼、看法偏多還是偏空、理由

## 四、台股
- 大盤：主持人的看法（偏多／偏空／震盪）與理由
- 籌碼：外資、投信、國家隊、融資等提到的內容
- 產業與個股：每個提到的產業或公司一行：名稱（有代號就寫）、講了什麼、主持人偏多或偏空、理由

## 五、主持人提到的風險與接下來要觀察的事

## 六、聽不清楚或不確定的地方
"""


def Gemini要求(路徑, 資料=None, 金鑰=""):
    要求 = urllib.request.Request(
        f"{GEMINI網址}/{路徑}",
        data=json.dumps(資料).encode("utf-8") if 資料 is not None else None,
        # 沒有金鑰就不加這個標頭：用雲端環境的 Network secrets 時，金鑰由環境自動加上
        headers={"Content-Type": "application/json", **({"x-goog-api-key": 金鑰} if 金鑰 else {})},
    )
    # 一般 1 分鐘內就好；卡住超過 5 分鐘就放棄，換下一個模型（不然一個模型就可能卡 10 分鐘）
    with urllib.request.urlopen(要求, timeout=300) as 回應:
        return json.loads(回應.read().decode("utf-8"))


# 使用者排的順序：第一個太忙（429／5xx）或名稱不存在（404）就換下一個
# 名稱是照 Google 的命名習慣猜的；清單裡找不到完全一樣的，會挑「開頭一樣」的（例如多了 -preview）
模型順序 = ["gemini-3.5-flash-lite", "gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.1-flash-lite"]


def 對應模型名(想要們, 金鑰):
    """問 Google 現在有哪些模型，把順序裡的名稱換成實際的名稱；問不到就照原本的名稱用"""
    try:
        清單 = Gemini要求("models?pageSize=200", 金鑰=金鑰).get("models", [])
    except Exception as 錯誤:
        print(f"拿不到模型清單（{錯誤}），照原本的名稱試")
        return 想要們
    有的 = [m["name"].split("/", 1)[1] for m in 清單
            if "generateContent" in m.get("supportedGenerationMethods", [])]
    結果 = []
    for 想要 in 想要們:
        if 想要 in 有的:
            結果.append(想要)
            continue
        # 開頭一樣、而且不要把「flash」配到「flash-lite」
        像的 = sorted(名 for 名 in 有的 if 名.startswith(想要 + "-") and ("lite" in 想要 or "lite" not in 名))
        結果.append(像的[-1] if 像的 else 想要)
    return 結果


def 請Gemini解析(節目, 影片, 金鑰, 標題, 日期):
    # 環境變數 GEMINI_MODELS（逗號分隔）可以換掉順序，不用改程式
    想要們 = [m.strip() for m in os.environ.get("GEMINI_MODELS", ",".join(模型順序)).split(",") if m.strip()]
    資料 = {
        "contents": [{"parts": [
            # 直接給 YouTube 網址（公開影片才行）；一般直播大多是講話，每 5 秒看一張畫面就夠，省額度
            {"file_data": {"file_uri": f"https://www.youtube.com/watch?v={影片}"}, "video_metadata": {"fps": 0.2}},
            {"text": 解析提示.format(名稱=節目["名稱"], 主持人=節目["主持人"], 標題=標題, 日期=日期)},
        ]}],
        "generationConfig": {"temperature": 0.2, "mediaResolution": "MEDIA_RESOLUTION_LOW"},
    }
    失敗們 = []
    for 模型 in 對應模型名(想要們, 金鑰):
        for 第幾次 in (1, 2):   # 每個模型最多試 2 次，太忙就換下一個
            try:
                結果 = Gemini要求(f"models/{模型}:generateContent", 資料, 金鑰)
                候選 = 結果.get("candidates") or []
                文字 = "".join(p.get("text", "") for p in (候選[0].get("content", {}).get("parts", []) if 候選 else []))
                if not 文字.strip():
                    raise RuntimeError(f"沒有回傳文字：{json.dumps(結果, ensure_ascii=False)[:300]}")
                return 文字, 模型
            except urllib.error.HTTPError as 錯誤:
                內容 = 錯誤.read().decode("utf-8", "ignore")[:300]
                if 錯誤.code in (401, 403) or (錯誤.code == 400 and "API key" in 內容):
                    raise RuntimeError(f"Gemini 拒絕（{錯誤.code}）：金鑰沒設好。請設定雲端環境的 Network secrets 或環境變數 GEMINI_API_KEY。{內容}")
                # 429＝免費額度用太多、5xx＝Google 那邊忙：等一下再試一次，還是不行就換下一個模型
                if 錯誤.code in (429, 500, 502, 503, 504) and 第幾次 == 1:
                    print(f"{模型} 回 {錯誤.code}，30 秒後再試")
                    time.sleep(30)
                    continue
                # 404＝沒有這個模型；其他錯誤也換下一個
                print(f"{模型} 不能用（{錯誤.code}），換下一個")
                失敗們.append(f"{模型}：{錯誤.code}")
                break
            except RuntimeError as 錯誤:
                print(f"{模型} {錯誤}，換下一個")
                失敗們.append(f"{模型}：沒有回傳文字")
                break
    raise RuntimeError("每個模型都失敗：" + "；".join(失敗們))


def main():
    參數 = sys.argv[1:]
    今天 = datetime.now(台灣時區).date()
    if "--日期" in 參數:
        今天 = datetime.strptime(參數[參數.index("--日期") + 1], "%Y-%m-%d").date()
    節目名 = 參數[參數.index("--節目") + 1] if "--節目" in 參數 else "游庭皓"
    if 節目名 not in 節目們:
        print(f"沒有「{節目名}」這個節目，可以選：{'、'.join(節目們)}")
        return 1
    節目 = 節目們[節目名]

    if "--影片" in 參數:
        影片, 標題 = 參數[參數.index("--影片") + 1], "（指定的影片）"
    else:
        找到 = 找影片(節目, 今天)
        if not 找到:
            print(f"{今天} 沒有找到《{節目['名稱']}》（可能休市、或還沒上傳）")
            return 2
        影片, 標題 = 找到
    print(f"影片：{標題}  https://www.youtube.com/watch?v={影片}")

    if not 可以看了(節目, 影片):
        print("影片還不能看（直播還沒結束或首播還沒開始），晚一點再跑")
        return 3
    if "--只找" in 參數:
        return 0

    金鑰 = os.environ.get("GEMINI_API_KEY", "").strip()   # 空的＝用 Network secrets

    文字, 模型 = 請Gemini解析(節目, 影片, 金鑰, 標題, 今天)
    os.makedirs(存檔資料夾, exist_ok=True)
    檔名 = os.path.join(存檔資料夾, f"{今天}-{節目名}.md")
    with open(檔名, "w", encoding="utf-8", newline="\n") as 檔案:
        檔案.write(f"<!-- 影片：{標題} https://www.youtube.com/watch?v={影片}　模型：{模型} -->\n\n{文字}\n")
    print(f"已存 {檔名}（{len(文字)} 字，模型 {模型}）\n")
    print(文字)
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(line_buffering=True)   # 每印一行就馬上輸出，排程看得到進度（換模型、重試）
    try:
        sys.exit(main())
    except Exception as 錯誤:   # 網路、Gemini 的錯誤：印出原因，讓排程回報
        print(f"失敗：{錯誤}")
        sys.exit(1)
