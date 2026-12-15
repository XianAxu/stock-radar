@echo off
chcp 65001 > nul
rem 雙擊這個檔案就會打開即時報價（關掉這個黑色視窗就結束）
cd /d "%~dp0.."
python 即時\即時報價.py
pause
