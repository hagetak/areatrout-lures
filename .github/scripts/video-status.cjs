/**
 * 動画の Issue 本文の一番上にある「現状」（点数・保存先・次にやること）を差し替える（video-generate.yml から使う）。
 * 中身は scripts/short-video/generate.ts が .tmp-video/status.md に書き出す（lib/shortVideo.ts の videoStatusBlock）。
 * 開始・終了の印は lib/shortVideo.ts の VIDEO_STATUS_START / VIDEO_STATUS_END と同じにすること。
 */
'use strict';

const START = '<!-- video-status:start -->';
const END = '<!-- video-status:end -->';
const BLOCK_RE = /<!-- video-status:start -->[\s\S]*?<!-- video-status:end -->\n*/;
const FAILED_RE = /^<!-- video-status:failed -->.*\n/m;

/** 本文の「現状」を block に差し替える（無ければ一番上に置く） */
function upsert(body, block) {
  const b = (body ?? '').replace(/\r\n/g, '\n');
  return BLOCK_RE.test(b) ? b.replace(BLOCK_RE, () => `${block}\n\n`) : `${block}\n\n${b}`;
}

/** 実行が途中で失敗したとき: 前回の「現状」は残したまま、先頭に失敗のお知らせを 1 行入れる */
function markFailed(body, runUrl) {
  const b = (body ?? '').replace(/\r\n/g, '\n');
  const at = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', dateStyle: 'short', timeStyle: 'short' }).format(new Date());
  const line = `<!-- video-status:failed -->⚠️ **最新の実行（${at}）は失敗しました**（[実行ログ](${runUrl})）。直したら \`/video\` とコメントすると再実行します。`;
  const m = BLOCK_RE.exec(b);
  if (!m) return `${START}\n${line}\n${END}\n\n${b}`;
  const rest = m[0].replace(FAILED_RE, '').slice(START.length).replace(/^\n+/, '');
  return b.replace(BLOCK_RE, () => `${START}\n${line}以下は前回までの状態です。\n\n${rest}`);
}

/** 「現状」を除いた本文（AI に渡す前に使う） */
function strip(body) {
  return (body ?? '').replace(/\r\n/g, '\n').replace(BLOCK_RE, '');
}

module.exports = { upsert, markFailed, strip };
