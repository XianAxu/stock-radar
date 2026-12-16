"""
早晨直播解析：找「游庭皓的財經皓角」今天的【早晨財經速解讀】直播，交給 Gemini 看完，寫出詳細解析

流程：
  1. 讀頻道的公開更新清單（RSS，不用金鑰），找標題有今天日期、有「早晨財經速解讀」的影片
  2. 確認直播已經結束（還在直播 Gemini 看不了完整內容）
  3. 把 YouTube 網址直接交給 Gemini API（不用下載影片），請它寫詳細解析
  4. 存到 消息/影片/YYYY-MM-DD.md（消息/ 在 .gitignore，不會上傳：別人影片的詳細內容不放公開 repo），也印出來

雲端排程「早晨直播解析」跑完這支，Claude 再讀解析、整理重點推播給使用者（提示在 早晨直播排程.md）

金鑰（Google AI Studio 免費申請）兩種放法，**都不能寫進任何檔案**，repo 是公開的：
  - 雲端環境的「Network secrets」（建議）：連到 generativelanguage.googleapis.com 時自動加上 x-goog-api-key，
    程式和 AI 都看不到金鑰；這時不用設環境變數，程式會直接送出要求
  - 環境變數 GEMINI_API_KEY（本機測試也用這個）
可選：GEMINI_MODEL（預設 gemini-3.5-flash-lite；這個名字不能用時，會自動改用清單裡最新的 flash 模型）

用法：
  python 影片解析.py              找今天的直播、解析
  python 影片解析.py --只找        只找影片、不呼叫 Gemini（測試用，不用金鑰）
  python 影片解析.py --日期 2026-12-15   找某一天的直播（測試用）
  python 影片解析.py --影片 5buf2yZ8TKM  直接指定影片

結束代碼：0＝成功；2＝今天沒有直播（休市或還沒上傳）；3＝直播還沒結束；1＝其他錯誤
只用標準函式庫
"""

import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

台灣時區 = timezone(timedelta(hours=8))   # 固定 UTC+8（Windows 沒有 tzdata）
頻道 = "UC0lbAQVpenvfA2QqzsRtL_g"           # 游庭皓的財經皓角（@yutinghaofinance）
節目關鍵字 = "早晨財經速解讀"
存檔資料夾 = os.path.join(os.path.dirname(os.path.abspath(__file__)), "消息", "影片")
瀏覽器標頭 = {"User-Agent": "Mozilla/5.0", "Accept-Language": "zh-TW"}
GEMINI網址 = "https://generativelanguage.googleapis.com/v1beta"


def 抓網頁(網址):
    要求 = urllib.request.Request(網址, headers=瀏覽器標頭)
    with urllib.request.urlopen(要求, timeout=30) as 回應:
        return 回應.read().decode("utf-8", "ignore")


# ===== 1. 找今天的直播 =====
def 找影片(日期):
    """日期：datetime.date。回傳 (影片ID, 標題)，找不到回傳 None"""
    xml = 抓網頁(f"https://www.youtube.com/feeds/videos.xml?channel_id={頻道}")
    # 標題裡的日期寫法是 2026/12/16 或 2026/12/9（月、日不補 0）
    日期字 = f"{日期.year}/{日期.month}/{日期.day}"
    for 項 in re.findall(r"<entry>(.*?)</entry>", xml, re.S):
        標題 = re.search(r"<title>(.*?)</title>", 項).group(1)
        if 節目關鍵字 in 標題 and 標題.startswith(日期字 + "("):
            return re.search(r"<yt:videoId>(.*?)<", 項).group(1), 標題
    return None


def 直播結束了(影片):
    """看影片頁有沒有「直播結束時間」；一般影片（不是直播）也算結束"""
    網頁 = 抓網頁(f"https://www.youtube.com/watch?v={影片}")
    if '"isLiveContent":true' not in 網頁:
        return True
    return '"endTimestamp"' in 網頁


# ===== 2. Gemini =====
解析提示 = """你是台灣財經節目的逐條整理員。請完整看完這支財經直播（主持人：游庭皓），用繁體中文（台灣用語）寫一份「詳細解析」，給之後要整理成重點的人使用。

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
    with urllib.request.urlopen(要求, timeout=600) as 回應:
        return json.loads(回應.read().decode("utf-8"))


def 最新flash模型(金鑰):
    """預設模型不能用時：從模型清單挑名字有 flash、能 generateContent 的，取排序最後（通常是最新）的那個"""
    清單 = Gemini要求("models?pageSize=200", 金鑰=金鑰).get("models", [])
    可用 = [m["name"].split("/", 1)[1] for m in 清單
            if "flash" in m["name"] and "generateContent" in m.get("supportedGenerationMethods", [])
            and not re.search(r"lite|image|tts|live|audio|preview|exp", m["name"])]
    if not 可用:
        raise RuntimeError("模型清單裡找不到可用的 flash 模型")
    return sorted(可用)[-1]


def 請Gemini解析(影片, 金鑰):
    # 預設 Gemini 3.5 Flash Lite（使用者選的：便宜、免費額度多）；這個名字不能用（404）時，自動改用清單裡最新的正式版 flash
    模型 = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
    資料 = {
        "contents": [{"parts": [
            # 直接給 YouTube 網址（公開影片才行）；一般直播大多是講話，每 5 秒看一張畫面就夠，省額度
            {"file_data": {"file_uri": f"https://www.youtube.com/watch?v={影片}"}, "video_metadata": {"fps": 0.2}},
            {"text": 解析提示},
        ]}],
        "generationConfig": {"temperature": 0.2, "mediaResolution": "MEDIA_RESOLUTION_LOW"},
    }
    換過模型 = False
    for 第幾次 in range(1, 4):
        try:
            結果 = Gemini要求(f"models/{模型}:generateContent", 資料, 金鑰)
            候選 = 結果.get("candidates") or []
            文字 = "".join(p.get("text", "") for p in (候選[0].get("content", {}).get("parts", []) if 候選 else []))
            if not 文字.strip():
                raise RuntimeError(f"Gemini 沒有回傳文字：{json.dumps(結果, ensure_ascii=False)[:500]}")
            return 文字, 模型
        except urllib.error.HTTPError as 錯誤:
            內容 = 錯誤.read().decode("utf-8", "ignore")[:500]
            if 錯誤.code in (401, 403) or (錯誤.code == 400 and "API key" in 內容):
                raise RuntimeError(f"Gemini 拒絕（{錯誤.code}）：金鑰沒設好。請設定雲端環境的 Network secrets 或環境變數 GEMINI_API_KEY。{內容}")
            if 錯誤.code == 404 and not 換過模型:
                模型 = 最新flash模型(金鑰)
                換過模型 = True
                print(f"預設模型不能用，改用 {模型}")
                continue
            # 429＝免費額度一分鐘內用太多、5xx＝Google 那邊忙：等一下再試
            if 錯誤.code in (429, 500, 502, 503, 504) and 第幾次 < 3:
                print(f"Gemini 回 {錯誤.code}，{30 * 第幾次} 秒後再試")
                time.sleep(30 * 第幾次)
                continue
            raise RuntimeError(f"Gemini 回 {錯誤.code}：{內容}")
    raise RuntimeError("Gemini 試了 3 次都失敗")


def main():
    參數 = sys.argv[1:]
    今天 = datetime.now(台灣時區).date()
    if "--日期" in 參數:
        今天 = datetime.strptime(參數[參數.index("--日期") + 1], "%Y-%m-%d").date()

    if "--影片" in 參數:
        影片, 標題 = 參數[參數.index("--影片") + 1], "（指定的影片）"
    else:
        找到 = 找影片(今天)
        if not 找到:
            print(f"{今天} 沒有找到【{節目關鍵字}】（可能休市、或還沒上傳）")
            return 2
        影片, 標題 = 找到
    print(f"影片：{標題}  https://www.youtube.com/watch?v={影片}")

    if not 直播結束了(影片):
        print("直播還沒結束，晚一點再跑")
        return 3
    if "--只找" in 參數:
        return 0

    金鑰 = os.environ.get("GEMINI_API_KEY", "").strip()   # 空的＝用 Network secrets

    文字, 模型 = 請Gemini解析(影片, 金鑰)
    os.makedirs(存檔資料夾, exist_ok=True)
    檔名 = os.path.join(存檔資料夾, f"{今天}.md")
    with open(檔名, "w", encoding="utf-8", newline="\n") as 檔案:
        檔案.write(f"<!-- 影片：{標題} https://www.youtube.com/watch?v={影片}　模型：{模型} -->\n\n{文字}\n")
    print(f"已存 {檔名}（{len(文字)} 字，模型 {模型}）\n")
    print(文字)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as 錯誤:   # 網路、Gemini 的錯誤：印出原因，讓排程回報
        print(f"失敗：{錯誤}")
        sys.exit(1)
