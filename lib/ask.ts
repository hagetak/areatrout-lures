/**
 * Issue で質問に答える仕組み（scripts/ask/answer.ts、.github/workflows/agent-ask-ai.yml）の純粋なロジック。
 * 会話の組み立て・読んでよいファイルの判定・回答の整形を扱う（テストは lib/ask.test.ts）。
 */

export const BOT_LOGIN = 'github-actions[bot]';
/** ボットの回答コメントの目印（会話の履歴を組み立てるときに、回答だけを拾うため） */
export const ANSWER_MARKER = '<!-- ai-ask-answer -->';
const FOOTER_MARKER = '<!-- ai-ask-footer -->';

export interface AskComment {
  author: string;
  body: string;
  createdAt: string;
}

export interface Turn {
  role: 'user' | 'model';
  text: string;
}

/**
 * Issue 本文とコメントを、Gemini に渡す会話にする。人のコメントは user、ボットの回答は model。
 * ボットの回答以外のボットのコメント（エラーなど）は入れない。連続する同じ役割はまとめる。
 * 最後が user でなければ（＝答えることがなければ）空を返す
 */
export function toConversation(title: string, body: string, comments: AskComment[]): Turn[] {
  const turns: Turn[] = [{ role: 'user', text: `# ${title}\n\n${body.trim()}` }];
  for (const c of comments) {
    const isBot = c.author === BOT_LOGIN;
    if (isBot && !c.body.includes(ANSWER_MARKER)) continue;
    const role: Turn['role'] = isBot ? 'model' : 'user';
    const text = isBot ? stripAnswer(c.body) : c.body.trim();
    if (!text) continue;
    const last = turns[turns.length - 1];
    if (last.role === role) last.text += `\n\n${text}`;
    else turns.push({ role, text });
  }
  return turns[turns.length - 1].role === 'user' ? turns : [];
}

/** ボットの回答コメントから、目印とフッター（参照ファイル・使用量）を除いた本文 */
export function stripAnswer(body: string): string {
  return body.replace(ANSWER_MARKER, '').split(FOOTER_MARKER)[0].trim();
}

/** 読ませないファイル（git で管理されていても念のため） */
const NEVER_READ = /(^|\/)\.env($|\.)|\.(pem|key|p12|pfx)$|(^|\/)id_(rsa|ed25519)/i;

/** AI が読んでよいファイルか。git で管理しているファイルだけ（node_modules・ビルド結果・未追跡の秘密ファイルは対象外） */
export function isReadablePath(path: string, tracked: Set<string>): boolean {
  const p = normalizeRepoPath(path);
  return p !== undefined && tracked.has(p) && !NEVER_READ.test(p);
}

/** リポジトリ内の相対パスに正規化する。リポジトリの外を指すものは undefined */
export function normalizeRepoPath(path: string): string | undefined {
  const parts: string[] = [];
  for (const seg of path.trim().replace(/^\.?\//, '').split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') return undefined;
    parts.push(seg);
  }
  return parts.length ? parts.join('/') : undefined;
}

/** GitHub でファイル（と行）を開くリンク。コミットの SHA 固定なので、後でコードが変わってもずれない */
export function blobUrl(repoUrl: string, sha: string, path: string, start?: number, end?: number): string {
  const lines = start ? `#L${start}${end && end !== start ? `-L${end}` : ''}` : '';
  return `${repoUrl}/blob/${sha}/${path}${lines}`;
}

/**
 * 回答の中の `path:行` / `path:開始-終了` / `path`（バッククォートで囲まれたもの）を、GitHub のリンクにする。
 * 実在するファイルだけをリンクにし、リンクにしたファイルを返す
 */
export function linkifyPaths(text: string, tracked: Set<string>, repoUrl: string, sha: string): { text: string; refs: string[] } {
  const refs = new Set<string>();
  const out = text.replace(/`([^`\s:]+)(?::(\d+)(?:-(\d+))?)?`/g, (whole, raw: string, s?: string, e?: string) => {
    const path = normalizeRepoPath(raw);
    if (!path || !isReadablePath(path, tracked)) return whole;
    refs.add(path);
    const label = `${path}${s ? `:${s}${e ? `-${e}` : ''}` : ''}`;
    return `[\`${label}\`](${blobUrl(repoUrl, sha, path, s ? Number(s) : undefined, e ? Number(e) : undefined)})`;
  });
  return { text: out, refs: [...refs] };
}

export interface AnswerMeta {
  model: string;
  inputTokens: number;
  outputTokens: number;
  /** AI が読んだファイル */
  read: string[];
  sha: string;
}

/** Issue に投稿する回答コメント（GitHub のコメントの上限 65536 文字に収める） */
export function formatAnswer(answer: string, meta: AnswerMeta): string {
  const read = meta.read.length ? `読んだファイル: ${meta.read.slice(0, 20).map((p) => `\`${p}\``).join(' ')}${meta.read.length > 20 ? ` ほか ${meta.read.length - 20} 件` : ''}` : '';
  const footer = [
    FOOTER_MARKER,
    '',
    '---',
    '<sub>',
    `🤖 ${meta.model}（コミット ${meta.sha.slice(0, 7)} 時点のコード）｜入力 ${meta.inputTokens.toLocaleString()} / 出力 ${meta.outputTokens.toLocaleString()} トークン`,
    read ? `<br>${read}` : '',
    '<br>続けて質問するときは、このままコメントしてください。終わったら Issue を閉じてください。',
    '</sub>',
  ].join('\n');
  const room = 65000 - footer.length - ANSWER_MARKER.length - 50;
  const body = answer.length > room ? `${answer.slice(0, room)}\n\n（長すぎるため省略しました）` : answer;
  return `${ANSWER_MARKER}\n${body}\n\n${footer}`;
}
