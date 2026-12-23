/* eslint-disable @typescript-eslint/no-require-imports -- actions/github-script から require する CommonJS のファイル */
/**
 * 既存の動画の Issue を集めて JSON に書き出す（actions/github-script から require して使う）。
 * 新しい動画・提案が既存の動画と被らないよう、AI に渡す。
 *
 * - 対象: video-proposal / video-slide / video-veo のいずれかが付いた Issue（開いている・閉じたもの両方）
 * - 管理者・共同編集者・このリポジトリのボットが作った Issue だけ（第三者の本文で AI の指示を書き換えられないように）
 * - 動画を作った Issue は、最後の結果コメントにある最終的な台本（貼り付け用の Markdown）も取る
 *
 * 使い方: await require('./.github/scripts/collect-existing-videos.cjs')({ github, context, out: '<path>' })
 */
// 本文の一番上の「現状」（点数・保存先）は AI に渡さない
const { strip } = require('./video-status.cjs');

module.exports = async function collectExistingVideos({ github, context, out }) {
  const { owner, repo } = context.repo;
  const trusted = (i) => ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(i.author_association) || i.user?.login === 'github-actions[bot]';
  const issues = new Map();
  for (const label of ['video-proposal', 'video-slide', 'video-veo']) {
    const list = await github.paginate(github.rest.issues.listForRepo, { owner, repo, labels: label, state: 'all', per_page: 100 });
    for (const i of list) if (!i.pull_request && trusted(i)) issues.set(i.number, i);
  }

  const videos = [];
  for (const i of issues.values()) {
    const names = i.labels.map((l) => (typeof l === 'string' ? l : l.name));
    const rendered = names.includes('video-done') || names.includes('video-draft');
    const status = names.includes('video-done')
      ? 'done'
      : names.includes('video-draft')
        ? 'draft'
        : i.state === 'closed'
          ? 'closed'
          : names.includes('video-slide') || names.includes('video-veo')
            ? 'in-progress'
            : 'proposal';
    let script;
    if (rendered) {
      const comments = await github.paginate(github.rest.issues.listComments, { owner, repo, issue_number: i.number, per_page: 100 });
      const results = comments.filter((c) => c.user?.login === 'github-actions[bot]' && /## 🎬/.test(c.body ?? ''));
      const last = results[results.length - 1]?.body ?? '';
      const blocks = [...last.matchAll(/```text\n([\s\S]*?)\n```/g)].map((m) => m[1]).filter((b) => b.startsWith('## 台本'));
      script = blocks[blocks.length - 1];
    }
    videos.push({ number: i.number, title: i.title, status, body: strip(i.body).slice(0, 6000), script });
  }
  require('fs').writeFileSync(out, JSON.stringify(videos));
  return videos.length;
};
