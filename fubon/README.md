# 富邦 API 連接說明（W Pro 交易系統）

富邦新一代 API 的 API Key 登入需要同時提供：登入 ID、API Key、憑證檔、憑證密碼，
並透過富邦 SDK 連線。為了安全，金鑰與憑證只留在你自己的電腦，不進 GitHub、不進網頁前端。

## 步驟
1. 安裝富邦 SDK（Python 3.8–3.13）：`pip install fubon-neo`
   或至富邦官網下載：https://www.fbs.com.tw/TradeAPI/docs/download/download-sdk.txt
2. 執行抓資料工具（執行時才輸入 ID、API Key、憑證路徑與密碼，輸入不顯示、不存檔）：
   `python fetch_fubon.py --symbols 2330,0050 --from 2015-01-01`
3. 產生的 `data/<代號>_日K.csv` 匯入 W Pro 網頁，即可產生策略報告。

## 注意
- 本工具只查詢行情，不下單。建議 API Key 權限設為僅查詢。
- 憑證檔（.pfx 等）與 data/ 已列入 .gitignore，不要手動上傳。
- 歷史 K 線單次查詢區間須小於 1 年，工具會自動分段抓取。
