# 今天是不是休市日？給 update.yml、margin.yml 在最前面問：休市就跳過整個更新，不用白跑
#   印出 holiday=yes 或 holiday=no（GitHub 會記下這行，決定後面要不要跑）
#   休市日清單是 data-holidays.js（休市日.py 每週更新）；颱風假是臨時決定的，不在裡面，那幾天還是會照跑
#   測試：python 今天休市.py "2026-12-25 17:50"
import sys
from datetime import datetime, timedelta
from 證交所 import 台灣時區, 休市日們

if len(sys.argv) > 1:
    現在 = datetime.strptime(sys.argv[1], "%Y-%m-%d %H:%M")
else:
    現在 = datetime.now(台灣時區)

# GitHub 的備用排程常常拖到半夜才跑：中午以前跑的，其實是在補「前一天」的更新，所以用前一天判斷
#   例如 12/24（四）的備用拖到 12/25 01:00 才跑，雖然 12/25 休市，還是要補 12/24 的
哪天 = (現在 - timedelta(hours=12)).date()
休市 = f"{哪天:%Y-%m-%d}" in 休市日們()

print(f"holiday={'yes' if 休市 else 'no'}")
print(f"{現在:%Y-%m-%d %H:%M} 執行，算 {哪天} 的更新：{'休市，跳過' if 休市 else '照常更新'}", file=sys.stderr)
