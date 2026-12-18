// W Pro 交易系統 — 富邦 API 本機抓資料工具（Node.js 版）
// 在你自己的電腦執行：API Key + 憑證檔登入，只查詢行情、不下單。
// 金鑰與憑證密碼執行時輸入（不顯示、不寫入任何檔案）。
//
// 用法（在 C:\Wpro 資料夾開啟 PowerShell）：
//   node fetch_fubon.js 2330,0050 2015-01-01
// SDK 位置預設 C:\Wpro\fubon-neo-2.5.0.nodejs\fubon-neo-2.5.0\package
// 不同位置可用環境變數 FUBON_SDK_PATH 指定。
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const SDK_PATH = process.env.FUBON_SDK_PATH ||
  'C:\\Wpro\\fubon-neo-2.5.0.nodejs\\fubon-neo-2.5.0\\package';

function ask(question, hidden) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    if (hidden) {
      const onData = (char) => {
        char = char.toString();
        if (char === '\n' || char === '\r' || char === '') {
          process.stdin.removeListener('data', onData);
        } else {
          readline.moveCursor(process.stdout, -1, 0);
          process.stdout.write('*');
        }
      };
      process.stdin.on('data', onData);
    }
    rl.question(question, (answer) => { rl.close(); resolve(answer.trim()); });
  });
}

function* chunks(start, end) {
  let cur = new Date(start);
  const last = new Date(end);
  while (cur <= last) {
    const nxt = new Date(Math.min(cur.getTime() + 359 * 86400000, last.getTime()));
    yield [cur.toISOString().slice(0, 10), nxt.toISOString().slice(0, 10)];
    cur = new Date(nxt.getTime() + 86400000);
  }
}

(async () => {
  const symbols = (process.argv[2] || '2330,0050').split(',').map(s => s.trim()).filter(Boolean);
  const from = process.argv[3] || '2015-01-01';
  const to = process.argv[4] || new Date().toISOString().slice(0, 10);

  let FubonSDK;
  try {
    ({ FubonSDK } = require(SDK_PATH));
  } catch (e) {
    console.error('載入富邦 SDK 失敗，請確認位置：' + SDK_PATH);
    console.error('原始錯誤：' + (e && e.message ? e.message : e));
    console.error('可用環境變數 FUBON_SDK_PATH 指定 package 資料夾位置。');
    process.exit(1);
  }

  const personalId = process.env.FUBON_PERSONAL_ID || await ask('登入 ID：');
  const apiKey = process.env.FUBON_API_KEY || await ask('API Key（輸入不顯示）：', true);
  const certPath = (process.env.FUBON_CERT_PATH || await ask('憑證檔完整路徑：')).replace(/^"|"$/g, '');
  const certPass = process.env.FUBON_CERT_PASS || await ask('憑證密碼（輸入不顯示）：', true);

  if (!fs.existsSync(certPath)) { console.error('找不到憑證檔：' + certPath); process.exit(1); }

  const sdk = new FubonSDK();
  const result = sdk.apikeyLogin(personalId, apiKey, certPath, certPass);
  if (!result || !result.isSuccess) {
    console.error('登入失敗：', result && result.message ? result.message : result);
    process.exit(1);
  }
  console.log('登入成功。');
  sdk.initRealtime();
  const reststock = sdk.marketdata.restClient.stock;

  fs.mkdirSync('data', { recursive: true });
  for (const symbol of symbols) {
    const rows = new Map();
    for (const [segFrom, segTo] of chunks(from, to)) {
      const resp = await reststock.historical.candles({
        symbol, from: segFrom, to: segTo, timeframe: 'D', adjusted: 'true',
      });
      const bars = (resp && resp.data) || [];
      console.log(`  ${symbol} ${segFrom}~${segTo}：${bars.length} 筆`);
      for (const bar of bars) {
        if (bar.date) rows.set(String(bar.date).slice(0, 10), bar);
      }
    }
    const lines = ['日期,開盤,最高,最低,收盤,成交量'];
    for (const d of [...rows.keys()].sort()) {
      const b = rows.get(d);
      lines.push([d, b.open, b.high, b.low, b.close, b.volume].join(','));
    }
    const out = path.join('data', `${symbol}_日K.csv`);
    fs.writeFileSync(out, '﻿' + lines.join('\n'), 'utf8');
    console.log(`${symbol}：${rows.size} 筆 -> ${out}`);
  }
  console.log('完成。把 CSV 匯入 W Pro 網頁即可產生報告。');
})().catch((e) => { console.error('錯誤：', e && e.message ? e.message : e); process.exit(1); });
