# 同時跑：把好幾條「路線」一起跑，每條路線裡的程式照順序一個一個跑（update.yml 用）
#
# 用法：python 同時跑.py "法人買賣超 法人連續 走勢圖" "財報?" "月營收? 重大訊息?"
#   每個引號是一條路線，路線之間同時跑；路線裡照寫的順序跑
#   名字後面加 ? ＝失敗也沒關係（跟 update.yml 的 continue-on-error 一樣），路線照樣往下跑
#   沒加 ? 的失敗：這條路線後面的就不跑了，最後結束代碼是 1（GitHub 會停在這一步，不會上傳不完整的資料）
#
# 為什麼分路線、不全部一起跑：
#   證交所會擋「太頻繁」的網址請求，同一個網站同時好幾支程式一起問很危險，
#   所以「問證交所、櫃買網頁」的程式都排在同一條路線（跟以前一樣一次一支），
#   問別的網站的（公開資訊觀測站、期交所、Yahoo、證交所 OpenAPI 的財報）才另外開路線同時跑
#
# 每支程式的輸出先收起來，跑完再一起印（不然好幾支同時印會混在一起），
#   在 GitHub 的紀錄裡每支程式是一個可以點開的小節（::group::），失敗的會標紅（::error::）、
#   失敗也沒關係的標黃（::warning::）
import os
import subprocess
import sys
import threading
import time

sys.stdout.reconfigure(encoding="utf-8")   # Windows 本機跑時也用 UTF-8 印（跟子程式的輸出一致）
印鎖 = threading.Lock()
失敗們 = []    # 沒加 ? 的失敗
警告們 = []    # 加了 ? 的失敗


def 跑一支(名字):
    """跑 名字.py，回傳 (成功?, 秒數, 輸出文字)"""
    環境 = {**os.environ, "PYTHONIOENCODING": "utf-8", "PYTHONUNBUFFERED": "1"}
    開始 = time.time()
    結果 = subprocess.run([sys.executable, f"{名字}.py"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, env=環境)
    return 結果.returncode == 0, time.time() - 開始, 結果.stdout.decode("utf-8", errors="replace")


def 跑路線(路線):
    for 項目 in 路線.split():
        可以失敗 = 項目.endswith("?")
        名字 = 項目.rstrip("?")
        成功, 秒, 輸出 = 跑一支(名字)
        with 印鎖:
            狀態 = "成功" if 成功 else ("失敗（沿用舊資料）" if 可以失敗 else "失敗")
            print(f"::group::{名字}.py — {狀態}，{秒:.0f} 秒")
            print(輸出, end="" if 輸出.endswith("\n") else "\n")
            print("::endgroup::")
            if not 成功:
                if 可以失敗:
                    print(f"::warning::{名字}.py 失敗，沿用舊資料（健康檢查會亮燈）")
                    警告們.append(名字)
                else:
                    print(f"::error::{名字}.py 失敗，這條路線後面的程式不跑了")
                    失敗們.append(名字)
            sys.stdout.flush()
        if not 成功 and not 可以失敗:
            return


開始 = time.time()
線們 = [threading.Thread(target=跑路線, args=(路線,)) for 路線 in sys.argv[1:]]
for 線 in 線們:
    線.start()
for 線 in 線們:
    線.join()

print(f"全部跑完，共 {time.time() - 開始:.0f} 秒"
      + (f"；失敗也沒關係的：{'、'.join(警告們)}" if 警告們 else "")
      + (f"；失敗：{'、'.join(失敗們)}" if 失敗們 else ""))
sys.exit(1 if 失敗們 else 0)
