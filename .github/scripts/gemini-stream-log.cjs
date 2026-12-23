/* eslint-disable @typescript-eslint/no-require-imports -- ワークフローから node で直接動かす CommonJS のファイル */
// Gemini CLI の `--output-format stream-json`（1 行 1 イベントの JSON）を受け取り、
// - 生のイベントをファイルに保存する（第 1 引数のパス。Actions の成果物として残す）
// - 実行ログには「経過時間・呼んだツール・時間のかかった／失敗したツール・最後のトークン数」だけを出す
// イベントの形式: https://github.com/google-gemini/gemini-cli/blob/v0.72.0/packages/core/src/output/types.ts
'use strict';

const fs = require('node:fs');
const readline = require('node:readline');

const rawPath = process.argv[2];
const raw = rawPath ? fs.createWriteStream(rawPath, { flags: 'a' }) : null;
const started = Date.now();
const pending = new Map(); // tool_id -> { name, summary, at }
const SLOW_MS = 20_000;

const elapsed = (ms = Date.now() - started) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
const oneLine = (v, max = 140) => {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max)}…` : s;
};
const describe = (params = {}) =>
  oneLine(params.command ?? params.file_path ?? params.absolute_path ?? params.path ?? params.pattern ?? params.dir_path ?? '');

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  raw?.write(`${line}\n`);
  let ev;
  try {
    ev = JSON.parse(line);
  } catch {
    if (line.trim()) console.log(line);
    return;
  }
  switch (ev.type) {
    case 'init':
      console.log(`[${elapsed()}] 開始 model=${ev.model ?? '?'}`);
      break;
    case 'tool_use':
      pending.set(ev.tool_id, { name: ev.tool_name, summary: describe(ev.parameters), at: Date.now() });
      console.log(`[${elapsed()}] ${ev.tool_name} ${describe(ev.parameters)}`);
      break;
    case 'tool_result': {
      const p = pending.get(ev.tool_id);
      pending.delete(ev.tool_id);
      const took = p ? Date.now() - p.at : 0;
      if (ev.status === 'error') {
        console.log(`[${elapsed()}]   ✖ ${p?.name ?? 'tool'} 失敗 (${elapsed(took)}): ${oneLine(ev.error?.message ?? ev.output, 300)}`);
      } else if (took >= SLOW_MS) {
        console.log(`[${elapsed()}]   ⏱ ${p?.name ?? 'tool'} ${elapsed(took)} かかった: ${p?.summary ?? ''}`);
      }
      break;
    }
    case 'error':
      console.log(`[${elapsed()}] ${ev.severity === 'warning' ? '⚠' : '✖'} ${oneLine(ev.message, 300)}`);
      break;
    case 'result': {
      const s = ev.stats ?? {};
      console.log(
        `[${elapsed()}] 終了 status=${ev.status} ツール ${s.tool_calls ?? '?'} 回 / 入力 ${s.input_tokens ?? '?'}（うちキャッシュ ${s.cached ?? '?'}）・出力 ${s.output_tokens ?? '?'} トークン`
      );
      if (ev.error) console.log(`  ✖ ${oneLine(ev.error.message, 300)}`);
      break;
    }
    default:
      break; // message（AI の文章）は量が多いので、生のログにだけ残す
  }
});
rl.on('close', () => {
  for (const p of pending.values()) {
    console.log(`[${elapsed()}] 実行中のまま終了: ${p.name} ${p.summary}（${elapsed(Date.now() - p.at)}）`);
  }
  raw?.end();
});
