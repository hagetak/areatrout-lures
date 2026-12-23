import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { ANSWER_MARKER, BOT_LOGIN, blobUrl, formatAnswer, isReadablePath, linkifyPaths, normalizeRepoPath, stripAnswer, toConversation } from './ask';

const tracked = new Set(['README.md', 'lib/seo.ts', 'scripts/short-video/config.ts', 'config/.env.example']);
const meta = { model: 'gemini', inputTokens: 1200, outputTokens: 300, read: ['README.md'], sha: 'abcdef1234567' };

describe('ask', () => {
  test('toConversation: issue body first, human comments as user, only bot answers as model', () => {
    const answer = formatAnswer('回答1', meta);
    const turns = toConversation('質問', '本文', [
      { author: 'hagetak', body: '補足', createdAt: '1' },
      { author: BOT_LOGIN, body: answer, createdAt: '2' },
      { author: BOT_LOGIN, body: '⚠️ 失敗しました', createdAt: '3' },
      { author: 'hagetak', body: '追加の質問', createdAt: '4' },
    ]);
    assert.deepEqual(turns, [
      { role: 'user', text: '# 質問\n\n本文\n\n補足' },
      { role: 'model', text: '回答1' },
      { role: 'user', text: '追加の質問' },
    ]);
  });

  test('toConversation is empty when the last word is the bot (nothing to answer)', () => {
    assert.deepEqual(toConversation('q', 'b', [{ author: BOT_LOGIN, body: formatAnswer('a', meta), createdAt: '1' }]), []);
  });

  test('stripAnswer removes the marker and footer', () => {
    assert.equal(stripAnswer(formatAnswer('本文です', meta)), '本文です');
  });

  test('only tracked, non-secret files inside the repo are readable', () => {
    assert.equal(isReadablePath('lib/seo.ts', tracked), true);
    assert.equal(isReadablePath('./lib/seo.ts', tracked), true);
    assert.equal(isReadablePath('lib/../lib/seo.ts', tracked), false, 'no parent segments at all');
    assert.equal(isReadablePath('../etc/passwd', tracked), false);
    assert.equal(isReadablePath('node_modules/x/index.js', tracked), false, 'untracked');
    assert.equal(isReadablePath('config/.env.example', tracked), false, '.env-like files are never read');
    assert.equal(normalizeRepoPath('/README.md'), 'README.md');
    assert.equal(normalizeRepoPath('a//b/./c'), 'a/b/c');
  });

  test('linkifyPaths turns `path:line` into SHA-pinned links for real files only', () => {
    const { text, refs } = linkifyPaths('設定は `scripts/short-video/config.ts:10-20` と `lib/seo.ts`、`unknown.ts:3` は無視、`pnpm build` も無視', tracked, 'https://github.com/o/r', 'sha1');
    assert.equal(
      text,
      '設定は [`scripts/short-video/config.ts:10-20`](https://github.com/o/r/blob/sha1/scripts/short-video/config.ts#L10-L20) と [`lib/seo.ts`](https://github.com/o/r/blob/sha1/lib/seo.ts)、`unknown.ts:3` は無視、`pnpm build` も無視'
    );
    assert.deepEqual(refs, ['scripts/short-video/config.ts', 'lib/seo.ts']);
    assert.equal(blobUrl('https://github.com/o/r', 's', 'a.ts', 5), 'https://github.com/o/r/blob/s/a.ts#L5');
  });

  test('formatAnswer keeps the marker, shows usage and stays under the comment limit', () => {
    const c = formatAnswer('x'.repeat(70000), meta);
    assert.ok(c.startsWith(ANSWER_MARKER));
    assert.ok(c.length < 65536);
    assert.match(c, /入力 1,200 \/ 出力 300 トークン/);
    assert.match(c, /省略しました/);
  });
});
