#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
W Pro 交易系統 — 富邦 API 本機抓資料工具

在你自己的電腦上執行：用 API Key + 憑證檔登入富邦新一代 API，
抓歷史日 K（還原股價），輸出 CSV，可匯入 W Pro 網頁。

安全原則：
- API Key、憑證密碼只在執行時輸入（不顯示、不寫入任何檔案）。
- 憑證檔留在你的電腦，不要上傳到 GitHub。
- 本工具只查詢行情，不下單。

使用方式：
    pip install fubon-neo        # 或依富邦官網下載 SDK 安裝
    python fetch_fubon.py --symbols 2330,0050 --from 2015-01-01

輸出：data/<代號>_日K.csv（日期,開盤,最高,最低,收盤,成交量）
"""
import argparse
import csv
import getpass
import os
import sys
from datetime import date, timedelta


def chunk_ranges(start: date, end: date):
    """富邦歷史 K 線單次查詢區間須小於 1 年，切成 360 天一段。"""
    cur = start
    while cur <= end:
        nxt = min(cur + timedelta(days=359), end)
        yield cur, nxt
        cur = nxt + timedelta(days=1)


def main() -> int:
    ap = argparse.ArgumentParser(description="富邦 API 歷史日K抓取（W Pro）")
    ap.add_argument("--symbols", required=True, help="股票代號，逗號分隔，例如 2330,0050")
    ap.add_argument("--from", dest="date_from", default="2015-01-01", help="起始日期 yyyy-MM-dd")
    ap.add_argument("--to", dest="date_to", default=date.today().isoformat(), help="結束日期 yyyy-MM-dd")
    ap.add_argument("--cert", default=os.environ.get("FUBON_CERT_PATH", ""), help="憑證檔路徑")
    ap.add_argument("--out", default="data", help="輸出資料夾")
    args = ap.parse_args()

    try:
        from fubon_neo.sdk import FubonSDK
    except ImportError:
        print("尚未安裝富邦 SDK。請先依富邦官網安裝：pip install fubon-neo")
        print("SDK 下載：https://www.fbs.com.tw/TradeAPI/docs/download/download-sdk.txt")
        return 1

    personal_id = os.environ.get("FUBON_PERSONAL_ID") or input("登入 ID：").strip()
    api_key = os.environ.get("FUBON_API_KEY") or getpass.getpass("API Key（輸入不顯示）：")
    cert_path = args.cert or input("憑證檔路徑：").strip().strip('"')
    cert_pass = os.environ.get("FUBON_CERT_PASS") or getpass.getpass("憑證密碼（輸入不顯示）：")

    if not os.path.isfile(cert_path):
        print(f"找不到憑證檔：{cert_path}")
        return 1

    sdk = FubonSDK()
    result = sdk.apikey_login(personal_id, api_key, cert_path, cert_pass)
    if not getattr(result, "is_success", False):
        print("登入失敗：", getattr(result, "message", result))
        return 1
    print("登入成功，帳號類型：", [getattr(a, "account_type", "?") for a in (result.data or [])])

    sdk.init_realtime()
    reststock = sdk.marketdata.rest_client.stock

    start = date.fromisoformat(args.date_from)
    end = date.fromisoformat(args.date_to)
    os.makedirs(args.out, exist_ok=True)

    for symbol in [s.strip() for s in args.symbols.split(",") if s.strip()]:
        rows = {}
        for seg_from, seg_to in chunk_ranges(start, end):
            resp = reststock.historical.candles(**{
                "symbol": symbol,
                "from": seg_from.isoformat(),
                "to": seg_to.isoformat(),
                "timeframe": "D",
                "adjusted": "true",
            })
            for bar in (resp.get("data") if isinstance(resp, dict) else getattr(resp, "data", [])) or []:
                d = bar.get("date") if isinstance(bar, dict) else getattr(bar, "date", None)
                if d:
                    rows[str(d)[:10]] = bar
        path = os.path.join(args.out, f"{symbol}_日K.csv")
        with open(path, "w", newline="", encoding="utf-8-sig") as f:
            w = csv.writer(f)
            w.writerow(["日期", "開盤", "最高", "最低", "收盤", "成交量"])
            for d in sorted(rows):
                b = rows[d]
                get = (lambda k: b.get(k)) if isinstance(b, dict) else (lambda k: getattr(b, k, None))
                w.writerow([d, get("open"), get("high"), get("low"), get("close"), get("volume")])
        print(f"{symbol}：{len(rows)} 筆 -> {path}")

    print("完成。把 CSV 匯入 W Pro 網頁即可產生報告。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
